use std::{
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::PathBuf,
};

use serde::Deserialize;
use tauri::ipc::{InvokeBody, Request};

#[derive(Deserialize)]
struct CollageDestination {
    folder: PathBuf,
    filename: String,
    format: String,
}

#[tauri::command]
pub async fn save_collage(request: Request<'_>) -> Result<PathBuf, String> {
    let InvokeBody::Raw(payload) = request.body() else {
        return Err("Expected a binary collage payload.".into());
    };
    let payload = payload.clone();
    tauri::async_runtime::spawn_blocking(move || write_collage(&payload))
        .await
        .map_err(|error| error.to_string())?
}

fn write_collage(payload: &[u8]) -> Result<PathBuf, String> {
    let separator = payload
        .iter()
        .position(|byte| *byte == b'\n')
        .ok_or("Missing collage destination.")?;
    let header = &payload[..separator];
    let bytes = &payload[separator + 1..];
    let destination: CollageDestination = serde_json::from_slice(header)
        .map_err(|error| format!("Invalid collage destination: {error}"))?;
    let extension = match destination.format.as_str() {
        "jpeg" if bytes.starts_with(&[0xff, 0xd8, 0xff]) => "jpg",
        "png" if bytes.starts_with(b"\x89PNG\r\n\x1a\n") => "png",
        _ => return Err("The encoded image does not match the collage format.".into()),
    };
    let stem = destination.filename.trim();
    if stem.is_empty()
        || stem.ends_with('.')
        || stem
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
    {
        return Err("Enter a valid collage filename without an extension.".into());
    }

    for index in 1..=10_000 {
        let name = if index == 1 {
            format!("{stem}.{extension}")
        } else {
            format!("{stem}-{index}.{extension}")
        };
        let path = destination.folder.join(name);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                if let Err(error) = file.write_all(bytes).and_then(|_| file.sync_all()) {
                    drop(file);
                    let _ = fs::remove_file(&path);
                    return Err(format!("Could not write the collage: {error}"));
                }
                return Ok(path);
            }
            Err(error) if error.kind() == ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(format!("Could not create the collage: {error}")),
        }
    }

    Err("Could not find an available collage filename.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chooses_an_unused_filename_and_checks_format() {
        let folder = std::env::temp_dir().join(format!(
            "markc-collage-export-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&folder).unwrap();

        let header = serde_json::json!({
            "folder": &folder,
            "filename": "Collage",
            "format": "png"
        });
        let mut payload = header.to_string().into_bytes();
        payload.push(b'\n');
        let bytes = b"\x89PNG\r\n\x1a\n";
        payload.extend(bytes);
        let first = folder.join("Collage.png");
        let second = folder.join("Collage-2.png");
        fs::write(&first, b"existing output").unwrap();

        assert_eq!(write_collage(&payload).unwrap(), second);
        assert_eq!(fs::read(&first).unwrap(), b"existing output");
        assert_eq!(fs::read(&second).unwrap(), bytes);
        payload.truncate(payload.len() - bytes.len());
        payload.extend([0xff, 0xd8, 0xff]);
        assert!(write_collage(&payload).is_err());
        assert_eq!(fs::read_dir(&folder).unwrap().count(), 2);

        fs::remove_dir_all(&folder).unwrap();
    }
}
