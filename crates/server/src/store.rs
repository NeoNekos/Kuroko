pub(crate) mod access_keys;
mod control;
mod events;
pub(crate) mod groups;
pub(crate) mod models;
pub(crate) mod sessions;
pub(crate) mod users;

use std::{path::Path, time::Duration};

use sqlx::{
    SqlitePool,
    migrate::Migrator,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions},
};

#[derive(Debug, Clone)]
pub struct Stores {
    pub control: SqlitePool,
    pub events: SqlitePool,
}

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("failed to create data directory {path}: {source}")]
    CreateDataDirectory {
        path: std::path::PathBuf,
        #[source]
        source: std::io::Error,
    },
    #[error("failed to connect to {database}: {source}")]
    Connect {
        database: &'static str,
        #[source]
        source: sqlx::Error,
    },
    #[error("failed to migrate {database}: {source}")]
    Migrate {
        database: &'static str,
        #[source]
        source: sqlx::migrate::MigrateError,
    },
}

impl Stores {
    pub async fn open(data_dir: &Path) -> Result<Self, StoreError> {
        std::fs::create_dir_all(data_dir).map_err(|source| StoreError::CreateDataDirectory {
            path: data_dir.to_path_buf(),
            source,
        })?;

        let control = control::open(&data_dir.join("control.sqlite")).await?;
        let events = match events::open(&data_dir.join("events.sqlite")).await {
            Ok(pool) => pool,
            Err(error) => {
                control.close().await;
                return Err(error);
            }
        };

        Ok(Self { control, events })
    }

    pub async fn close(self) {
        self.control.close().await;
        self.events.close().await;
    }
}

async fn open_sqlite(
    database: &'static str,
    path: &Path,
    max_connections: u32,
    migrator: &Migrator,
) -> Result<SqlitePool, StoreError> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(5));
    let pool = SqlitePoolOptions::new()
        .max_connections(max_connections)
        .acquire_timeout(Duration::from_secs(5))
        .connect_with(options)
        .await
        .map_err(|source| StoreError::Connect { database, source })?;

    if let Err(source) = migrator.run(&pool).await {
        pool.close().await;
        return Err(StoreError::Migrate { database, source });
    }

    Ok(pool)
}
