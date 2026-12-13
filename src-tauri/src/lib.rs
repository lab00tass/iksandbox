mod global_vault;
mod inspector;
mod sandbox_store;

use sandbox_store::{
    delete_sandbox_dir_with_retry, list_profiles, load_profile, now_millis, sanitize_id,
    save_cached_cookie_count, save_profile, validate_http_url, validate_proxy_url,
    webview_data_dir, SandboxProfile,
};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::{
    webview::{NewWindowResponse, WebviewBuilder, WebviewWindowBuilder},
    window::WindowBuilder,
    AppHandle, LogicalPosition, LogicalSize, Manager, Position, Rect, Size, WebviewUrl,
    WindowEvent,
};

pub(crate) const CHILD_PREFIX: &str = "sbx_wv_";
const POPUP_PREFIX: &str = "sbx_popup_";
static POPUP_COUNTER: AtomicU64 = AtomicU64::new(1);

pub(crate) fn app_data_root(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .or_else(|_| app.path().app_data_dir())
        .map_err(|e| format!("Unable to resolve app data directory: {}", e))
}

pub(crate) fn webview_label(sandbox_id: &str) -> String {
    format!("{}{}", CHILD_PREFIX, sanitize_id(sandbox_id))
}

fn close_sandbox_popups(app: &AppHandle, sandbox_id: &str) {
    let prefix = format!("{}{}_", POPUP_PREFIX, sanitize_id(sandbox_id));
    for (label, win) in app.webview_windows() {
        if label.starts_with(&prefix) {
            let _ = win.close();
        }
    }
}

fn close_all_popups(app: &AppHandle) {
    for (label, win) in app.webview_windows() {
        if label.starts_with(POPUP_PREFIX) {
            let _ = win.close();
        }
    }
}

#[tauri::command]
async fn list_sandboxes(app: AppHandle) -> Result<Vec<SandboxProfile>, String> {
    let root = app_data_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || list_profiles(&root))
        .await
        .map_err(|e| format!("List sandboxes failed: {}", e))?
}

#[tauri::command]
async fn save_sandbox(app: AppHandle, mut profile: SandboxProfile) -> Result<SandboxProfile, String> {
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
    profile.proxy_url = validate_proxy_url(&profile.proxy_url)?;
    if !profile.proxy_url.is_empty() {
        let _: tauri::Url = profile
            .proxy_url
            .parse()
            .map_err(|e| format!("Invalid proxy URL '{}': {}", profile.proxy_url, e))?;
    }
    if profile.created_at == 0 {
        profile.created_at = now_millis();
    }
    profile.last_active_at = now_millis();

    let needs_recreate = load_profile(&root, &profile.id)
        .map(|prev| prev.proxy_url != profile.proxy_url || prev.user_agent != profile.user_agent)
        .unwrap_or(false);

    let saved = save_profile(&root, &profile)?;

    if needs_recreate {
        close_sandbox_popups(&app, &saved.id);
        let label = webview_label(&saved.id);
        if let Some(wv) = app.get_webview(&label) {
            let _ = wv.hide();
            let _ = wv.close();
        }
    }

    Ok(saved)
}

#[tauri::command]
async fn delete_sandbox_permanently(app: AppHandle, sandbox_id: String) -> Result<bool, String> {
    let clean_id = sanitize_id(&sandbox_id);
    close_sandbox_popups(&app, &clean_id);
    let label = webview_label(&clean_id);

    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.hide();
        let _ = wv.close();
    }

    let root = app_data_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || delete_sandbox_dir_with_retry(&root, &clean_id))
        .await
        .map_err(|e| format!("Delete task failed: {}", e))??;

    Ok(true)
}

