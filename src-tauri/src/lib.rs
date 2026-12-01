mod config;
mod pty;
mod wallpaper;

use config::LaunchOptions;
use pty::PtyState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let launch_options = LaunchOptions::from_env();
    tauri::Builder::default()
        .manage(PtyState::default())
        .manage(launch_options)
        .invoke_handler(tauri::generate_handler![
            config::get_launch_options,
            config::load_config,
            config::save_config,
            pty::get_system_info,
            pty::pty_spawn,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_kill,
            pty::pty_get_cwd,
            wallpaper::detect_wallpaper_palette,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Levantica");
}

