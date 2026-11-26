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
}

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
    let default_ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36".to_string();

    let starter = SandboxProfile {
        id: "sbx_default_01".to_string(),
        name: "Account 1".to_string(),
        target_url: "https://example.com".to_string(),
        current_url: "https://example.com".to_string(),
        username: "".to_string(),
        password: "".to_string(),
        notes: "Primary permanent sandbox".to_string(),
        user_agent: default_ua,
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
    // Wait briefly so WebView2 on Windows releases file handles on webview_data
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

pub fn get_disk_stats(base_app_dir: &Path, id: &str) -> Result<SandboxDiskStats, String> {
    let wv_dir = webview_data_dir(base_app_dir, id)?;
    let (disk_bytes, file_count) = dir_stats_recursive(&wv_dir);
    Ok(SandboxDiskStats {
        sandbox_id: sanitize_id(id),
        data_directory: wv_dir.to_string_lossy().to_string(),
        disk_bytes,
        file_count,
    })
}
