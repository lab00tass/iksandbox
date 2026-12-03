use crate::sandbox_store::{
    clear_partition_targets_with_retry, get_disk_stats, inspect_partition_files, load_profile,
    now_millis, sanitize_id, save_cached_cookie_count, validate_http_url, webview_data_dir,
    SandboxCookieRecord, SandboxDiskStats, SandboxInspectionPayload, CACHE_DIR_NAMES,
    STORAGE_DIR_NAMES,
};
use crate::{app_data_root, webview_label};
use std::thread;
use std::time::Duration;
use tauri::{
    webview::WebviewBuilder, AppHandle, LogicalPosition, LogicalSize, Manager, Webview, WebviewUrl,
};

fn ensure_webview_for_inspection(
    app: &AppHandle,
    sandbox_id: &str,
) -> Result<(Webview, bool), String> {
    let clean_id = sanitize_id(sandbox_id);
    let label = webview_label(&clean_id);

    if let Some(existing) = app.get_webview(&label) {
        return Ok((existing, false));
    }

    let root = app_data_root(app)?;
    let profile = load_profile(&root, &clean_id).ok();
    let target_str = profile
        .as_ref()
        .map(|p| {
            if p.current_url.trim().is_empty() {
                p.target_url.clone()
            } else {
                p.current_url.clone()
            }
        })
        .unwrap_or_else(|| "https://example.com".to_string());

    let valid_url = validate_http_url(&target_str)?;
    let parsed_url: tauri::Url = valid_url
        .parse()
        .map_err(|e| format!("Invalid target URL '{}': {}", valid_url, e))?;

    let main_window = app
        .get_window("main")
        .ok_or_else(|| "Main browser window not found".to_string())?;
    let isolated_data_dir = webview_data_dir(&root, &clean_id)?;

    let mut builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed_url))
        .data_directory(isolated_data_dir);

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

    let wv = main_window
        .add_child(
            builder,
            LogicalPosition::new(0.0, 0.0),
            LogicalSize::new(1.0, 1.0),
        )
        .map_err(|e| format!("Failed to attach hidden WebView2 session: {}", e))?;
    let _ = wv.hide();

    thread::sleep(Duration::from_millis(200));

    Ok((wv, true))
}

fn read_cookies_from_webview(wv: &Webview) -> Result<Vec<SandboxCookieRecord>, String> {
    let now = now_millis();
    let raw_cookies = wv
        .cookies()
        .map_err(|e| format!("Unable to read WebView2 cookies: {}", e))?;

    let records = raw_cookies
        .into_iter()
        .map(|c| {
            let name = c.name().to_string();
            let value = c.value().to_string();
            let domain = c.domain().unwrap_or("").to_string();
            let path = c.path().unwrap_or("/").to_string();
            let expires_at = c
                .expires_datetime()
                .map(|dt| dt.unix_timestamp().saturating_mul(1000));
            let http_only = c.http_only().unwrap_or(false);
            let secure = c.secure().unwrap_or(false);
            let same_site = c
                .same_site()
                .map(|s| format!("{:?}", s))
                .unwrap_or_else(|| "Unspecified".to_string());
            let id = format!("{}|{}|{}", name, domain, path);

            SandboxCookieRecord {
                id,
                name,
                value,
                domain,
                path,
                expires_at,
                http_only,
                secure,
                same_site,
                created_at: now,
                updated_at: now,
            }
        })
        .collect();

    Ok(records)
}

#[tauri::command]
pub async fn get_storage_stats(
    app: AppHandle,
    sandbox_id: String,
) -> Result<SandboxDiskStats, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let label = webview_label(&clean_id);
    let root = app_data_root(&app)?;

    let live_cookie_count = if let Some(wv) = app.get_webview(&label) {
        wv.cookies().ok().map(|list| list.len() as u64)
    } else {
        None
    };

    tauri::async_runtime::spawn_blocking(move || get_disk_stats(&root, &clean_id, live_cookie_count))
        .await
        .map_err(|e| format!("Storage stats task failed: {}", e))?
}

