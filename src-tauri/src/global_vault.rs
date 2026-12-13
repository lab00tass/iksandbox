use crate::app_data_root;
use crate::sandbox_store::{now_millis, sanitize_id};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalGoogleAccount {
    pub id: String,
    pub label: String,
    pub email: String,
    pub password: String,
    #[serde(default = "default_passkey_method")]
    pub passkey_method: String,
    #[serde(default)]
    pub passkey_hint: String,
    #[serde(default)]
    pub totp_secret: String,
    #[serde(default)]
    pub recovery_codes: String,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub updated_at: u64,
}

fn default_passkey_method() -> String {
    "passkey-windows-hello".to_string()
}

fn vault_file_path(root: &Path) -> PathBuf {
    root.join("global_accounts.json")
}

fn read_vault_sync(root: &Path) -> Vec<GlobalGoogleAccount> {
    let path = vault_file_path(root);
    let Ok(raw) = fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<GlobalGoogleAccount>>(&raw).unwrap_or_default()
}

fn write_vault_sync(root: &Path, items: &[GlobalGoogleAccount]) -> Result<(), String> {
    if !root.exists() {
        fs::create_dir_all(root).map_err(|e| format!("Unable to create app data root: {}", e))?;
    }
    let path = vault_file_path(root);
    let serialized = serde_json::to_string_pretty(items)
        .map_err(|e| format!("Failed to serialize global vault: {}", e))?;
    fs::write(path, serialized).map_err(|e| format!("Failed to save global vault: {}", e))?;
    Ok(())
}

#[tauri::command]
pub async fn list_global_accounts(app: AppHandle) -> Result<Vec<GlobalGoogleAccount>, String> {
    let root = app_data_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || read_vault_sync(&root))
        .await
        .map_err(|e| format!("Failed to read global vault: {}", e))
}

#[tauri::command]
pub async fn save_global_account(
    app: AppHandle,
    mut account: GlobalGoogleAccount,
) -> Result<GlobalGoogleAccount, String> {
    let root = app_data_root(&app)?;
    account.id = sanitize_id(&account.id);
    if account.id.is_empty() {
        account.id = format!("gacct_{}", now_millis());
    }
    account.email = account.email.trim().to_string();
    if account.email.is_empty() {
        return Err("Google email or username is required.".to_string());
    }
    if account.label.trim().is_empty() {
        account.label = account.email.clone();
    } else {
        account.label = account.label.trim().to_string();
    }
    account.passkey_hint = account.passkey_hint.trim().to_string();
    account.totp_secret = account.totp_secret.replace(' ', "").to_uppercase();
    account.notes = account.notes.trim().to_string();
    let now = now_millis();
    if account.created_at == 0 {
        account.created_at = now;
    }
    account.updated_at = now;

    tauri::async_runtime::spawn_blocking(move || {
        let mut list = read_vault_sync(&root);
        if let Some(pos) = list.iter().position(|item| item.id == account.id) {
            list[pos] = account.clone();
        } else {
            list.insert(0, account.clone());
        }
        write_vault_sync(&root, &list)?;
        Ok(account)
    })
    .await
    .map_err(|e| format!("Failed to save global account: {}", e))?
}

#[tauri::command]
pub async fn delete_global_account(app: AppHandle, account_id: String) -> Result<bool, String> {
    let root = app_data_root(&app)?;
    let clean_id = sanitize_id(&account_id);
    tauri::async_runtime::spawn_blocking(move || {
        let mut list = read_vault_sync(&root);
        let prev_len = list.len();
        list.retain(|item| item.id != clean_id);
        write_vault_sync(&root, &list)?;
        Ok(list.len() < prev_len)
    })
    .await
    .map_err(|e| format!("Failed to delete global account: {}", e))?
}
