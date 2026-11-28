// Gituby: el backend es mínimo a propósito.
// - opener: abre los enlaces guardados en el navegador del sistema.
// - http:   lee título, descripción e imagen de un enlace sin las
//           restricciones CORS del navegador (solo al añadir un repositorio).
// - save_backup: escribe la copia de seguridad (JSON) en la carpeta de Descargas,
//           porque las descargas por enlace/blob del webview no funcionan en Tauri.
// Los datos viven en el equipo; no hay cuentas ni servidores propios.

use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::path::PathBuf;

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

/// Carpeta de Descargas del usuario (respeta XDG en Linux); si no existe, su carpeta personal.
fn downloads_dir() -> Option<PathBuf> {
    let home = home_dir()?;

    #[cfg(target_os = "linux")]
    {
        let config = std::env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|| home.join(".config"));
        if let Ok(text) = std::fs::read_to_string(config.join("user-dirs.dirs")) {
            for line in text.lines() {
                if let Some(rest) = line.trim().strip_prefix("XDG_DOWNLOAD_DIR=") {
                    let value = rest.trim().trim_matches('"').replace("$HOME", &home.to_string_lossy());
                    let dir = PathBuf::from(value);
                    if dir.is_dir() {
                        return Some(dir);
                    }
                }
            }
        }
    }

    let downloads = home.join("Downloads");
    if downloads.is_dir() {
        Some(downloads)
    } else {
        Some(home)
    }
}

/// Deja solo un nombre de archivo simple (sin rutas) y con extensión .json
fn safe_stem(filename: &str) -> String {
    let base = filename.rsplit(['/', '\\']).next().unwrap_or("");
    let base = base.strip_suffix(".json").unwrap_or(base);
    let clean: String = base
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.' { c } else { '-' })
        .take(80)
        .collect();
    let clean = clean.trim_matches(|c| c == '.' || c == '-').to_string();
    if clean.is_empty() {
        "gituby-backup".to_string()
    } else {
        clean
    }
}

/// Guarda `contents` en Descargas sin pisar archivos existentes (añade -1, -2…) y devuelve la ruta final.
#[tauri::command]
fn save_backup(filename: String, contents: String) -> Result<String, String> {
    let dir = downloads_dir().ok_or_else(|| "No se encontró la carpeta de Descargas".to_string())?;
    let stem = safe_stem(&filename);

    for n in 0..1000u32 {
        let name = if n == 0 {
            format!("{stem}.json")
        } else {
            format!("{stem}-{n}.json")
        };
        let path = dir.join(name);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                file.write_all(contents.as_bytes())
                    .and_then(|_| file.flush())
                    .map_err(|e| format!("No se pudo escribir el archivo: {e}"))?;
                return Ok(path.to_string_lossy().into_owned());
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(format!("No se pudo crear el archivo: {e}")),
        }
    }
    Err("Demasiadas copias con el mismo nombre en Descargas".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![save_backup])
        .run(tauri::generate_context!())
        .expect("error al iniciar Gituby");
}
