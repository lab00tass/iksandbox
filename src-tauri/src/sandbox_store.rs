use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxProfile {
    pub id: String,
    pub name: String,
    pub target_url: String,
    pub current_url: String,
    pub username: String,
    pub password: String,
    pub notes: String,
    pub user_agent: String,
    #[serde(default)]
    pub proxy_url: String,
    #[serde(default)]
    pub global_account_id: String,
    pub accent_color: String,
    pub group: String,
    pub created_at: u64,
    pub last_active_at: u64,
    pub is_open_in_workspace: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxDiskStats {
    pub sandbox_id: String,
    pub data_directory: String,
    pub disk_bytes: u64,
    pub file_count: u64,
    pub cookie_count: u64,
    pub storage_count: u64,
    pub cache_count: u64,
    pub cache_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxCookieRecord {
    pub id: String,
    pub name: String,
    pub value: String,
    pub domain: String,
    pub path: String,
    pub expires_at: Option<i64>,
    pub http_only: bool,
    pub secure: bool,
    pub same_site: String,
    pub created_at: u64,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxStorageRecord {
    pub scope: String,
    pub origin: String,
    pub key: String,
    pub value: String,
    pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxCacheRecord {
    pub id: String,
    pub url: String,
    pub method: String,
    pub status: u16,
    pub content_type: String,
    pub size_bytes: u64,
    pub cached_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandboxInspectionPayload {
    pub profile: SandboxProfile,
    pub cookies: Vec<SandboxCookieRecord>,
    pub storage: Vec<SandboxStorageRecord>,
    pub cache: Vec<SandboxCacheRecord>,
}

pub const CACHE_DIR_NAMES: &[&str] = &[
    "Cache",
    "Code Cache",
    "GPUCache",
    "DawnGraphiteCache",
    "DawnWebGPUCache",
    "GrShaderCache",
    "ShaderCache",
];

pub const STORAGE_DIR_NAMES: &[&str] = &[
    "Local Storage",
    "Session Storage",
    "IndexedDB",
    "Service Worker",
    "Shared Dictionary",
];

pub fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn sanitize_id(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
}

pub fn validate_http_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok("https://example.com".to_string());
    }
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        Ok(trimmed.to_string())
    } else if trimmed.starts_with('/') {
        Ok("https://example.com".to_string())
    } else {
        Ok(format!("https://{}", trimmed))
    }
}

pub fn validate_proxy_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    let lower = trimmed.to_ascii_lowercase();
    let normalized = if lower.starts_with("socks5h://") {
        format!("socks5://{}", &trimmed[10..])
    } else if lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("socks5://")
    {
        trimmed.to_string()
    } else if !trimmed.contains("://") {
        format!("http://{}", trimmed)
    } else {
        return Err("Proxy URL must use http://, https://, or socks5://".to_string());
    };
    Ok(normalized)
}

pub fn sandboxes_root(base_app_dir: &Path) -> PathBuf {
    base_app_dir.join("sandboxes")
}

pub fn sandbox_dir(base_app_dir: &Path, id: &str) -> Result<PathBuf, String> {
    let clean = sanitize_id(id);
    if clean.is_empty() {
        return Err("Invalid sandbox identifier".to_string());
    }
    Ok(sandboxes_root(base_app_dir).join(clean))
}

pub fn webview_data_dir(base_app_dir: &Path, id: &str) -> Result<PathBuf, String> {
    let dir = sandbox_dir(base_app_dir, id)?.join("webview_data");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create webview data dir: {}", e))?;
    Ok(dir)
}

pub fn save_cached_cookie_count(base_app_dir: &Path, id: &str, count: u64) {
    if let Ok(dir) = sandbox_dir(base_app_dir, id) {
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(dir.join("cookie_count.txt"), count.to_string());
    }
}

pub fn load_cached_cookie_count(base_app_dir: &Path, id: &str) -> u64 {
    if let Ok(dir) = sandbox_dir(base_app_dir, id) {
        if let Ok(raw) = fs::read_to_string(dir.join("cookie_count.txt")) {
            if let Ok(val) = raw.trim().parse::<u64>() {
                return val;
            }
        }
    }
    0
}

pub fn save_profile(base_app_dir: &Path, profile: &SandboxProfile) -> Result<SandboxProfile, String> {
    let dir = sandbox_dir(base_app_dir, &profile.id)?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create sandbox folder: {}", e))?;
    let _ = webview_data_dir(base_app_dir, &profile.id)?;

    let profile_path = dir.join("profile.json");
    let json = serde_json::to_string_pretty(profile)
        .map_err(|e| format!("Failed to serialize sandbox profile: {}", e))?;
    fs::write(profile_path, json).map_err(|e| format!("Failed to write profile.json: {}", e))?;
    Ok(profile.clone())
}

pub fn load_profile(base_app_dir: &Path, id: &str) -> Result<SandboxProfile, String> {
    let profile_path = sandbox_dir(base_app_dir, id)?.join("profile.json");
    let raw = fs::read_to_string(profile_path)
        .map_err(|e| format!("Sandbox profile not found: {}", e))?;
    serde_json::from_str::<SandboxProfile>(&raw)
        .map_err(|e| format!("Invalid profile.json: {}", e))
}

pub fn seed_initial_if_needed(base_app_dir: &Path) {
    let root = sandboxes_root(base_app_dir);
    let flag = root.join(".initialized");
    if flag.exists() {
        return;
    }
    let _ = fs::create_dir_all(&root);
    let now = now_millis();
    let default_ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36".to_string();

    let starter = SandboxProfile {
        id: "sbx_default_01".to_string(),
        name: "Account 1".to_string(),
        target_url: "https://example.com".to_string(),
        current_url: "https://example.com".to_string(),
        username: "".to_string(),
        password: "".to_string(),
        notes: "Primary permanent sandbox".to_string(),
        user_agent: default_ua,
        proxy_url: String::new(),
        global_account_id: String::new(),
        accent_color: "#2563EB".to_string(),
        group: "General".to_string(),
        created_at: now,
        last_active_at: now,
        is_open_in_workspace: true,
    };

    let _ = save_profile(base_app_dir, &starter);
    let _ = fs::write(flag, "1");
}

pub fn list_profiles(base_app_dir: &Path) -> Result<Vec<SandboxProfile>, String> {
    seed_initial_if_needed(base_app_dir);
    let root = sandboxes_root(base_app_dir);
    if !root.exists() {
        return Ok(Vec::new());
    }
    let mut list = Vec::new();
    let entries = fs::read_dir(&root).map_err(|e| format!("Failed to read sandboxes dir: {}", e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let profile_file = path.join("profile.json");
            if let Ok(raw) = fs::read_to_string(profile_file) {
                if let Ok(profile) = serde_json::from_str::<SandboxProfile>(&raw) {
                    list.push(profile);
                }
            }
        }
    }
    list.sort_by_key(|p| p.created_at);
    Ok(list)
}

pub fn delete_sandbox_dir_with_retry(base_app_dir: &Path, id: &str) -> Result<(), String> {
    let dir = sandbox_dir(base_app_dir, id)?;
    if !dir.exists() {
        return Ok(());
    }
    thread::sleep(Duration::from_millis(280));
    let mut last_err = None;
    for _ in 0..8 {
        match fs::remove_dir_all(&dir) {
            Ok(_) => return Ok(()),
            Err(e) => {
                last_err = Some(e);
                thread::sleep(Duration::from_millis(180));
            }
        }
    }
    if dir.exists() {
        if let Some(err) = last_err {
            return Err(format!("Failed to permanently remove sandbox folder: {}", err));
        }
    }
    Ok(())
}

fn dir_stats_recursive(path: &Path) -> (u64, u64) {
    let mut bytes = 0u64;
    let mut files = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                let (b, f) = dir_stats_recursive(&p);
                bytes += b;
                files += f;
            } else if let Ok(meta) = entry.metadata() {
                bytes += meta.len();
                files += 1;
            }
        }
    }
    (bytes, files)
}

