mod sandbox_store;

use sandbox_store::{
    delete_sandbox_dir, get_disk_stats, list_profiles, load_profile, now_millis, sanitize_id,
    save_profile, validate_http_url, webview_data_dir, SandboxDiskStats, SandboxProfile,
};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

fn app_data_root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("Unable to resolve app data directory: {}", e))
}

#[tauri::command]
fn list_sandboxes(app: AppHandle) -> Result<Vec<SandboxProfile>, String> {
    let root = app_data_root(&app)?;
    list_profiles(&root)
}

#[tauri::command]
fn save_sandbox(app: AppHandle, mut profile: SandboxProfile) -> Result<SandboxProfile, String> {
    let root = app_data_root(&app)?;
    profile.id = sanitize_id(&profile.id);
    if profile.id.is_empty() {
        profile.id = format!("sbx_{}", now_millis());
    }
    profile.target_url = validate_http_url(&profile.target_url)?;
    if profile.current_url.trim().is_empty() {
        profile.current_url = profile.target_url.clone();
    } else {
        profile.current_url = validate_http_url(&profile.current_url)?;
    }
    if profile.created_at == 0 {
        profile.created_at = now_millis();
    }
    profile.last_active_at = now_millis();

    save_profile(&root, &profile)
}

#[tauri::command]
fn delete_sandbox_permanently(app: AppHandle, sandbox_id: String) -> Result<bool, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let win_label = format!("sandbox_{}", clean_id);

    if let Some(existing_win) = app.get_webview_window(&win_label) {
        let _ = existing_win.close();
    }

    let root = app_data_root(&app)?;
    delete_sandbox_dir(&root, &clean_id)?;
    Ok(true)
}

#[tauri::command]
fn open_isolated_window(
    app: AppHandle,
    sandbox_id: String,
    override_url: Option<String>,
) -> Result<String, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let win_label = format!("sandbox_{}", clean_id);

    if let Some(existing) = app.get_webview_window(&win_label) {
        if let Some(u) = override_url {
            if !u.trim().is_empty() {
                let valid = validate_http_url(&u)?;
                let parsed: tauri::Url = valid
                    .parse()
                    .map_err(|e| format!("Invalid URL '{}': {}", valid, e))?;
                let _ = existing.navigate(parsed);
            }
        }
        let _ = existing.set_focus();
        return Ok(win_label);
    }

    let root = app_data_root(&app)?;
    let mut profile = load_profile(&root, &clean_id)?;
    let target = match override_url {
        Some(u) if !u.trim().is_empty() => validate_http_url(&u)?,
        _ => validate_http_url(&profile.current_url)?,
    };

    let parsed_url: tauri::Url = target
        .parse()
        .map_err(|e| format!("Invalid target URL '{}': {}", target, e))?;

    // Each sandbox gets its own OS-level WebView2/WKWebView/WebKitGTK data_directory
    // so cookies, cache, IndexedDB, and storage never mix across sandboxes.
    let isolated_data_dir = webview_data_dir(&root, &clean_id)?;

    let mut builder = WebviewWindowBuilder::new(&app, &win_label, WebviewUrl::External(parsed_url))
        .title(format!("{} — WebView2 Sandbox", profile.name))
        .inner_size(1280.0, 840.0)
        .min_inner_size(640.0, 480.0)
        .data_directory(isolated_data_dir);

    if !profile.user_agent.trim().is_empty() {
        builder = builder.user_agent(profile.user_agent.trim());
    }

    builder
        .build()
        .map_err(|e| format!("Failed to open isolated WebView2 window: {}", e))?;

    profile.last_active_at = now_millis();
    profile.is_open_in_workspace = true;
    let _ = save_profile(&root, &profile);

    Ok(win_label)
}

#[tauri::command]
fn navigate_isolated_window(app: AppHandle, sandbox_id: String, url: String) -> Result<(), String> {
    let win_label = format!("sandbox_{}", sanitize_id(&sandbox_id));
    let valid = validate_http_url(&url)?;
    let parsed: tauri::Url = valid
        .parse()
        .map_err(|e| format!("Invalid URL '{}': {}", valid, e))?;
    if let Some(win) = app.get_webview_window(&win_label) {
        win.navigate(parsed)
            .map_err(|e| format!("Failed to navigate WebView2 window: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn reload_isolated_window(app: AppHandle, sandbox_id: String) -> Result<(), String> {
    let win_label = format!("sandbox_{}", sanitize_id(&sandbox_id));
    if let Some(win) = app.get_webview_window(&win_label) {
        win.eval("window.location.reload()")
            .map_err(|e| format!("Failed to reload WebView2 window: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn autofill_isolated_window(
    app: AppHandle,
    sandbox_id: String,
    username: String,
    password: String,
) -> Result<(), String> {
    let win_label = format!("sandbox_{}", sanitize_id(&sandbox_id));
    if let Some(win) = app.get_webview_window(&win_label) {
        let user_json = serde_json::to_string(&username).unwrap_or_else(|_| "\"\"".to_string());
        let pass_json = serde_json::to_string(&password).unwrap_or_else(|_| "\"\"".to_string());
        let script = format!(
            "(function(){{
              var u={user_json}, p={pass_json};
              function setVal(el,v){{
                var proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
                var d = Object.getOwnPropertyDescriptor(proto,'value');
                if(d&&d.set) d.set.call(el,v); else el.value=v;
                el.dispatchEvent(new Event('input',{{bubbles:true}}));
                el.dispatchEvent(new Event('change',{{bubbles:true}}));
              }}
              var inputs=Array.from(document.querySelectorAll('input'));
              var passEl=inputs.find(function(i){{return i.type==='password'&&!i.disabled;}});
              var userEl=inputs.find(function(i){{return (i.type==='email'||i.type==='text')&&!i.disabled;}});
              if(userEl&&u) setVal(userEl,u);
              if(passEl&&p) setVal(passEl,p);
            }})();",
            user_json = user_json,
            pass_json = pass_json
        );
        win.eval(&script)
            .map_err(|e| format!("Failed to run autofill in WebView2: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn close_isolated_window(app: AppHandle, sandbox_id: String) -> Result<(), String> {
    let win_label = format!("sandbox_{}", sanitize_id(&sandbox_id));
    if let Some(existing) = app.get_webview_window(&win_label) {
        existing
            .close()
            .map_err(|e| format!("Failed to close isolated window: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn get_storage_stats(app: AppHandle, sandbox_id: String) -> Result<SandboxDiskStats, String> {
    let root = app_data_root(&app)?;
    get_disk_stats(&root, &sandbox_id)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            list_sandboxes,
            save_sandbox,
            delete_sandbox_permanently,
            open_isolated_window,
            navigate_isolated_window,
            reload_isolated_window,
            autofill_isolated_window,
            close_isolated_window,
            get_storage_stats
        ])
        .run(tauri::generate_context!())
        .expect("error while running SandVault Tauri application");
}
