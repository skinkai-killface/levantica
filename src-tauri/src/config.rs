use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use tauri::State;

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchOptions {
    pub cwd: Option<String>,
    pub command: Option<Vec<String>>,
}

impl LaunchOptions {
    pub fn from_env() -> Self {
        let mut args = std::env::args().skip(1);
        let mut cwd: Option<String> = None;
        let mut command: Option<Vec<String>> = None;

        while let Some(arg) = args.next() {
            match arg.as_str() {
                "-d" | "--cwd" | "--working-directory" => {
                    if let Some(dir) = args.next() {
                        cwd = Some(expand_tilde(&dir));
                    }
                }
                "-e" | "--command" => {
                    let rest: Vec<String> = args.collect();
                    if !rest.is_empty() {
                        command = Some(rest);
                    }
                    break;
                }
                other if other.starts_with("--cwd=") => {
                    cwd = Some(expand_tilde(other.trim_start_matches("--cwd=")));
                }
                other if other.starts_with("--working-directory=") => {
                    cwd = Some(expand_tilde(
                        other.trim_start_matches("--working-directory="),
                    ));
                }
                _ => {}
            }
        }

        Self { cwd, command }
    }
}

fn expand_tilde(path: &str) -> String {
    if path == "~" {
        return std::env::var("HOME").unwrap_or_else(|_| path.to_string());
    }
    if let Some(rest) = path.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return format!("{home}/{rest}");
        }
    }
    path.to_string()
}

fn config_file_path() -> Option<PathBuf> {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        if !xdg.trim().is_empty() {
            return Some(PathBuf::from(xdg).join("levantica").join("config.json"));
        }
    }
    std::env::var_os("HOME").map(|home| {
        PathBuf::from(home)
            .join(".config")
            .join("levantica")
            .join("config.json")
    })
}

#[tauri::command]
pub fn get_launch_options(state: State<'_, LaunchOptions>) -> LaunchOptions {
    state.inner().clone()
}

#[tauri::command]
pub fn load_config() -> Option<Value> {
    let path = config_file_path()?;
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

#[tauri::command]
pub fn save_config(config: Value) -> Result<(), String> {
    let path = config_file_path().ok_or_else(|| "Unable to resolve config path".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {e}"))?;
    }
    let serialized = serde_json::to_string_pretty(&config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    fs::write(path, format!("{serialized}\n"))
        .map_err(|e| format!("Failed to write config: {e}"))?;
    Ok(())
}
