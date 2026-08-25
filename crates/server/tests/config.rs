use std::{ffi::OsString, fs, path::Path};

use kuroko::config::{Config, ConfigError};
use tempfile::TempDir;

fn write_config(path: &Path, body: &str) {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    fs::write(path, body).unwrap();
}

fn basic_config(data_dir: &str) -> String {
    format!("listen = \"127.0.0.1:0\"\ndata_dir = \"{data_dir}\"\n")
}

#[test]
fn cli_config_wins_and_resolves_relative_paths_from_the_config_directory() {
    let temp = TempDir::new().unwrap();
    let selected = temp.path().join("config").join("selected.toml");
    let ignored = temp.path().join("ignored.toml");
    write_config(
        &selected,
        &format!(
            "{}\n[tls]\ncertificate = \"certs/server.pem\"\nprivate_key = \"certs/server.key\"\n",
            basic_config("runtime")
        ),
    );
    write_config(&ignored, &basic_config("ignored"));

    let config = Config::resolve(
        [
            OsString::from("kuroko"),
            OsString::from("--config"),
            selected.clone().into_os_string(),
        ],
        Some(ignored.into_os_string()),
        temp.path(),
    )
    .unwrap();

    let base = selected.parent().unwrap();
    assert_eq!(config.source_path, selected);
    assert_eq!(config.data_dir, base.join("runtime"));
    let tls = config.tls.unwrap();
    assert_eq!(tls.certificate, base.join("certs/server.pem"));
    assert_eq!(tls.private_key, base.join("certs/server.key"));
}

#[test]
fn environment_config_wins_over_the_default_file() {
    let temp = TempDir::new().unwrap();
    let selected = temp.path().join("selected.toml");
    write_config(&selected, &basic_config("selected-data"));
    write_config(
        &temp.path().join("kuroko.toml"),
        &basic_config("default-data"),
    );

    let config = Config::resolve(
        [OsString::from("kuroko")],
        Some(selected.clone().into_os_string()),
        temp.path(),
    )
    .unwrap();

    assert_eq!(config.source_path, selected);
    assert_eq!(config.data_dir, temp.path().join("selected-data"));
}

#[test]
fn default_config_is_loaded_from_the_current_directory() {
    let temp = TempDir::new().unwrap();
    let selected = temp.path().join("kuroko.toml");
    write_config(&selected, &basic_config("data"));

    let config = Config::resolve([OsString::from("kuroko")], None, temp.path()).unwrap();

    assert_eq!(config.source_path, selected);
    assert_eq!(config.data_dir, temp.path().join("data"));
}

#[test]
fn missing_default_config_is_created_with_safe_defaults() {
    let temp = TempDir::new().unwrap();
    let selected = temp.path().join("kuroko.toml");

    let config = Config::resolve([OsString::from("kuroko")], None, temp.path()).unwrap();

    assert_eq!(config.source_path, selected);
    assert_eq!(config.listen, "127.0.0.1:8080".parse().unwrap());
    assert_eq!(config.data_dir, temp.path().join("data"));
    assert_eq!(
        fs::read_to_string(selected).unwrap(),
        "listen = \"127.0.0.1:8080\"\ndata_dir = \"./data\"\n"
    );
}

#[test]
fn missing_cli_config_is_not_created() {
    let temp = TempDir::new().unwrap();
    let selected = temp.path().join("missing.toml");

    let result = Config::resolve(
        [
            OsString::from("kuroko"),
            OsString::from("--config"),
            selected.clone().into_os_string(),
        ],
        None,
        temp.path(),
    );

    assert!(matches!(
        result,
        Err(ConfigError::Read { path, source })
            if path == selected && source.kind() == std::io::ErrorKind::NotFound
    ));
    assert!(!selected.exists());
}

#[test]
fn missing_environment_config_is_not_created() {
    let temp = TempDir::new().unwrap();
    let selected = temp.path().join("missing.toml");

    let result = Config::resolve(
        [OsString::from("kuroko")],
        Some(selected.clone().into_os_string()),
        temp.path(),
    );

    assert!(matches!(
        result,
        Err(ConfigError::Read { path, source })
            if path == selected && source.kind() == std::io::ErrorKind::NotFound
    ));
    assert!(!selected.exists());
}

#[test]
fn invalid_argument_shapes_are_rejected() {
    let temp = TempDir::new().unwrap();

    let duplicate = Config::resolve(
        [
            OsString::from("kuroko"),
            OsString::from("--config"),
            OsString::from("a.toml"),
            OsString::from("--config"),
            OsString::from("b.toml"),
        ],
        None,
        temp.path(),
    );
    assert!(matches!(
        duplicate,
        Err(ConfigError::DuplicateConfigArgument)
    ));

    let missing = Config::resolve(
        [OsString::from("kuroko"), OsString::from("--config")],
        None,
        temp.path(),
    );
    assert!(matches!(
        missing,
        Err(ConfigError::MissingConfigArgumentValue)
    ));

    let unknown = Config::resolve(
        [OsString::from("kuroko"), OsString::from("--listen")],
        None,
        temp.path(),
    );
    assert!(matches!(unknown, Err(ConfigError::UnknownArgument(_))));
}

#[test]
fn an_empty_environment_path_is_an_error() {
    let temp = TempDir::new().unwrap();
    let result = Config::resolve(
        [OsString::from("kuroko")],
        Some(OsString::new()),
        temp.path(),
    );

    assert!(matches!(result, Err(ConfigError::EmptyEnvironmentPath)));
}

#[test]
fn incomplete_tls_configuration_is_rejected() {
    let temp = TempDir::new().unwrap();
    write_config(
        &temp.path().join("kuroko.toml"),
        "listen = \"127.0.0.1:0\"\ndata_dir = \"data\"\n[tls]\ncertificate = \"cert.pem\"\n",
    );

    let result = Config::resolve([OsString::from("kuroko")], None, temp.path());

    assert!(matches!(result, Err(ConfigError::InvalidToml { .. })));
}
