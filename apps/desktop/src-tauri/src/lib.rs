use base64::{engine::general_purpose::STANDARD as BASE64_STANDARD, Engine as _};
use serde::Serialize;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::Command as ProcessCommand;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;

const BACKEND_PORT: u16 = 18765;
const BACKEND_HOST: &str = "127.0.0.1";
const LLAMA_PORT: u16 = 18766;
const LLAMA_HOST: &str = "127.0.0.1";

const JSON_CONTENT_TYPE: &str = "application/json";

struct BackendProcess(Mutex<Option<ManagedBackend>>);
struct LlamaServerProcess(Mutex<Option<ManagedLlamaServer>>);

struct ManagedBackend {
    child: CommandChild,
    url: String,
}

struct ManagedLlamaServer {
    child: CommandChild,
    model_path: String,
}

#[derive(Serialize)]
struct AppStoragePaths {
    app_support: String,
    models: String,
    profiles: String,
    working: String,
    database: String,
}

#[derive(Serialize)]
struct LocalModel {
    name: String,
    path: String,
    size_bytes: u64,
}

#[derive(Serialize)]
struct ModelDownloadResult {
    model: LocalModel,
    path: String,
}

#[derive(Serialize, Clone)]
struct ModelDownloadProgress {
    filename: String,
    downloaded_bytes: u64,
    total_bytes: Option<u64>,
    percent: Option<f64>,
    status: String,
}

#[derive(Serialize)]
struct LlamaServerStatus {
    running: bool,
    url: String,
    model_path: Option<String>,
}

fn app_support_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|error| format!("Could not resolve Application Support directory: {error}"))
}

fn models_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app_support_dir(app)?.join("Models"))
}

#[tauri::command]
fn prepare_app_storage(app: tauri::AppHandle) -> Result<AppStoragePaths, String> {
    let root = app_support_dir(&app)?;
    let models = root.join("Models");
    let profiles = root.join("Profiles");
    let working = root.join("Working");
    for path in [&root, &models, &profiles, &working] {
        fs::create_dir_all(path).map_err(|error| format!("Could not create {}: {error}", path.display()))?;
    }
    Ok(AppStoragePaths {
        app_support: root.display().to_string(),
        models: models.display().to_string(),
        profiles: profiles.display().to_string(),
        working: working.display().to_string(),
        database: root.join("app.db").display().to_string(),
    })
}

#[tauri::command]
fn list_local_models(app: tauri::AppHandle) -> Result<Vec<LocalModel>, String> {
    let models_dir = models_dir(&app)?;
    fs::create_dir_all(&models_dir).map_err(|error| format!("Could not create models directory: {error}"))?;
    let mut models = Vec::new();
    for entry in fs::read_dir(&models_dir).map_err(|error| format!("Could not read models directory: {error}"))? {
        let entry = entry.map_err(|error| format!("Could not read model entry: {error}"))?;
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) != Some("gguf") {
            continue;
        }
        let metadata = entry.metadata().map_err(|error| format!("Could not read model metadata: {error}"))?;
        models.push(LocalModel {
            name: path.file_name().and_then(|value| value.to_str()).unwrap_or("model.gguf").to_string(),
            path: path.display().to_string(),
            size_bytes: metadata.len(),
        });
    }
    Ok(models)
}

#[tauri::command]
fn open_models_folder(app: tauri::AppHandle) -> Result<String, String> {
    let models_dir = models_dir(&app)?;
    fs::create_dir_all(&models_dir).map_err(|error| format!("Could not create models directory: {error}"))?;
    ProcessCommand::new("open")
        .arg(&models_dir)
        .spawn()
        .map_err(|error| format!("Could not open models directory: {error}"))?;
    Ok(models_dir.display().to_string())
}

#[tauri::command]
async fn download_model(app: tauri::AppHandle, url: String, filename: String) -> Result<ModelDownloadResult, String> {
    tauri::async_runtime::spawn_blocking(move || download_model_blocking(app, url, filename))
        .await
        .map_err(|error| format!("Model download task failed: {error}"))?
}

fn emit_download_progress(app: &tauri::AppHandle, progress: ModelDownloadProgress) {
    let _ = app.emit("model-download-progress", progress);
}