#[tauri::command]
pub async fn inspect_sandbox_data(
    app: AppHandle,
    sandbox_id: String,
) -> Result<SandboxInspectionPayload, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let root = app_data_root(&app)?;

    let (wv, was_temp) = ensure_webview_for_inspection(&app, &clean_id)?;
    let cookies_result = read_cookies_from_webview(&wv);
    if was_temp {
        let _ = wv.close();
    }
    let cookies = cookies_result?;
    save_cached_cookie_count(&root, &clean_id, cookies.len() as u64);

    let disk_data = tauri::async_runtime::spawn_blocking(move || {
        let profile = load_profile(&root, &clean_id)?;
        let (storage, cache, _, _, _) = inspect_partition_files(&root, &clean_id)?;
        Ok::<_, String>((profile, storage, cache))
    })
    .await
    .map_err(|e| format!("Inspection task failed: {}", e))??;

    Ok(SandboxInspectionPayload {
        profile: disk_data.0,
        cookies,
        storage: disk_data.1,
        cache: disk_data.2,
    })
}

#[tauri::command]
pub async fn delete_sandbox_cookie(
    app: AppHandle,
    sandbox_id: String,
    cookie_id: String,
) -> Result<bool, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let root = app_data_root(&app)?;
    let (wv, was_temp) = ensure_webview_for_inspection(&app, &clean_id)?;

    let raw_cookies = wv
        .cookies()
        .map_err(|e| format!("Unable to load WebView2 cookies: {}", e))?;
    let mut deleted = false;

    for cookie in raw_cookies {
        let key = format!(
            "{}|{}|{}",
            cookie.name(),
            cookie.domain().unwrap_or(""),
            cookie.path().unwrap_or("/")
        );
        if key == cookie_id {
            wv.delete_cookie(cookie)
                .map_err(|e| format!("Failed to delete WebView2 cookie: {}", e))?;
            deleted = true;
            break;
        }
    }

    thread::sleep(Duration::from_millis(120));
    if let Ok(remaining) = wv.cookies() {
        save_cached_cookie_count(&root, &clean_id, remaining.len() as u64);
    }

    if was_temp {
        let _ = wv.close();
    }

    Ok(deleted)
}

#[tauri::command]
pub async fn clear_sandbox_cookies(app: AppHandle, sandbox_id: String) -> Result<u64, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let root = app_data_root(&app)?;
    let (wv, was_temp) = ensure_webview_for_inspection(&app, &clean_id)?;

    let raw_cookies = wv
        .cookies()
        .map_err(|e| format!("Unable to load WebView2 cookies: {}", e))?;
    let count = raw_cookies.len() as u64;

    for cookie in raw_cookies {
        let _ = wv.delete_cookie(cookie);
    }

    thread::sleep(Duration::from_millis(160));
    save_cached_cookie_count(&root, &clean_id, 0);

    if was_temp {
        let _ = wv.close();
    } else {
        let _ = wv.eval("window.location.reload()");
    }

    Ok(count)
}

#[tauri::command]
pub async fn clear_sandbox_storage_only(app: AppHandle, sandbox_id: String) -> Result<bool, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let label = webview_label(&clean_id);

    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.eval("try{localStorage.clear();sessionStorage.clear();}catch(e){}");
        let _ = wv.hide();
        let _ = wv.close();
    }

    let root = app_data_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        clear_partition_targets_with_retry(&root, &clean_id, STORAGE_DIR_NAMES)
    })
    .await
    .map_err(|e| format!("Clear storage task failed: {}", e))??;

    Ok(true)
}

#[tauri::command]
pub async fn clear_sandbox_cache_only(app: AppHandle, sandbox_id: String) -> Result<bool, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let label = webview_label(&clean_id);

    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.hide();
        let _ = wv.close();
    }

    let root = app_data_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        clear_partition_targets_with_retry(&root, &clean_id, CACHE_DIR_NAMES)
    })
    .await
    .map_err(|e| format!("Clear cache task failed: {}", e))??;

    Ok(true)
}

#[tauri::command]
pub async fn clear_sandbox_all_data(app: AppHandle, sandbox_id: String) -> Result<bool, String> {
    let clean_id = sanitize_id(&sandbox_id);
    let root = app_data_root(&app)?;
    let (wv, was_temp) = ensure_webview_for_inspection(&app, &clean_id)?;

    wv.clear_all_browsing_data()
        .map_err(|e| format!("Failed to clear all WebView2 browsing data: {}", e))?;

    thread::sleep(Duration::from_millis(300));
    save_cached_cookie_count(&root, &clean_id, 0);

    if was_temp {
        let _ = wv.close();
    } else {
        let _ = wv.eval("window.location.reload()");
    }

    Ok(true)
}
