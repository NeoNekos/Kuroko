use sqlx::{FromRow, SqlitePool};

use super::users::StoredUser;

const BOOTSTRAP_SETTING: &str = "bootstrap_token_digest";

#[derive(Debug)]
pub(crate) enum BootstrapStatus {
    Complete,
    Pending(Vec<u8>),
}

#[derive(Debug, thiserror::Error)]
pub(crate) enum BootstrapCommitError {
    #[error("setup is already complete")]
    Complete,
    #[error("bootstrap token is invalid")]
    InvalidToken,
    #[error(transparent)]
    Database(#[from] sqlx::Error),
}

#[derive(Debug, Clone, FromRow)]
pub(crate) struct SessionRecord {
    pub user_id: i64,
    pub username: String,
    pub role: String,
    pub enabled: bool,
    pub created_at_ms: i64,
    pub last_seen_at_ms: i64,
    pub idle_expires_at_ms: i64,
    pub absolute_expires_at_ms: i64,
}

pub(crate) async fn prepare_bootstrap(
    pool: &SqlitePool,
    digest: &[u8; 32],
) -> Result<bool, sqlx::Error> {
    let mut transaction = pool.begin().await?;
    let root_exists: i64 =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE role = 'root')")
            .fetch_one(&mut *transaction)
            .await?;
    if root_exists != 0 {
        sqlx::query("DELETE FROM settings WHERE key = ?")
            .bind(BOOTSTRAP_SETTING)
            .execute(&mut *transaction)
            .await?;
        transaction.commit().await?;
        return Ok(false);
    }

    sqlx::query(
        "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .bind(BOOTSTRAP_SETTING)
    .bind(digest.as_slice())
    .execute(&mut *transaction)
    .await?;
    transaction.commit().await?;
    Ok(true)
}

pub(crate) async fn bootstrap_status(pool: &SqlitePool) -> Result<BootstrapStatus, sqlx::Error> {
    if super::users::root_exists(pool).await? {
        return Ok(BootstrapStatus::Complete);
    }
    let digest = sqlx::query_scalar("SELECT value FROM settings WHERE key = ?")
        .bind(BOOTSTRAP_SETTING)
        .fetch_optional(pool)
        .await?;
    Ok(BootstrapStatus::Pending(digest.unwrap_or_default()))
}

#[allow(clippy::too_many_arguments)]
pub(crate) async fn create_root_and_session(
    pool: &SqlitePool,
    expected_bootstrap_digest: &[u8; 32],
    username: &str,
    password_hash: &str,
    session_digest: &[u8; 32],
    now_ms: i64,
    idle_expires_at_ms: i64,
    absolute_expires_at_ms: i64,
) -> Result<StoredUser, BootstrapCommitError> {
    let mut transaction = pool.begin().await?;
    let root_exists: i64 =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE role = 'root')")
            .fetch_one(&mut *transaction)
            .await?;
    if root_exists != 0 {
        return Err(BootstrapCommitError::Complete);
    }
    let stored: Option<Vec<u8>> = sqlx::query_scalar("SELECT value FROM settings WHERE key = ?")
        .bind(BOOTSTRAP_SETTING)
        .fetch_optional(&mut *transaction)
        .await?;
    if stored.as_deref() != Some(expected_bootstrap_digest.as_slice()) {
        return Err(BootstrapCommitError::InvalidToken);
    }

