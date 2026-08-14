use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, Runtime};

const CONFIG_FILE_NAME: &str = "config.json";
const DATABASE_FILE_NAME: &str = "okorunner.db";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfigFile {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub database_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseLocationInfo {
    pub path: String,
    pub is_custom: bool,
}

fn config_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map_err(|error| error.to_string())
}

fn config_file_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    Ok(config_dir(app)?.join(CONFIG_FILE_NAME))
}

pub fn default_database_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    Ok(config_dir(app)?.join(DATABASE_FILE_NAME))
}

pub fn read_config<R: Runtime>(app: &AppHandle<R>) -> Result<AppConfigFile, String> {
    let path = config_file_path(app)?;
    if !path.exists() {
        return Ok(AppConfigFile::default());
    }

    let raw = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw).map_err(|error| error.to_string())
}

fn write_config<R: Runtime>(app: &AppHandle<R>, config: &AppConfigFile) -> Result<(), String> {
    let dir = config_dir(app)?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let path = dir.join(CONFIG_FILE_NAME);
    let raw = serde_json::to_string_pretty(config).map_err(|error| error.to_string())?;
    fs::write(path, raw).map_err(|error| error.to_string())
}

fn is_symlink(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .map(|metadata| metadata.file_type().is_symlink())
        .unwrap_or(false)
}

fn remove_path_if_exists(path: &Path) -> Result<(), String> {
    if !path.exists() && !is_symlink(path) {
        return Ok(());
    }

    fs::remove_file(path).map_err(|error| error.to_string())
}

fn create_symlink(target: &Path, link: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(target, link).map_err(|error| error.to_string())
    }
    #[cfg(not(unix))]
    {
        let _ = (target, link);
        Err("このOSではカスタムDBパス未対応です".to_string())
    }
}

/// Ensure `okorunner.db` in AppConfig points at the configured location.
/// tauri-plugin-sql only opens relative names under AppConfig, so custom paths
/// are exposed via symlink.
pub fn apply_database_location<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let dir = config_dir(app)?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;

    let link = dir.join(DATABASE_FILE_NAME);
    let config = read_config(app)?;

    match config
        .database_path
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        Some(custom) => {
            let target = PathBuf::from(custom);
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent).map_err(|error| error.to_string())?;
            }
            if !target.exists() {
                // Touch an empty file so the symlink target exists before sqlx opens it.
                fs::File::create(&target).map_err(|error| error.to_string())?;
            }
            remove_path_if_exists(&link)?;
            create_symlink(&target, &link)?;
        }
        None => {
            if is_symlink(&link) {
                remove_path_if_exists(&link)?;
            }
        }
    }

    Ok(())
}

pub fn database_location_info<R: Runtime>(
    app: &AppHandle<R>,
) -> Result<DatabaseLocationInfo, String> {
    let config = read_config(app)?;
    if let Some(custom) = config
        .database_path
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        return Ok(DatabaseLocationInfo {
            path: custom.to_string(),
            is_custom: true,
        });
    }

    Ok(DatabaseLocationInfo {
        path: default_database_path(app)?.display().to_string(),
        is_custom: false,
    })
}

fn current_database_source<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let default = default_database_path(app)?;
    if default.exists() || is_symlink(&default) {
        return default.canonicalize().or_else(|_| Ok(default));
    }
    Ok(default)
}

pub fn set_database_path_copy<R: Runtime>(app: &AppHandle<R>, dest: String) -> Result<(), String> {
    let dest_path = PathBuf::from(dest.trim());
    if dest_path.as_os_str().is_empty() {
        return Err("保存先が空です".to_string());
    }
    if let Some(parent) = dest_path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }

    let source = current_database_source(app)?;
    if source.exists() {
        fs::copy(&source, &dest_path).map_err(|error| error.to_string())?;
        // Best-effort copy of WAL/SHM companions when present.
        let wal = PathBuf::from(format!("{}-wal", source.display()));
        let shm = PathBuf::from(format!("{}-shm", source.display()));
        if wal.exists() {
            let _ = fs::copy(&wal, format!("{}-wal", dest_path.display()));
        }
        if shm.exists() {
            let _ = fs::copy(&shm, format!("{}-shm", dest_path.display()));
        }
    } else {
        fs::File::create(&dest_path).map_err(|error| error.to_string())?;
    }

    let mut config = read_config(app)?;
    config.database_path = Some(dest_path.display().to_string());
    write_config(app, &config)
}

pub fn set_database_path_open<R: Runtime>(app: &AppHandle<R>, path: String) -> Result<(), String> {
    let chosen = PathBuf::from(path.trim());
    if chosen.as_os_str().is_empty() {
        return Err("ファイルパスが空です".to_string());
    }
    if !chosen.exists() {
        return Err("指定したファイルが見つかりません".to_string());
    }
    if !chosen.is_file() {
        return Err("ファイルを指定してください".to_string());
    }

    let mut config = read_config(app)?;
    config.database_path = Some(chosen.display().to_string());
    write_config(app, &config)
}

pub fn reset_database_location<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let default = default_database_path(app)?;
    let source = current_database_source(app)?;

    if source.exists() {
        if is_symlink(&default) || source != default {
            let tmp = default.with_extension("db.okorunner-tmp");
            fs::copy(&source, &tmp).map_err(|error| error.to_string())?;
            remove_path_if_exists(&default)?;
            fs::rename(&tmp, &default).map_err(|error| error.to_string())?;
        }
    } else if is_symlink(&default) {
        remove_path_if_exists(&default)?;
    }

    let mut config = read_config(app)?;
    config.database_path = None;
    write_config(app, &config)
}