#[tauri::command]
async fn sync_embedded_webview(
    app: AppHandle,
    sandbox_id: String,
    url: String,
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    visible: bool,
) -> Result<(), String> {
    let clean_id = sanitize_id(&sandbox_id);
    let label = webview_label(&clean_id);

    let main_window = app
        .get_window("main")
        .ok_or_else(|| "Main browser window not found".to_string())?;

    let scale = main_window.scale_factor().unwrap_or(1.0);
    let inner = main_window
        .inner_size()
        .map(|s| s.to_logical::<f64>(scale))
        .unwrap_or_else(|_| LogicalSize::new(width + x, height + y));
    let clamped_x = x.max(0.0).min((inner.width - 40.0).max(0.0));
    let clamped_y = y.max(0.0).min((inner.height - 40.0).max(0.0));
    let clamped_w = width.min((inner.width - clamped_x).max(0.0));
    let clamped_h = height.min((inner.height - clamped_y).max(0.0));

    if let Some(existing) = app.get_webview(&label) {
        if visible && clamped_w > 20.0 && clamped_h > 20.0 {
            let _ = existing.set_bounds(Rect {
                position: Position::Logical(LogicalPosition::new(clamped_x, clamped_y)),
                size: Size::Logical(LogicalSize::new(clamped_w, clamped_h)),
            });
            let _ = existing.show();
        } else {
            let _ = existing.hide();
        }
        return Ok(());
    }

    if !visible || clamped_w <= 20.0 || clamped_h <= 20.0 {
        return Ok(());
    }

    let root = app_data_root(&app)?;
    let profile = load_profile(&root, &clean_id).ok();
    let target = validate_http_url(&url)?;
    let parsed_url: tauri::Url = target
        .parse()
        .map_err(|e| format!("Invalid target URL '{}': {}", target, e))?;

    let isolated_data_dir = webview_data_dir(&root, &clean_id)?;
    let popup_app = app.clone();
    let popup_parent_id = clean_id.clone();
    let popup_ua = profile
        .as_ref()
        .map(|p| p.user_agent.trim().to_string())
        .unwrap_or_default();

    let mut builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed_url))
        .data_directory(isolated_data_dir)
        .on_new_window(move |url, features| {
            let scheme = url.scheme();
            if scheme != "http" && scheme != "https" && url.as_str() != "about:blank" {
                return NewWindowResponse::Deny;
            }
            let seq = POPUP_COUNTER.fetch_add(1, Ordering::Relaxed);
            let popup_label = format!("{}{}_{}", POPUP_PREFIX, popup_parent_id, seq);
            let blank_url: tauri::Url = match "about:blank".parse() {
                Ok(u) => u,
                Err(_) => return NewWindowResponse::Deny,
            };
            let initial_title = if url.as_str() == "about:blank" {
                "Sign In — SandVault"
            } else {
                url.as_str()
            };

            let mut popup_builder = WebviewWindowBuilder::new(
                &popup_app,
                popup_label,
                WebviewUrl::External(blank_url),
            )
            .title(initial_title)
            .inner_size(520.0, 680.0)
            .center()
            .window_features(features)
            .on_document_title_changed(|window, title| {
                let _ = window.set_title(&title);
            });

            if !popup_ua.is_empty() {
                popup_builder = popup_builder.user_agent(&popup_ua);
            }

            match popup_builder.build() {
                Ok(window) => NewWindowResponse::Create { window },
                Err(_) => NewWindowResponse::Deny,
            }
        });

    if let Some(ref prof) = profile {
        if !prof.user_agent.trim().is_empty() {
            builder = builder.user_agent(prof.user_agent.trim());
        }
        if !prof.proxy_url.trim().is_empty() {
            if let Ok(proxy_parsed) = prof.proxy_url.trim().parse::<tauri::Url>() {
                builder = builder.proxy_url(proxy_parsed);
            }
        }
    }

    main_window
        .add_child(
            builder,
            LogicalPosition::new(clamped_x, clamped_y),
            LogicalSize::new(clamped_w, clamped_h),
        )
        .map_err(|e| format!("Failed to attach embedded WebView2 pane: {}", e))?;

    Ok(())
}

#[tauri::command]
async fn hide_all_embedded_webviews(app: AppHandle) -> Result<(), String> {
    for (label, wv) in app.webviews() {
        if label.starts_with(CHILD_PREFIX) {
            let _ = wv.hide();
        }
    }
    Ok(())
}