    let result = sqlx::query(
        "INSERT INTO users(username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, created_at_ms, updated_at_ms, deleted_at_ms) VALUES(?, ?, 'root', 1, 0, NULL, ?, ?, NULL)",
    )
    .bind(username)
    .bind(password_hash)
    .bind(now_ms)
    .bind(now_ms)
    .execute(&mut *transaction)
    .await?;
    let user_id = result.last_insert_rowid();
    sqlx::query(
        "INSERT INTO admin_sessions(id, user_id, created_at_ms, last_seen_at_ms, idle_expires_at_ms, absolute_expires_at_ms) VALUES(?, ?, ?, ?, ?, ?)",
    )
    .bind(session_digest.as_slice())
    .bind(user_id)
    .bind(now_ms)
    .bind(now_ms)
    .bind(idle_expires_at_ms)
    .bind(absolute_expires_at_ms)
    .execute(&mut *transaction)
    .await?;
    sqlx::query("DELETE FROM settings WHERE key = ?")
        .bind(BOOTSTRAP_SETTING)
        .execute(&mut *transaction)
        .await?;
    transaction.commit().await?;

    Ok(StoredUser {
        id: user_id,
        username: username.to_owned(),
        password_hash: Some(password_hash.to_owned()),
        role: "root".to_owned(),
        enabled: true,
        lifetime_cost_units: 0,
        cost_limit_units: None,
        max_concurrency: None,
        created_at_ms: now_ms,
        updated_at_ms: now_ms,
        last_seen_at_ms: Some(now_ms),
    })
}

pub(crate) async fn create_session(
    pool: &SqlitePool,
    digest: &[u8; 32],
    user_id: i64,
    now_ms: i64,
    idle_expires_at_ms: i64,
    absolute_expires_at_ms: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO admin_sessions(id, user_id, created_at_ms, last_seen_at_ms, idle_expires_at_ms, absolute_expires_at_ms) VALUES(?, ?, ?, ?, ?, ?)",
    )
    .bind(digest.as_slice())
    .bind(user_id)
    .bind(now_ms)
    .bind(now_ms)
    .bind(idle_expires_at_ms)
    .bind(absolute_expires_at_ms)
    .execute(pool)
    .await?;
    Ok(())
}

pub(crate) async fn authenticate(
    pool: &SqlitePool,
    digest: &[u8; 32],
    now_ms: i64,
    idle_timeout_ms: i64,
    renewal_cadence_ms: i64,
) -> Result<Option<SessionRecord>, sqlx::Error> {
    let mut transaction = pool.begin().await?;
    let mut record = sqlx::query_as::<_, SessionRecord>(
        "SELECT s.user_id, u.username, u.role, u.enabled, s.created_at_ms, s.last_seen_at_ms, s.idle_expires_at_ms, s.absolute_expires_at_ms FROM admin_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND u.deleted_at_ms IS NULL",
    )
    .bind(digest.as_slice())
    .fetch_optional(&mut *transaction)
    .await?;

    let Some(session) = record.as_mut() else {
        transaction.commit().await?;
        return Ok(None);
    };
    if !session.enabled
        || session.idle_expires_at_ms <= now_ms
        || session.absolute_expires_at_ms <= now_ms
    {
        sqlx::query("DELETE FROM admin_sessions WHERE id = ?")
            .bind(digest.as_slice())
            .execute(&mut *transaction)
            .await?;
        transaction.commit().await?;
        return Ok(None);
    }

    if session.last_seen_at_ms.saturating_add(renewal_cadence_ms) <= now_ms {
        let idle_expires_at_ms = now_ms
            .saturating_add(idle_timeout_ms)
            .min(session.absolute_expires_at_ms);
        sqlx::query(
            "UPDATE admin_sessions SET last_seen_at_ms = ?, idle_expires_at_ms = ? WHERE id = ?",
        )
        .bind(now_ms)
        .bind(idle_expires_at_ms)
        .bind(digest.as_slice())
        .execute(&mut *transaction)
        .await?;
        session.last_seen_at_ms = now_ms;
        session.idle_expires_at_ms = idle_expires_at_ms;
    }
    transaction.commit().await?;
    Ok(record)
}