fn resolve_profile_partition_root(wv_dir: &Path) -> PathBuf {
    let eb_default = wv_dir.join("EBWebView").join("Default");
    if eb_default.exists() {
        return eb_default;
    }
    let default_dir = wv_dir.join("Default");
    if default_dir.exists() {
        return default_dir;
    }
    wv_dir.to_path_buf()
}

fn format_bytes_human(bytes: u64) -> String {
    if bytes == 0 {
        return "0 B".to_string();
    }
    let units = ["B", "KB", "MB", "GB"];
    let mut val = bytes as f64;
    let mut idx = 0usize;
    while val >= 1024.0 && idx < units.len() - 1 {
        val /= 1024.0;
        idx += 1;
    }
    if idx == 0 {
        format!("{} B", bytes)
    } else {
        format!("{:.1} {}", val, units[idx])
    }
}

pub fn inspect_partition_files(
    base_app_dir: &Path,
    id: &str,
) -> Result<(Vec<SandboxStorageRecord>, Vec<SandboxCacheRecord>, u64, u64, u64), String> {
    let wv_dir = webview_data_dir(base_app_dir, id)?;
    let part_root = resolve_profile_partition_root(&wv_dir);
    let now = now_millis();

    let mut storage_records = Vec::new();
    let mut cache_records = Vec::new();
    let mut storage_count = 0u64;
    let mut cache_count = 0u64;
    let mut cache_bytes = 0u64;

    for name in STORAGE_DIR_NAMES {
        let p = part_root.join(name);
        if p.exists() {
            let (bytes, files) = dir_stats_recursive(&p);
            if files > 0 || bytes > 0 {
                storage_count += 1;
                let scope = if *name == "Session Storage" {
                    "session"
                } else {
                    "local"
                };
                storage_records.push(SandboxStorageRecord {
                    scope: scope.to_string(),
                    origin: "WebView2 Partition".to_string(),
                    key: (*name).to_string(),
                    value: format!(
                        "{} across {} isolated files",
                        format_bytes_human(bytes),
                        files
                    ),
                    updated_at: now,
                });
            }
        }
    }

    for name in CACHE_DIR_NAMES {
        let p = part_root.join(name);
        if p.exists() {
            let (bytes, files) = dir_stats_recursive(&p);
            if files > 0 || bytes > 0 {
                cache_count += files;
                cache_bytes += bytes;
                cache_records.push(SandboxCacheRecord {
                    id: format!("cache_{}", name.replace(' ', "_").to_lowercase()),
                    url: p.to_string_lossy().to_string(),
                    method: "CACHE".to_string(),
                    status: 200,
                    content_type: format!("{} ({} files)", name, files),
                    size_bytes: bytes,
                    cached_at: now,
                });
            }
        }
    }

    let network_dir = part_root.join("Network");
    if network_dir.exists() {
        let (bytes, files) = dir_stats_recursive(&network_dir);
        if files > 0 || bytes > 0 {
            cache_records.push(SandboxCacheRecord {
                id: "partition_network".to_string(),
                url: network_dir.to_string_lossy().to_string(),
                method: "DISK".to_string(),
                status: 200,
                content_type: format!("Network / Cookie Store ({} files)", files),
                size_bytes: bytes,
                cached_at: now,
            });
        }
    }

    if cache_records.is_empty() {
        let (total_bytes, total_files) = dir_stats_recursive(&wv_dir);
        cache_records.push(SandboxCacheRecord {
            id: sanitize_id(id),
            url: wv_dir.to_string_lossy().to_string(),
            method: "DISK".to_string(),
            status: 200,
            content_type: format!("WebView2 Partition Directory ({} files)", total_files),
            size_bytes: total_bytes,
            cached_at: now,
        });
    }

    Ok((
        storage_records,
        cache_records,
        storage_count,
        cache_count,
        cache_bytes,
    ))
}

