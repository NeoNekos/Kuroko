#![allow(dead_code)]

use std::{
    fs,
    io::{BufRead, BufReader},
    net::TcpListener,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};

use tempfile::TempDir;

pub struct TestProcess {
    child: Child,
    _temp: Option<TempDir>,
    pub data_dir: PathBuf,
    pub base_url: String,
    output: Arc<Mutex<Vec<String>>>,
}

impl TestProcess {
    pub async fn start_http() -> Self {
        let temp = TempDir::new().unwrap();
        let root = temp.path().to_path_buf();
        let port = unused_port();
        let config = format!("listen = \"127.0.0.1:{port}\"\ndata_dir = \"data\"\n");
        Self::start(
            Some(temp),
            root,
            config,
            format!("http://127.0.0.1:{port}"),
            None,
        )
        .await
    }

    pub async fn start_http_in(root: &Path) -> Self {
        let port = unused_port();
        let config = format!("listen = \"127.0.0.1:{port}\"\ndata_dir = \"data\"\n");
        Self::start(
            None,
            root.to_path_buf(),
            config,
            format!("http://127.0.0.1:{port}"),
            None,
        )
        .await
    }

    pub async fn start_https(cert_pem: &str, key_pem: &str) -> Self {
        let temp = TempDir::new().unwrap();
        let root = temp.path().to_path_buf();
        let port = unused_port();
        fs::write(temp.path().join("cert.pem"), cert_pem).unwrap();
        fs::write(temp.path().join("key.pem"), key_pem).unwrap();
        let config = format!(
            "listen = \"127.0.0.1:{port}\"\ndata_dir = \"data\"\n\n[tls]\ncertificate = \"cert.pem\"\nprivate_key = \"key.pem\"\n"
        );
        let certificate = reqwest::Certificate::from_pem(cert_pem.as_bytes()).unwrap();
        let client = reqwest::Client::builder()
            .add_root_certificate(certificate)
            .build()
            .unwrap();
        Self::start(
            Some(temp),
            root,
            config,
            format!("https://localhost:{port}"),
            Some(client),
        )
        .await
    }

    async fn start(
        temp: Option<TempDir>,
        root: PathBuf,
        config: String,
        base_url: String,
        client: Option<reqwest::Client>,
    ) -> Self {
        let config_path = root.join("kuroko.toml");
        let data_dir = root.join("data");
        fs::create_dir_all(&root).unwrap();
        fs::write(&config_path, config).unwrap();
        let mut child = command(&config_path).spawn().unwrap();
        let output = Arc::new(Mutex::new(Vec::new()));
        capture(child.stdout.take().unwrap(), Arc::clone(&output));
        capture(child.stderr.take().unwrap(), Arc::clone(&output));
        let client = client.unwrap_or_default();
        let health_url = format!("{base_url}/health");
        let deadline = tokio::time::Instant::now() + Duration::from_secs(10);

        loop {
            if let Some(status) = child.try_wait().unwrap() {
                tokio::time::sleep(Duration::from_millis(20)).await;
                let output = output.lock().unwrap().join("\n");
                panic!("kuroko exited before readiness with {status}: {output}");
            }
            if let Ok(response) = client.get(&health_url).send().await
                && response.status().is_success()
            {
                break;
            }
            assert!(
                tokio::time::Instant::now() < deadline,
                "kuroko did not become ready at {health_url}"
            );
            tokio::time::sleep(Duration::from_millis(40)).await;
        }

        Self {
            child,
            _temp: temp,
            data_dir,
            base_url,
            output,
        }
    }

    pub async fn bootstrap_token(&self) -> String {
        let deadline = tokio::time::Instant::now() + Duration::from_secs(3);
        loop {
            if let Some(token) = self
                .output
                .lock()
                .unwrap()
                .iter()
                .find_map(|line| line.split("bootstrap_token=").nth(1).map(str::trim))
            {
                return token.to_owned();
            }
            assert!(
                tokio::time::Instant::now() < deadline,
                "bootstrap token was not emitted; output: {}",
                self.output.lock().unwrap().join("\n")
            );
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    }
}

impl Drop for TestProcess {
    fn drop(&mut self) {
        if self.child.try_wait().ok().flatten().is_none() {
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
    }
}

pub fn command(config_path: &Path) -> Command {
    let mut command = Command::new(env!("CARGO_BIN_EXE_kuroko"));
    command
        .arg("--config")
        .arg(config_path)
        .env("RUST_LOG", "info")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    command
}

pub fn unused_port() -> u16 {
    TcpListener::bind(("127.0.0.1", 0))
        .unwrap()
        .local_addr()
        .unwrap()
        .port()
}

fn capture(pipe: impl std::io::Read + Send + 'static, output: Arc<Mutex<Vec<String>>>) {
    thread::spawn(move || {
        for line in BufReader::new(pipe).lines().map_while(Result::ok) {
            output.lock().unwrap().push(line);
        }
    });
}
