use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::imageops::FilterType;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperPaletteResult {
    pub seed_color: String,
    pub extracted_colors: Vec<String>,
    pub wallpaper_path: Option<String>,
    pub source: String,
    pub preview_data_url: Option<String>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CachedWallpaperPalette {
    path: String,
    mtime_secs: u64,
    result: WallpaperPaletteResult,
}

fn expand_tilde(raw: &str) -> PathBuf {
    let trimmed = raw.trim().trim_matches('\'').trim_matches('"');
    let stripped = trimmed.strip_prefix("file://").unwrap_or(trimmed);
    if let Some(rest) = stripped.strip_prefix("~/") {
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home).join(rest);
        }
    }
    PathBuf::from(stripped)
}

fn detect_serpantinum_wallpaper(home: &Path) -> Option<(PathBuf, String)> {
    let wall_dir = home.join(".cache/serpantinum/wallpaper");
    if !wall_dir.is_dir() {
        return None;
    }

    let preferred = [
        "current_DP-1",
        "current_DP-2",
        "current_DP-3",
        "current_eDP-1",
        "current_HDMI-A-1",
    ];
    for name in preferred {
        let candidate = wall_dir.join(name);
        if let Ok(content) = fs::read_to_string(&candidate) {
            let path = expand_tilde(&content);
            if path.is_file() {
                return Some((path, "Serpantinum (Hyprland)".to_string()));
            }
        }
    }

    if let Ok(entries) = fs::read_dir(&wall_dir) {
        for entry in entries.flatten() {
            let file_name = entry.file_name();
            let name = file_name.to_string_lossy();
            if name.starts_with("current_")
                && !name.ends_with("_name")
                && !name.ends_with(".png")
                && !name.ends_with(".json")
            {
                if let Ok(content) = fs::read_to_string(entry.path()) {
                    let path = expand_tilde(&content);
                    if path.is_file() {
                        return Some((path, "Serpantinum (Hyprland)".to_string()));
                    }
                }
            }
        }
    }

    let fallback_img = wall_dir.join("current_wallpaper.png");
    if fallback_img.is_file() {
        return Some((fallback_img, "Serpantinum Cache".to_string()));
    }

    None
}

fn detect_swww_wallpaper() -> Option<(PathBuf, String)> {
    let out = Command::new("swww").arg("query").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    for line in stdout.lines() {
        if let Some((_, rhs)) = line.split_once("image:") {
            let path = expand_tilde(rhs);
            if path.is_file() {
                return Some((path, "swww".to_string()));
            }
        }
    }
    None
}

fn detect_hyprpaper_wallpaper() -> Option<(PathBuf, String)> {
    let out = Command::new("hyprctl")
        .args(["hyprpaper", "listactive"])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    for line in stdout.lines() {
        if let Some((_, rhs)) = line.split_once('=') {
            let path = expand_tilde(rhs);
            if path.is_file() {
                return Some((path, "hyprpaper".to_string()));
            }
        }
    }
    None
}

fn detect_gsettings_wallpaper() -> Option<(PathBuf, String)> {
    for key in ["picture-uri-dark", "picture-uri"] {
        if let Ok(out) = Command::new("gsettings")
            .args(["get", "org.gnome.desktop.background", key])
            .output()
        {
            if out.status.success() {
                let raw = String::from_utf8_lossy(&out.stdout);
                let path = expand_tilde(&raw);
                if path.is_file() {
                    return Some((path, "GNOME gsettings".to_string()));
                }
            }
        }
    }
    None
}

fn detect_serpantinum_json_palette(home: &Path) -> Option<WallpaperPaletteResult> {
    let matugen_path = home.join(".local/state/serpantinum/matugen/palette.json");
    if let Ok(text) = fs::read_to_string(&matugen_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
            let mut candidates = Vec::new();
            for key in [
                "source_color",
                "primary",
                "secondary",
                "tertiary",
                "primary_container",
            ] {
                if let Some(hex) = json["colors"][key]["default"]["hex"].as_str() {
                    if hex.starts_with('#') && !candidates.contains(&hex.to_string()) {
                        candidates.push(hex.to_string());
                    }
                }
            }
            if let Some(first) = candidates.first().cloned() {
                return Some(WallpaperPaletteResult {
                    seed_color: first,
                    extracted_colors: candidates,
                    wallpaper_path: None,
                    source: "Serpantinum Palette".to_string(),
                    preview_data_url: None,
                });
            }
        }
    }

    let qs_path = home.join(".local/state/serpantinum/qs_colors.json");
    if let Ok(text) = fs::read_to_string(&qs_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&text) {
            let mut candidates = Vec::new();
            for key in ["blue", "mauve", "peach", "green", "teal", "sapphire"] {
                if let Some(hex) = json[key].as_str() {
                    if hex.starts_with('#') && !candidates.contains(&hex.to_string()) {
                        candidates.push(hex.to_string());
                    }
                }
            }
            if let Some(first) = candidates.first().cloned() {
                return Some(WallpaperPaletteResult {
                    seed_color: first,
                    extracted_colors: candidates,
                    wallpaper_path: None,
                    source: "Serpantinum Colors".to_string(),
                    preview_data_url: None,
                });
            }
        }
    }

    None
}