#[tauri::command]
async fn close_embedded_webview(app: AppHandle, sandbox_id: String) -> Result<(), String> {
    let clean_id = sanitize_id(&sandbox_id);
    close_sandbox_popups(&app, &clean_id);
    let label = webview_label(&clean_id);
    if let Some(wv) = app.get_webview(&label) {
        if let Ok(cookies) = wv.cookies() {
            if let Ok(root) = app_data_root(&app) {
                save_cached_cookie_count(&root, &clean_id, cookies.len() as u64);
            }
        }
        let _ = wv.hide();
        wv.close()
            .map_err(|e| format!("Failed to close embedded webview: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
async fn suspend_embedded_webview(
    app: AppHandle,
    sandbox_id: String,
) -> Result<Option<String>, String> {
    let clean_id = sanitize_id(&sandbox_id);
    close_sandbox_popups(&app, &clean_id);
    let label = webview_label(&clean_id);
    let mut captured_url: Option<String> = None;

    if let Some(wv) = app.get_webview(&label) {
        if let Ok(root) = app_data_root(&app) {
            if let Ok(cookies) = wv.cookies() {
                save_cached_cookie_count(&root, &clean_id, cookies.len() as u64);
            }
            if let Ok(live_url) = wv.url() {
                let url_str = live_url.to_string();
                if url_str.starts_with("http://") || url_str.starts_with("https://") {
                    captured_url = Some(url_str.clone());
                    if let Ok(mut prof) = load_profile(&root, &clean_id) {
                        prof.current_url = url_str;
                        prof.last_active_at = now_millis();
                        let _ = save_profile(&root, &prof);
                    }
                }
            }
        }
        let _ = wv.hide();
        wv.close()
            .map_err(|e| format!("Failed to suspend embedded webview: {}", e))?;
    }

    Ok(captured_url)
}

#[tauri::command]
async fn list_awake_webviews(app: AppHandle) -> Result<Vec<String>, String> {
    let ids = app
        .webviews()
        .keys()
        .filter_map(|label| label.strip_prefix(CHILD_PREFIX).map(|id| id.to_string()))
        .collect();
    Ok(ids)
}

#[tauri::command]
async fn navigate_embedded_webview(
    app: AppHandle,
    sandbox_id: String,
    url: String,
) -> Result<(), String> {
    let label = webview_label(&sandbox_id);
    let valid = validate_http_url(&url)?;
    let parsed: tauri::Url = valid
        .parse()
        .map_err(|e| format!("Invalid URL '{}': {}", valid, e))?;
    if let Some(wv) = app.get_webview(&label) {
        wv.navigate(parsed)
            .map_err(|e| format!("Failed to navigate WebView2: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
async fn reload_embedded_webview(app: AppHandle, sandbox_id: String) -> Result<(), String> {
    let label = webview_label(&sandbox_id);
    if let Some(wv) = app.get_webview(&label) {
        wv.eval("window.location.reload()")
            .map_err(|e| format!("Failed to reload WebView2: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
async fn go_back_embedded_webview(app: AppHandle, sandbox_id: String) -> Result<(), String> {
    let label = webview_label(&sandbox_id);
    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.eval("window.history.back()");
    }
    Ok(())
}

#[tauri::command]
async fn go_forward_embedded_webview(app: AppHandle, sandbox_id: String) -> Result<(), String> {
    let label = webview_label(&sandbox_id);
    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.eval("window.history.forward()");
    }
    Ok(())
}

#[tauri::command]
async fn autofill_embedded_webview(
    app: AppHandle,
    sandbox_id: String,
    username: String,
    password: String,
) -> Result<(), String> {
    let clean_id = sanitize_id(&sandbox_id);
    let label = webview_label(&clean_id);
    let user_json = serde_json::to_string(&username).unwrap_or_else(|_| "\"\"".to_string());
    let pass_json = serde_json::to_string(&password).unwrap_or_else(|_| "\"\"".to_string());
    let script = format!(
        "(function(){{
          var u={user_json}, p={pass_json};
          function isVis(el){{
            return el && !el.disabled && el.offsetParent !== null;
          }}
          function setVal(el,v){{
            var proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
            var d = Object.getOwnPropertyDescriptor(proto,'value');
            if(d&&d.set) d.set.call(el,v); else el.value=v;
            el.dispatchEvent(new Event('input',{{bubbles:true}}));
            el.dispatchEvent(new Event('change',{{bubbles:true}}));
          }}
          var inputs=Array.from(document.querySelectorAll('input'));
          var passEl=inputs.find(function(i){{
            return isVis(i)&&(i.type==='password'||i.name==='Passwd'||i.autocomplete==='current-password');
          }});
          var userEl=inputs.find(function(i){{
            if(!isVis(i)) return false;
            var t=(i.type||'text').toLowerCase();
            var n=((i.name||'')+' '+(i.id||'')+' '+(i.autocomplete||'')+' '+(i.placeholder||'')).toLowerCase();
            return t==='email'||i.name==='identifier'||i.autocomplete==='username'||((t==='text'||t==='tel')&&/user|email|login|account|identifier|id/.test(n));
          }})||inputs.find(function(i){{
            var t=(i.type||'text').toLowerCase();
            return isVis(i)&&(t==='text'||t==='email');
          }});
          if(userEl&&u) setVal(userEl,u);
          if(passEl&&p) setVal(passEl,p);
        }})();",
        user_json = user_json,
        pass_json = pass_json
    );

    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.eval(&script);
    }

    let popup_prefix = format!("{}{}_", POPUP_PREFIX, clean_id);
    for (win_label, win) in app.webview_windows() {
        if win_label.starts_with(&popup_prefix) {
            let _ = win.eval(&script);
        }
    }

    Ok(())
}

#[tauri::command]
async fn window_start_drag(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_window("main") {
        let _ = win.start_dragging();
    }
    Ok(())
}

#[tauri::command]
async fn window_minimize(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_window("main") {
        let _ = win.minimize();
    }
    Ok(())
}

#[tauri::command]
async fn window_toggle_maximize(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_window("main") {
        if win.is_maximized().unwrap_or(false) {
            let _ = win.unmaximize();
        } else {
            let _ = win.maximize();
        }
    }
    Ok(())
}

#[tauri::command]
async fn window_close(app: AppHandle) -> Result<(), String> {
    close_all_popups(&app);
    for (label, wv) in app.webviews() {
        if label.starts_with(CHILD_PREFIX) {
            let _ = wv.close();
        }
    }
    app.exit(0);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let width = 1140.0;
            let height = 720.0;

            let main_window = WindowBuilder::new(app, "main")
                .title("SandVault — Isolated Multi-Session Browser")
                .inner_size(width, height)
                .min_inner_size(720.0, 480.0)
                .decorations(false)
                .resizable(true)
                .center()
                .build()?;

            let scale = main_window.scale_factor().unwrap_or(1.0);
            let actual = main_window
                .inner_size()
                .map(|s| s.to_logical::<f64>(scale))
                .unwrap_or_else(|_| LogicalSize::new(width, height));

            main_window.add_child(
                WebviewBuilder::new("main_ui", WebviewUrl::App("index.html".into())).auto_resize(),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(actual.width, actual.height),
            )?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed = event {
                    close_all_popups(window.app_handle());
                    for (label, wv) in window.app_handle().webviews() {
                        if label.starts_with(CHILD_PREFIX) {
                            let _ = wv.close();
                        }
                    }
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_sandboxes,
            save_sandbox,
            delete_sandbox_permanently,
            sync_embedded_webview,
            hide_all_embedded_webviews,
            close_embedded_webview,
            suspend_embedded_webview,
            list_awake_webviews,
            navigate_embedded_webview,
            reload_embedded_webview,
            go_back_embedded_webview,
            go_forward_embedded_webview,
            autofill_embedded_webview,
            inspector::get_storage_stats,
            inspector::inspect_sandbox_data,
            inspector::delete_sandbox_cookie,
            inspector::clear_sandbox_cookies,
            inspector::clear_sandbox_storage_only,
            inspector::clear_sandbox_cache_only,
            inspector::clear_sandbox_all_data,
            global_vault::list_global_accounts,
            global_vault::save_global_account,
            global_vault::delete_global_account,
            window_start_drag,
            window_minimize,
            window_toggle_maximize,
            window_close
        ])
        .run(tauri::generate_context!())
        .expect("error while running SandVault Tauri application");
}
