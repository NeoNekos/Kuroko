use std::{
    env,
    ffi::OsString,
    fs,
    net::SocketAddr,
    path::{Path, PathBuf},
};

use serde::Deserialize;

const DEFAULT_CONFIG: &str = "listen = \"127.0.0.1:8080\"\ndata_dir = \"./data\"\n";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    pub source_path: PathBuf,
    pub listen: SocketAddr,
    pub data_dir: PathBuf,
    pub tls: Option<TlsConfig>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TlsConfig {
    pub certificate: PathBuf,
    pub private_key: PathBuf,
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("--config may only be supplied once")]
    DuplicateConfigArgument,
    #[error("--config requires a path")]
    MissingConfigArgumentValue,
    #[error("unknown argument: {0}")]
    UnknownArgument(String),
    #[error("KUROKO_CONFIG must not be empty")]
    EmptyEnvironmentPath,
    #[error("failed to determine the current directory: {0}")]
    CurrentDirectory(#[source] std::io::Error),
    #[error("failed to read configuration {path}: {source}")]
    Read {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("failed to create default configuration {path}: {source}")]
    Create {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("failed to parse configuration {path}: {source}")]
    InvalidToml {
        path: PathBuf,
        #[source]
        source: toml::de::Error,
    },
    #[error("invalid listen address {value:?}: {source}")]
    InvalidListenAddress {
        value: String,
        #[source]
        source: std::net::AddrParseError,
    },
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct FileConfig {
    listen: String,
    data_dir: PathBuf,
    tls: Option<FileTlsConfig>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct FileTlsConfig {
    certificate: PathBuf,
    private_key: PathBuf,
}

impl Config {
    pub fn load() -> Result<Self, ConfigError> {
        let cwd = env::current_dir().map_err(ConfigError::CurrentDirectory)?;
        Self::resolve(env::args_os(), env::var_os("KUROKO_CONFIG"), &cwd)
    }

    pub fn resolve(
        args: impl IntoIterator<Item = OsString>,
        env_path: Option<OsString>,
        cwd: &Path,
    ) -> Result<Self, ConfigError> {
        let mut args = args.into_iter();
        let _program = args.next();
        let mut cli_path = None;

        while let Some(argument) = args.next() {
            if argument == "--config" {
                if cli_path.is_some() {
                    return Err(ConfigError::DuplicateConfigArgument);
                }
                let value = args.next().ok_or(ConfigError::MissingConfigArgumentValue)?;
                if value.is_empty() {
                    return Err(ConfigError::MissingConfigArgumentValue);
                }
                cli_path = Some(PathBuf::from(value));
            } else {
                return Err(ConfigError::UnknownArgument(
                    argument.to_string_lossy().into_owned(),
                ));
            }
        }

        let create_if_missing = cli_path.is_none() && env_path.is_none();
        let selected = match cli_path {
            Some(path) => path,
            None => match env_path {
                Some(path) if path.is_empty() => {
                    return Err(ConfigError::EmptyEnvironmentPath);
                }
                Some(path) => PathBuf::from(path),
                None => PathBuf::from("kuroko.toml"),
            },
        };
        let source_path = absolute_from(cwd, selected);
        let contents = match fs::read_to_string(&source_path) {
            Ok(contents) => contents,
            Err(source) if create_if_missing && source.kind() == std::io::ErrorKind::NotFound => {
                fs::write(&source_path, DEFAULT_CONFIG).map_err(|source| ConfigError::Create {
                    path: source_path.clone(),
                    source,
                })?;
                DEFAULT_CONFIG.to_owned()
            }
            Err(source) => {
                return Err(ConfigError::Read {
                    path: source_path.clone(),
                    source,
                });
            }
        };
        let file: FileConfig =
            toml::from_str(&contents).map_err(|source| ConfigError::InvalidToml {
                path: source_path.clone(),
                source,
            })?;
        let listen = file
            .listen
            .parse()
            .map_err(|source| ConfigError::InvalidListenAddress {
                value: file.listen.clone(),
                source,
            })?;
        let base = source_path.parent().unwrap_or(cwd);
        let data_dir = absolute_from(base, file.data_dir);
        let tls = file.tls.map(|tls| TlsConfig {
            certificate: absolute_from(base, tls.certificate),
            private_key: absolute_from(base, tls.private_key),
        });

        Ok(Self {
            source_path,
            listen,
            data_dir,
            tls,
        })
    }
}

fn absolute_from(base: &Path, path: PathBuf) -> PathBuf {
    if path.is_absolute() {
        path
    } else {
        base.join(path)
    }
}
