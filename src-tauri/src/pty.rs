use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use tauri::ipc::Channel;
use tauri::State;

pub struct PtySession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn MasterPty + Send>,
    child: Box<dyn Child + Send + Sync>,
    pid: Option<u32>,
}

pub struct PtyState {
    next_id: AtomicU32,
    sessions: Arc<Mutex<HashMap<u32, PtySession>>>,
}

impl Default for PtyState {
    fn default() -> Self {
        Self {
            next_id: AtomicU32::new(1),
            sessions: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase", tag = "event", content = "data")]
pub enum PtyChannelEvent {
    Output(String),
    Exit,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpawnResult {
    pub session_id: u32,
    pub shell: String,
    pub cwd: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub home_dir: String,
    pub shell: String,
    pub username: String,
    pub desktop: String,
    pub is_tiling_wm: bool,
}

fn resolve_shell(requested: Option<String>) -> String {
    if let Some(shell) = requested.filter(|s| !s.trim().is_empty()) {
        return shell;
    }
    if let Ok(shell) = std::env::var("SHELL") {
        if !shell.trim().is_empty() {
            return shell;
        }
    }
    for candidate in ["/bin/fish", "/bin/zsh", "/bin/bash", "/bin/sh"] {
        if std::path::Path::new(candidate).exists() {
            return candidate.to_string();
        }
    }
    "/bin/sh".to_string()
}

fn resolve_cwd(requested: Option<String>) -> PathBuf {
    if let Some(dir) = requested.filter(|s| !s.trim().is_empty()) {
        let path = PathBuf::from(&dir);
        if path.is_dir() {
            return path;
        }
    }
    if let Some(home) = std::env::var_os("HOME") {
        let path = PathBuf::from(home);
        if path.is_dir() {
            return path;
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("/"))
}

fn incomplete_utf8_tail_len(buf: &[u8]) -> usize {
    let check_start = buf.len().saturating_sub(4);
    for i in (check_start..buf.len()).rev() {
        let b = buf[i];
        if b < 0x80 {
            return 0;
        }
        if b >= 0xC0 {
            let expected_len = if b < 0xE0 {
                2
            } else if b < 0xF0 {
                3
            } else if b < 0xF8 {
                4
            } else {
                return 0;
            };
            let available = buf.len() - i;
            return if available < expected_len {
                available
            } else {
                0
            };
        }
    }
    0
}

fn detect_tiling_wm(desktop: &str) -> bool {
    for var in [
        "HYPRLAND_INSTANCE_SIGNATURE",
        "SWAYSOCK",
        "I3SOCK",
        "NIRI_SOCKET",
    ] {
        if std::env::var(var).is_ok_and(|v| !v.trim().is_empty()) {
            return true;
        }
    }

    let session = std::env::var("XDG_SESSION_DESKTOP").unwrap_or_default();
    let combined = format!("{desktop} {session}").to_lowercase();
    [
        "hyprland",
        "sway",
        "i3",
        "bspwm",
        "niri",
        "river",
        "awesome",
        "dwm",
        "qtile",
        "xmonad",
        "herbstluftwm",
    ]
    .iter()
    .any(|wm| combined.contains(wm))
}

#[tauri::command]
pub fn get_system_info() -> SystemInfo {
    let home_dir = std::env::var("HOME").unwrap_or_else(|_| "/".to_string());
    let shell = resolve_shell(None);
    let username = std::env::var("USER").unwrap_or_else(|_| "user".to_string());
    let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_else(|_| "Linux".to_string());
    let is_tiling_wm = detect_tiling_wm(&desktop);
    SystemInfo {
        home_dir,
        shell,
        username,
        desktop,
        is_tiling_wm,
    }
}

#[tauri::command]
pub fn pty_spawn(
    state: State<'_, PtyState>,
    cols: u16,
    rows: u16,
    cwd: Option<String>,
    shell: Option<String>,
    command: Option<Vec<String>>,
    on_event: Channel<PtyChannelEvent>,
) -> Result<SpawnResult, String> {
    let pty_system = native_pty_system();
    let cols = cols.max(2);
    let rows = rows.max(1);

    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("Failed to open PTY: {e}"))?;

    let cwd_path = resolve_cwd(cwd);
    let cwd_str = cwd_path.to_string_lossy().to_string();

    let (shell_path, mut cmd) = if let Some(args) = command.filter(|a| !a.is_empty()) {
        let program = args[0].clone();
        let mut builder = CommandBuilder::new(&program);
        if args.len() > 1 {
            builder.args(&args[1..]);
        }
        (program, builder)
    } else {
        let resolved = resolve_shell(shell);
        let builder = CommandBuilder::new(&resolved);
        (resolved, builder)
    };

    cmd.cwd(&cwd_path);
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    cmd.env("TERM_PROGRAM", "Levantica");
    cmd.env("TERM_PROGRAM_VERSION", env!("CARGO_PKG_VERSION"));

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("Failed to spawn '{shell_path}': {e}"))?;
    let pid = child.process_id();

    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Failed to clone PTY reader: {e}"))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Failed to obtain PTY writer: {e}"))?;

    let session_id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let sessions = Arc::clone(&state.sessions);

    {
        let mut guard = sessions
            .lock()
            .map_err(|_| "PTY session lock poisoned".to_string())?;
        guard.insert(
            session_id,
            PtySession {
                writer,
                master: pair.master,
                child,
                pid,
            },
        );
    }

    std::thread::Builder::new()
        .name(format!("pty-reader-{session_id}"))
        .spawn(move || {
            let mut chunk = vec![0u8; 65536];
            let mut pending: Vec<u8> = Vec::with_capacity(65536);

            loop {
                match reader.read(&mut chunk) {
                    Ok(0) => break,
                    Ok(n) => {
                        pending.extend_from_slice(&chunk[..n]);
                        let tail_len = incomplete_utf8_tail_len(&pending);
                        let emit_len = pending.len() - tail_len;
                        if emit_len > 0 {
                            let text = String::from_utf8_lossy(&pending[..emit_len]).into_owned();
                            let _ = on_event.send(PtyChannelEvent::Output(text));
                            pending.drain(..emit_len);
                        }
                    }
                    Err(_) => break,
                }
            }

            if !pending.is_empty() {
                let text = String::from_utf8_lossy(&pending).into_owned();
                let _ = on_event.send(PtyChannelEvent::Output(text));
            }

            let removed = if let Ok(mut guard) = sessions.lock() {
                guard.remove(&session_id)
            } else {
                None
            };
            if let Some(mut session) = removed {
                let _ = session.child.wait();
            }

            let _ = on_event.send(PtyChannelEvent::Exit);
        })
        .map_err(|e| format!("Failed to start PTY reader thread: {e}"))?;

    Ok(SpawnResult {
        session_id,
        shell: shell_path,
        cwd: cwd_str,
    })
}

#[tauri::command]
pub fn pty_write(state: State<'_, PtyState>, session_id: u32, data: String) -> Result<(), String> {
    let mut guard = state
        .sessions
        .lock()
        .map_err(|_| "PTY session lock poisoned".to_string())?;
    let session = guard
        .get_mut(&session_id)
        .ok_or_else(|| format!("PTY session {session_id} not found"))?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|e| format!("Failed to write to PTY {session_id}: {e}"))?;
    session
        .writer
        .flush()
        .map_err(|e| format!("Failed to flush PTY {session_id}: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn pty_resize(
    state: State<'_, PtyState>,
    session_id: u32,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let guard = state
        .sessions
        .lock()
        .map_err(|_| "PTY session lock poisoned".to_string())?;
    if let Some(session) = guard.get(&session_id) {
        session
            .master
            .resize(PtySize {
                rows: rows.max(1),
                cols: cols.max(2),
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Failed to resize PTY {session_id}: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn pty_kill(state: State<'_, PtyState>, session_id: u32) -> Result<(), String> {
    let removed = {
        let mut guard = state
            .sessions
            .lock()
            .map_err(|_| "PTY session lock poisoned".to_string())?;
        guard.remove(&session_id)
    };
    if let Some(mut session) = removed {
        let _ = session.child.kill();
        let _ = session.child.wait();
    }
    Ok(())
}

#[tauri::command]
pub fn pty_get_cwd(state: State<'_, PtyState>, session_id: u32) -> Option<String> {
    let pid = {
        let guard = state.sessions.lock().ok()?;
        guard.get(&session_id)?.pid?
    };
    std::fs::read_link(format!("/proc/{pid}/cwd"))
        .ok()
        .map(|p| p.to_string_lossy().to_string())
}
