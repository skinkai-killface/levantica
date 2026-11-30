mod pty;
mod wallpaper;

use pty::PtyState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PtyState::default())
        .invoke_handler(tauri::generate_handler![
            pty::get_system_info,
            pty::pty_spawn,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_kill,
            wallpaper::detect_wallpaper_palette,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Levantica");
}