fn download_model_blocking(app: tauri::AppHandle, url: String, filename: String) -> Result<ModelDownloadResult, String> {
    if !url.starts_with("https://huggingface.co/") {
        return Err("Only Hugging Face model downloads are allowed.".to_string());
    }
    if !filename.ends_with(".gguf") || filename.contains('/') || filename.contains('\\') {
        return Err("Model filename must be a GGUF file name.".to_string());
    }

    let models_dir = models_dir(&app)?;
    fs::create_dir_all(&models_dir).map_err(|error| format!("Could not create models directory: {error}"))?;
    let destination = models_dir.join(&filename);
    let partial = models_dir.join(format!("{filename}.part"));

    if destination.exists() {
        let metadata = fs::metadata(&destination).map_err(|error| format!("Could not read model metadata: {error}"))?;
        let model = LocalModel {
            name: filename.clone(),
            path: destination.display().to_string(),
            size_bytes: metadata.len(),
        };
        emit_download_progress(
            &app,
            ModelDownloadProgress {
                filename,
                downloaded_bytes: metadata.len(),
                total_bytes: Some(metadata.len()),
                percent: Some(100.0),
                status: "complete".to_string(),
            },
        );
        return Ok(ModelDownloadResult {
            path: model.path.clone(),
            model,
        });
    }

    let mut response = reqwest::blocking::Client::builder()
        .user_agent("PhiShield/0.1")
        .build()
        .map_err(|error| format!("Could not create download client: {error}"))?
        .get(&url)
        .send()
        .map_err(|error| format!("Could not download model: {error}"))?;

    if !response.status().is_success() {
        return Err(format!("Model download failed with status {}", response.status()));
    }

    let total_bytes = response.content_length();
    emit_download_progress(
        &app,
        ModelDownloadProgress {
            filename: filename.clone(),
            downloaded_bytes: 0,
            total_bytes,
            percent: Some(0.0),
            status: "downloading".to_string(),
        },
    );

    let mut file = fs::File::create(&partial).map_err(|error| format!("Could not create model file: {error}"))?;
    let mut downloaded_bytes = 0_u64;
    let mut buffer = vec![0_u8; 1024 * 1024];
    let mut last_emit = Instant::now();

    loop {
        let read_count = response
            .read(&mut buffer)
            .map_err(|error| format!("Could not read model download: {error}"))?;
        if read_count == 0 {
            break;
        }
        file.write_all(&buffer[..read_count])
            .map_err(|error| format!("Could not save model download: {error}"))?;
        downloaded_bytes += read_count as u64;
        if last_emit.elapsed() >= Duration::from_millis(350) {
            emit_download_progress(
                &app,
                ModelDownloadProgress {
                    filename: filename.clone(),
                    downloaded_bytes,
                    total_bytes,
                    percent: total_bytes.map(|total| (downloaded_bytes as f64 / total as f64) * 100.0),
                    status: "downloading".to_string(),
                },
            );
            last_emit = Instant::now();
        }
    }

    file.flush().map_err(|error| format!("Could not flush model download: {error}"))?;
    fs::rename(&partial, &destination).map_err(|error| format!("Could not finalize model download: {error}"))?;
    let metadata = fs::metadata(&destination).map_err(|error| format!("Could not read model metadata: {error}"))?;
    let model = LocalModel {
        name: filename.clone(),
        path: destination.display().to_string(),
        size_bytes: metadata.len(),
    };
    emit_download_progress(
        &app,
        ModelDownloadProgress {
            filename: filename.clone(),
            downloaded_bytes: metadata.len(),
            total_bytes: Some(metadata.len()),
            percent: Some(100.0),
            status: "complete".to_string(),
        },
    );
    Ok(ModelDownloadResult {
        path: model.path.clone(),
        model,
    })
}

#[tauri::command]
fn get_backend_url() -> String {
    format!("http://{BACKEND_HOST}:{BACKEND_PORT}")
}

fn available_local_port() -> Result<u16, String> {
    let listener = TcpListener::bind((BACKEND_HOST, 0)).map_err(|error| format!("Could not reserve a local backend port: {error}"))?;
    listener
        .local_addr()
        .map(|address| address.port())
        .map_err(|error| format!("Could not read reserved backend port: {error}"))
}

fn get_llama_cpp_url() -> String {
    format!("http://{LLAMA_HOST}:{LLAMA_PORT}")
}

fn http_service_is_healthy(url: &str, path: &str) -> bool {
    let client = match reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(500))
        .build()
    {
        Ok(client) => client,
        Err(_) => return false,
    };
    client
        .get(format!("{url}{path}"))
        .send()
        .map(|response| response.status().is_success())
        .unwrap_or(false)
}

fn backend_is_healthy(url: &str) -> bool {
    http_service_is_healthy(url, "/health")
}