#[derive(Clone)]
struct HueBucket {
    weight: f64,
    sum_r: f64,
    sum_g: f64,
    sum_b: f64,
    hue: f64,
}

fn rgb_to_hue_chroma_lightness(r: u8, g: u8, b: u8) -> (f64, f64, f64) {
    let rf = r as f64 / 255.0;
    let gf = g as f64 / 255.0;
    let bf = b as f64 / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let chroma = max - min;
    let lightness = (max + min) * 0.5;
    let hue = if chroma < 1e-6 {
        0.0
    } else if (max - rf).abs() < 1e-6 {
        60.0 * (((gf - bf) / chroma).rem_euclid(6.0))
    } else if (max - gf).abs() < 1e-6 {
        60.0 * (((bf - rf) / chroma) + 2.0)
    } else {
        60.0 * (((rf - gf) / chroma) + 4.0)
    };
    (hue, chroma, lightness)
}

fn hue_distance(a: f64, b: f64) -> f64 {
    let d = (a - b).abs();
    d.min(360.0 - d)
}

fn wallpaper_cache_file() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    Some(PathBuf::from(home).join(".cache/levantica/wallpaper_cache.json"))
}

fn file_mtime_secs(path: &Path) -> Option<u64> {
    let meta = fs::metadata(path).ok()?;
    let modified = meta.modified().ok()?;
    modified
        .duration_since(UNIX_EPOCH)
        .ok()
        .map(|d| d.as_secs())
}

fn load_cached_palette(path: &Path, mtime_secs: u64) -> Option<WallpaperPaletteResult> {
    let cache_path = wallpaper_cache_file()?;
    let content = fs::read_to_string(cache_path).ok()?;
    let cached: CachedWallpaperPalette = serde_json::from_str(&content).ok()?;
    if cached.path == path.to_string_lossy() && cached.mtime_secs == mtime_secs {
        return Some(cached.result);
    }
    None
}

fn save_cached_palette(path: &Path, mtime_secs: u64, result: &WallpaperPaletteResult) {
    let Some(cache_path) = wallpaper_cache_file() else {
        return;
    };
    if let Some(parent) = cache_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let payload = CachedWallpaperPalette {
        path: path.to_string_lossy().to_string(),
        mtime_secs,
        result: result.clone(),
    };
    if let Ok(json) = serde_json::to_string(&payload) {
        let _ = fs::write(cache_path, json);
    }
}