pub(crate) async fn delete_session(
    pool: &SqlitePool,
    digest: &[u8; 32],
) -> Result<(), sqlx::Error> {
    sqlx::query("DELETE FROM admin_sessions WHERE id = ?")
        .bind(digest.as_slice())
        .execute(pool)
        .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use crate::store::Stores;

    use super::{authenticate, create_session};

    #[tokio::test]
    async fn idle_expiry_at_now_is_rejected_and_deleted() {
        let (_temp, stores) = open_stores().await;
        let user_id = create_user(&stores).await;
        let digest = [1_u8; 32];
        create_session(&stores.control, &digest, user_id, 100, 200, 1_000)
            .await
            .unwrap();

        let authenticated = authenticate(&stores.control, &digest, 200, 1_000, 500)
            .await
            .unwrap();

        assert!(authenticated.is_none());
        assert!(!session_exists(&stores, &digest).await);
        stores.close().await;
    }

    #[tokio::test]
    async fn absolute_expiry_at_now_is_rejected_and_deleted() {
        let (_temp, stores) = open_stores().await;
        let user_id = create_user(&stores).await;
        let digest = [2_u8; 32];
        create_session(&stores.control, &digest, user_id, 100, 500, 500)
            .await
            .unwrap();

        let authenticated = authenticate(&stores.control, &digest, 500, 1_000, 500)
            .await
            .unwrap();

        assert!(authenticated.is_none());
        assert!(!session_exists(&stores, &digest).await);
        stores.close().await;
    }

    #[tokio::test]
    async fn authentication_before_renewal_cadence_does_not_persist_times() {
        let (_temp, stores) = open_stores().await;
        let user_id = create_user(&stores).await;
        let digest = [3_u8; 32];
        create_session(&stores.control, &digest, user_id, 1_000, 5_000, 10_000)
            .await
            .unwrap();

        let authenticated = authenticate(&stores.control, &digest, 1_999, 5_000, 1_000)
            .await
            .unwrap()
            .unwrap();

        assert_eq!(authenticated.last_seen_at_ms, 1_000);
        assert_eq!(authenticated.idle_expires_at_ms, 5_000);
        assert_eq!(persisted_times(&stores, &digest).await, (1_000, 5_000));
        stores.close().await;
    }

    #[tokio::test]
    async fn authentication_at_renewal_cadence_updates_times_with_absolute_cap() {
        let (_temp, stores) = open_stores().await;
        let user_id = create_user(&stores).await;
        let digest = [4_u8; 32];
        create_session(&stores.control, &digest, user_id, 1_000, 2_400, 2_500)
            .await
            .unwrap();

        let authenticated = authenticate(&stores.control, &digest, 2_000, 5_000, 1_000)
            .await
            .unwrap()
            .unwrap();

        assert_eq!(authenticated.last_seen_at_ms, 2_000);
        assert_eq!(authenticated.idle_expires_at_ms, 2_500);
        assert_eq!(authenticated.absolute_expires_at_ms, 2_500);
        assert_eq!(persisted_times(&stores, &digest).await, (2_000, 2_500));
        stores.close().await;
    }

    async fn open_stores() -> (TempDir, Stores) {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        (temp, stores)
    }

    async fn create_user(stores: &Stores) -> i64 {
        crate::store::users::create(
            &stores.control,
            "session-test-user",
            "test-password-hash",
            "user",
            true,
            None,
            None,
            &[],
            100,
        )
        .await
        .unwrap()
        .id
    }

    async fn session_exists(stores: &Stores, digest: &[u8; 32]) -> bool {
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM admin_sessions WHERE id = ?")
            .bind(digest.as_slice())
            .fetch_one(&stores.control)
            .await
            .unwrap();
        count != 0
    }

    async fn persisted_times(stores: &Stores, digest: &[u8; 32]) -> (i64, i64) {
        sqlx::query_as(
            "SELECT last_seen_at_ms, idle_expires_at_ms FROM admin_sessions WHERE id = ?",
        )
        .bind(digest.as_slice())
        .fetch_one(&stores.control)
        .await
        .unwrap()
    }
}