fn wait_for_backend(url: &str, timeout: Duration) -> bool {
    let start = Instant::now();
    while start.elapsed() < timeout {
        if backend_is_healthy(url) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    false
}

fn wait_for_llama_server(url: &str, timeout: Duration) -> bool {
    let start = Instant::now();
    while start.elapsed() < timeout {
        if http_service_is_healthy(url, "/health") || http_service_is_healthy(url, "/") {
            return true;
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    false
}

fn ensure_backend_running(app: tauri::AppHandle, state: tauri::State<BackendProcess>) -> Result<String, String> {
    start_backend_sidecar(app, state)
}

fn backend_error(response: reqwest::blocking::Response) -> String {
    let status = response.status();
    match response.text() {
        Ok(body) if !body.trim().is_empty() => {
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(&body) {
                if let Some(detail) = value.get("detail").and_then(|item| item.as_str()) {
                    return detail.to_string();
                }
            }
            format!("Backend request failed with status {status}: {body}")
        }
        _ => format!("Backend request failed with status {status}"),
    }
}

#[tauri::command]
fn backend_request(
    app: tauri::AppHandle,
    state: tauri::State<BackendProcess>,
    method: String,
    path: String,
    body_json: Option<String>,
) -> Result<String, String> {
    let base_url = ensure_backend_running(app, state)?;
    let normalized_path = if path.starts_with('/') {
        path
    } else {
        format!("/{path}")
    };
    let url = format!("{base_url}{normalized_path}");
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|error| format!("Could not create backend client: {error}"))?;
    let method = method.to_uppercase();
    let mut request = match method.as_str() {
        "GET" => client.get(&url),
        "POST" => client.post(&url),
        _ => return Err(format!("Unsupported backend request method: {method}")),
    };
    if let Some(body) = body_json {
        request = request.header(reqwest::header::CONTENT_TYPE, JSON_CONTENT_TYPE).body(body);
    }
    let response = request
        .send()
        .map_err(|error| format!("Local backend request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(backend_error(response));
    }
    response
        .text()
        .map_err(|error| format!("Could not read backend response: {error}"))
}

#[tauri::command]
fn backend_upload_document(
    app: tauri::AppHandle,
    state: tauri::State<BackendProcess>,
    filename: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let base_url = ensure_backend_running(app, state)?;
    let safe_filename = PathBuf::from(filename)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("document.pdf")
        .to_string();
    let part = reqwest::blocking::multipart::Part::bytes(bytes).file_name(safe_filename);
    let form = reqwest::blocking::multipart::Form::new().part("file", part);
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .map_err(|error| format!("Could not create backend client: {error}"))?;
    let response = client
        .post(format!("{base_url}/documents/upload"))
        .multipart(form)
        .send()
        .map_err(|error| format!("Local upload request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(backend_error(response));
    }
    response
        .text()
        .map_err(|error| format!("Could not read upload response: {error}"))
}

#[tauri::command]
fn backend_binary_data_url(
    app: tauri::AppHandle,
    state: tauri::State<BackendProcess>,
    path: String,
    mime_type: Option<String>,
) -> Result<String, String> {
    let base_url = ensure_backend_running(app, state)?;
    let normalized_path = if path.starts_with('/') {
        path
    } else {
        format!("/{path}")
    };
    let url = format!("{base_url}{normalized_path}");
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|error| format!("Could not create backend client: {error}"))?;
    let response = client
        .get(url)
        .send()
        .map_err(|error| format!("Local backend image request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(backend_error(response));
    }
    let content_type = mime_type.unwrap_or_else(|| {
        response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .unwrap_or("application/octet-stream")
            .to_string()
    });
    let bytes = response
        .bytes()
        .map_err(|error| format!("Could not read backend image response: {error}"))?;
    Ok(format!("data:{content_type};base64,{}", BASE64_STANDARD.encode(bytes)))
}

fn resolve_model_path(app: &tauri::AppHandle, model_name: &str) -> Result<PathBuf, String> {
    if model_name.trim().is_empty() {
        return Err("Select a GGUF model before starting llama.cpp.".to_string());
    }
    if model_name.contains('/') || model_name.contains('\\') {
        return Err("Model selection must be a file name from the Phi Shield Models folder.".to_string());
    }
    if !model_name.ends_with(".gguf") {
        return Err("Selected model must be a .gguf file.".to_string());
    }

    let path = models_dir(app)?.join(model_name);
    if !path.exists() {
        return Err(format!("Model file was not found: {}", path.display()));
    }
    Ok(path)
}

#[tauri::command]
fn start_backend_sidecar(app: tauri::AppHandle, state: tauri::State<BackendProcess>) -> Result<String, String> {
    let mut process = state.0.lock().map_err(|_| "Backend process state is unavailable".to_string())?;
    if let Some(existing) = process.as_ref() {
        if backend_is_healthy(&existing.url) {
            return Ok(existing.url.clone());
        }
    }
    if process.is_some() {
        if let Some(existing) = process.take() {
            let _ = existing.child.kill();
        }
    }

    let port = available_local_port()?;
    let url = format!("http://{BACKEND_HOST}:{port}");
    let root = app_support_dir(&app)?;
    let models = root.join("Models");
    let profiles = root.join("Profiles");
    let working = root.join("Working");
    let exports = root.join("Exports");
    for path in [&root, &models, &profiles, &working, &exports] {
        fs::create_dir_all(path).map_err(|error| format!("Could not create {}: {error}", path.display()))?;
    }

    let command = app
        .shell()
        .sidecar("clinical-redaction-backend")
        .map_err(|error| format!("Could not create backend sidecar command: {error}"))?
        .env("CRS_BACKEND_HOST", BACKEND_HOST)
        .env("CRS_BACKEND_PORT", port.to_string())
        .env("CRS_BACKEND_LOG_LEVEL", "warning")
        .env("DATABASE_URL", format!("sqlite:///{}", root.join("app.db").display()))
        .env("UPLOAD_DIR", working.display().to_string())
        .env("EXPORT_DIR", exports.display().to_string())
        .env("PROFILE_DIR", profiles.display().to_string())
        .env("MODEL_DIR", models.display().to_string())
        .env("LLM_PROVIDER", "llama.cpp")
        .env("LLAMA_CPP_BASE_URL", get_llama_cpp_url());

    let (mut rx, child) = command
        .spawn()
        .map_err(|error| format!("Could not start backend sidecar: {error}"))?;

    tauri::async_runtime::spawn(async move {
        while rx.recv().await.is_some() {}
    });

    *process = Some(ManagedBackend {
        child,
        url: url.clone(),
    });
    if !wait_for_backend(&url, Duration::from_secs(12)) {
        if let Some(existing) = process.take() {
            let _ = existing.child.kill();
        }
        return Err("The local Phi Shield backend did not finish starting. Restart the app and try again.".to_string());
    }
    Ok(url)
}

#[tauri::command]
fn get_llama_server_status(state: tauri::State<LlamaServerProcess>) -> Result<LlamaServerStatus, String> {
    let process = state.0.lock().map_err(|_| "llama.cpp process state is unavailable".to_string())?;
    Ok(LlamaServerStatus {
        running: process.is_some(),
        url: get_llama_cpp_url(),
        model_path: process.as_ref().map(|managed| managed.model_path.clone()),
    })
}

#[tauri::command]
fn start_llama_server(
    app: tauri::AppHandle,
    state: tauri::State<LlamaServerProcess>,
    model_name: String,
) -> Result<LlamaServerStatus, String> {
    let model_path = resolve_model_path(&app, &model_name)?;
    let model_path_string = model_path.display().to_string();
    let url = get_llama_cpp_url();

    let mut process = state.0.lock().map_err(|_| "llama.cpp process state is unavailable".to_string())?;
    if let Some(existing) = process.as_ref() {
        if existing.model_path == model_path_string {
            return Ok(LlamaServerStatus {
                running: true,
                url,
                model_path: Some(model_path_string),
            });
        }
    }

    if let Some(existing) = process.take() {
        let _ = existing.child.kill();
    }

    let command = app
        .shell()
        .sidecar("llama-server")
        .map_err(|error| {
            format!(
                "Could not create llama.cpp sidecar command: {error}. Build it first with: npm run build:llama-sidecar"
            )
        })?
        .args([
            "--host",
            LLAMA_HOST,
            "--port",
            &LLAMA_PORT.to_string(),
            "--model",
            &model_path_string,
            "--ctx-size",
            "8192",
            "--n-gpu-layers",
            "999",
        ]);

    let (mut rx, child) = command
        .spawn()
        .map_err(|error| format!("Could not start llama.cpp sidecar: {error}"))?;

    tauri::async_runtime::spawn(async move {
        while rx.recv().await.is_some() {}
    });

    *process = Some(ManagedLlamaServer {
        child,
        model_path: model_path_string.clone(),
    });

    if !wait_for_llama_server(&url, Duration::from_secs(120)) {
        if let Some(existing) = process.take() {
            let _ = existing.child.kill();
        }
        return Err("The local AI model did not finish loading. Try the Fast model first, or restart Phi Shield and try again.".to_string());
    }

    Ok(LlamaServerStatus {
        running: true,
        url,
        model_path: Some(model_path_string),
    })
}

#[tauri::command]
fn stop_llama_server(state: tauri::State<LlamaServerProcess>) -> Result<LlamaServerStatus, String> {
    let mut process = state.0.lock().map_err(|_| "llama.cpp process state is unavailable".to_string())?;
    if let Some(existing) = process.take() {
        let _ = existing.child.kill();
    }
    Ok(LlamaServerStatus {
        running: false,
        url: get_llama_cpp_url(),
        model_path: None,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(BackendProcess(Mutex::new(None)))
        .manage(LlamaServerProcess(Mutex::new(None)))
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            prepare_app_storage,
            list_local_models,
            open_models_folder,
            download_model,
            get_backend_url,
            start_backend_sidecar,
            backend_request,
            backend_upload_document,
            backend_binary_data_url,
            get_llama_server_status,
            start_llama_server,
            stop_llama_server
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