fn extract_palette_from_image(path: &Path, source: String) -> Result<WallpaperPaletteResult, String> {
    if let Some(mtime) = file_mtime_secs(path) {
        if let Some(mut cached) = load_cached_palette(path, mtime) {
            cached.source = source;
            return Ok(cached);
        }
    }

    let img = image::ImageReader::open(path)
        .map_err(|e| format!("Failed to open wallpaper {}: {e}", path.display()))?
        .with_guessed_format()
        .map_err(|e| format!("Failed to detect image format: {e}"))?
        .decode()
        .map_err(|e| format!("Failed to decode wallpaper {}: {e}", path.display()))?;

    let thumb = img.thumbnail(280, 160).to_rgb8();
    let mut jpeg_buf = Vec::new();
    let preview_data_url = if image::DynamicImage::ImageRgb8(thumb)
        .write_to(&mut Cursor::new(&mut jpeg_buf), image::ImageFormat::Jpeg)
        .is_ok()
    {
        Some(format!("data:image/jpeg;base64,{}", BASE64.encode(&jpeg_buf)))
    } else {
        None
    };

    let sample = img.resize_exact(64, 64, FilterType::Triangle).to_rgb8();
    const BINS: usize = 36;
    let mut buckets = vec![
        HueBucket {
            weight: 0.0,
            sum_r: 0.0,
            sum_g: 0.0,
            sum_b: 0.0,
            hue: 0.0,
        };
        BINS
    ];

    let mut total_r = 0.0;
    let mut total_g = 0.0;
    let mut total_b = 0.0;
    let mut total_count = 0.0;

    for pixel in sample.pixels() {
        let [r, g, b] = pixel.0;
        total_r += r as f64;
        total_g += g as f64;
        total_b += b as f64;
        total_count += 1.0;

        let (hue, chroma, lightness) = rgb_to_hue_chroma_lightness(r, g, b);
        if chroma < 0.08 || lightness < 0.07 || lightness > 0.93 {
            continue;
        }
        let bin = ((hue / 10.0).floor() as usize) % BINS;
        let lum_weight = (1.0 - (lightness - 0.5).abs() * 1.15).max(0.15);
        let weight = chroma.powf(1.35) * lum_weight;

        buckets[bin].weight += weight;
        buckets[bin].sum_r += (r as f64) * weight;
        buckets[bin].sum_g += (g as f64) * weight;
        buckets[bin].sum_b += (b as f64) * weight;
        buckets[bin].hue = bin as f64 * 10.0 + 5.0;
    }

    let mut ranked: Vec<HueBucket> = buckets.into_iter().filter(|b| b.weight > 0.0).collect();
    ranked.sort_by(|a, b| {
        b.weight
            .partial_cmp(&a.weight)
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    let mut selected_hues: Vec<f64> = Vec::new();
    let mut extracted_colors: Vec<String> = Vec::new();

    for bucket in ranked {
        if selected_hues
            .iter()
            .any(|&h| hue_distance(h, bucket.hue) < 26.0)
        {
            continue;
        }
        let r = (bucket.sum_r / bucket.weight).round().clamp(0.0, 255.0) as u8;
        let g = (bucket.sum_g / bucket.weight).round().clamp(0.0, 255.0) as u8;
        let b = (bucket.sum_b / bucket.weight).round().clamp(0.0, 255.0) as u8;
        extracted_colors.push(format!("#{r:02X}{g:02X}{b:02X}"));
        selected_hues.push(bucket.hue);
        if extracted_colors.len() >= 6 {
            break;
        }
    }

    if extracted_colors.is_empty() && total_count > 0.0 {
        let r = (total_r / total_count).round().clamp(0.0, 255.0) as u8;
        let g = (total_g / total_count).round().clamp(0.0, 255.0) as u8;
        let b = (total_b / total_count).round().clamp(0.0, 255.0) as u8;
        extracted_colors.push(format!("#{r:02X}{g:02X}{b:02X}"));
    }

    if extracted_colors.is_empty() {
        extracted_colors.push("#8B5CF6".to_string());
    }

    let seed_color = extracted_colors[0].clone();

    let result = WallpaperPaletteResult {
        seed_color,
        extracted_colors,
        wallpaper_path: Some(path.to_string_lossy().to_string()),
        source,
        preview_data_url,
    };

    if let Some(mtime) = file_mtime_secs(path) {
        save_cached_palette(path, mtime, &result);
    }

    Ok(result)
}

fn detect_wallpaper_palette_sync(
    custom_path: Option<String>,
) -> Result<WallpaperPaletteResult, String> {
    if let Some(raw) = custom_path.filter(|s| !s.trim().is_empty()) {
        let path = expand_tilde(&raw);
        if !path.is_file() {
            return Err(format!("Wallpaper file not found: {}", path.display()));
        }
        return extract_palette_from_image(&path, "Custom image".to_string());
    }

    let home = std::env::var_os("HOME").map(PathBuf::from);

    let detected = home
        .as_deref()
        .and_then(detect_serpantinum_wallpaper)
        .or_else(detect_swww_wallpaper)
        .or_else(detect_hyprpaper_wallpaper)
        .or_else(detect_gsettings_wallpaper);

    if let Some((path, source)) = detected {
        if let Ok(result) = extract_palette_from_image(&path, source) {
            return Ok(result);
        }
    }

    if let Some(home_dir) = home.as_deref() {
        if let Some(palette) = detect_serpantinum_json_palette(home_dir) {
            return Ok(palette);
        }
    }

    Ok(WallpaperPaletteResult {
        seed_color: "#7C4DFF".to_string(),
        extracted_colors: vec![
            "#7C4DFF".to_string(),
            "#00BFA5".to_string(),
            "#FF6E40".to_string(),
            "#448AFF".to_string(),
        ],
        wallpaper_path: None,
        source: "Default Material You".to_string(),
        preview_data_url: None,
    })
}

#[tauri::command]
pub async fn detect_wallpaper_palette(
    custom_path: Option<String>,
) -> Result<WallpaperPaletteResult, String> {
    tauri::async_runtime::spawn_blocking(move || detect_wallpaper_palette_sync(custom_path))
        .await
        .map_err(|e| format!("Wallpaper detection task failed: {e}"))?
}