pub fn clear_partition_targets_with_retry(
    base_app_dir: &Path,
    id: &str,
    folder_names: &[&str],
) -> Result<(), String> {
    let wv_dir = webview_data_dir(base_app_dir, id)?;
    let candidates = [
        wv_dir.join("EBWebView").join("Default"),
        wv_dir.join("Default"),
        wv_dir.clone(),
    ];

    thread::sleep(Duration::from_millis(260));

    for base in candidates {
        if !base.exists() {
            continue;
        }
        for name in folder_names {
            let target = base.join(name);
            if !target.exists() {
                continue;
            }
            for _ in 0..8 {
                if fs::remove_dir_all(&target).is_ok() {
                    break;
                }
                thread::sleep(Duration::from_millis(160));
            }
        }
    }

    Ok(())
}

pub fn get_disk_stats(
    base_app_dir: &Path,
    id: &str,
    live_cookie_count: Option<u64>,
) -> Result<SandboxDiskStats, String> {
    let wv_dir = webview_data_dir(base_app_dir, id)?;
    let (disk_bytes, file_count) = dir_stats_recursive(&wv_dir);
    let part_root = resolve_profile_partition_root(&wv_dir);

    let mut storage_count = 0u64;
    for name in STORAGE_DIR_NAMES {
        let p = part_root.join(name);
        if p.exists() {
            let (b, f) = dir_stats_recursive(&p);
            if f > 0 || b > 0 {
                storage_count += 1;
            }
        }
    }

    let mut cache_count = 0u64;
    let mut cache_bytes = 0u64;
    for name in CACHE_DIR_NAMES {
        let p = part_root.join(name);
        if p.exists() {
            let (b, f) = dir_stats_recursive(&p);
            cache_bytes += b;
            cache_count += f;
        }
    }

    let cookie_count = if let Some(live) = live_cookie_count {
        save_cached_cookie_count(base_app_dir, id, live);
        live
    } else {
        load_cached_cookie_count(base_app_dir, id)
    };

    Ok(SandboxDiskStats {
        sandbox_id: sanitize_id(id),
        data_directory: wv_dir.to_string_lossy().to_string(),
        disk_bytes,
        file_count,
        cookie_count,
        storage_count,
        cache_count,
        cache_bytes,
    })
}
