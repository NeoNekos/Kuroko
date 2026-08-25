use std::collections::HashSet;

use sqlx::{FromRow, QueryBuilder, Sqlite, SqlitePool, Transaction};

#[derive(Debug, Clone, FromRow)]
pub(crate) struct StoredUser {
    pub id: i64,
    pub username: String,
    pub password_hash: Option<String>,
    pub role: String,
    pub enabled: bool,
    pub lifetime_cost_units: i64,
    pub cost_limit_units: Option<i64>,
    pub max_concurrency: Option<i64>,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
    pub last_seen_at_ms: Option<i64>,
}

pub(crate) async fn root_exists(pool: &SqlitePool) -> Result<bool, sqlx::Error> {
    let exists: i64 = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM users WHERE role = 'root')")
        .fetch_one(pool)
        .await?;
    Ok(exists != 0)
}

pub(crate) async fn find_active_by_username(
    pool: &SqlitePool,
    username: &str,
) -> Result<Option<StoredUser>, sqlx::Error> {
    sqlx::query_as::<_, StoredUser>(
        "SELECT id, username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, created_at_ms, updated_at_ms, (SELECT MAX(last_seen_at_ms) FROM admin_sessions WHERE user_id = users.id) AS last_seen_at_ms FROM users WHERE username = ? AND deleted_at_ms IS NULL",
    )
    .bind(username)
    .fetch_optional(pool)
    .await
}

pub(crate) async fn list_active(pool: &SqlitePool) -> Result<Vec<StoredUser>, sqlx::Error> {
    sqlx::query_as::<_, StoredUser>(
        "SELECT id, username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, created_at_ms, updated_at_ms, (SELECT MAX(last_seen_at_ms) FROM admin_sessions WHERE user_id = users.id) AS last_seen_at_ms FROM users WHERE deleted_at_ms IS NULL ORDER BY id",
    )
    .fetch_all(pool)
    .await
}

pub(crate) async fn get_active(
    pool: &SqlitePool,
    id: i64,
) -> Result<Option<StoredUser>, sqlx::Error> {
    sqlx::query_as::<_, StoredUser>(
        "SELECT id, username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, created_at_ms, updated_at_ms, (SELECT MAX(last_seen_at_ms) FROM admin_sessions WHERE user_id = users.id) AS last_seen_at_ms FROM users WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(id)
    .fetch_optional(pool)
    .await
}

pub(crate) async fn active_group_ids(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Vec<i64>, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT ug.group_id FROM user_groups ug JOIN groups g ON g.id = ug.group_id WHERE ug.user_id = ? AND g.deleted_at_ms IS NULL ORDER BY ug.group_id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

#[derive(Debug, thiserror::Error)]
pub(crate) enum UserWriteError {
    #[error("one or more groups do not exist")]
    MissingGroups(Vec<i64>),
    #[error("the requested change violates the Root user invariant")]
    RootInvariant,
    #[error(transparent)]
    Database(#[from] sqlx::Error),
}

#[derive(Debug, Default)]
pub(crate) struct UserChanges<'a> {
    pub username: Option<&'a str>,
    pub password_hash: Option<&'a str>,
    pub role: Option<&'a str>,
    pub enabled: Option<bool>,
    pub cost_limit_units: Option<Option<i64>>,
    pub max_concurrency: Option<Option<i64>>,
    pub group_ids: Option<&'a [i64]>,
}

#[allow(clippy::too_many_arguments)]
pub(crate) async fn create(
    pool: &SqlitePool,
    username: &str,
    password_hash: &str,
    role: &str,
    enabled: bool,
    cost_limit_units: Option<i64>,
    max_concurrency: Option<i64>,
    group_ids: &[i64],
    now_ms: i64,
) -> Result<StoredUser, UserWriteError> {
    let mut transaction = pool.begin().await?;
    validate_groups(&mut transaction, group_ids).await?;
    let result = sqlx::query(
        "INSERT INTO users(username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, created_at_ms, updated_at_ms, deleted_at_ms) VALUES(?, ?, ?, ?, 0, ?, ?, ?, ?, NULL)",
    )
    .bind(username)
    .bind(password_hash)
    .bind(role)
    .bind(enabled)
    .bind(cost_limit_units)
    .bind(max_concurrency)
    .bind(now_ms)
    .bind(now_ms)
    .execute(&mut *transaction)
    .await?;
    let user_id = result.last_insert_rowid();
    insert_grants(&mut transaction, user_id, group_ids).await?;
    transaction.commit().await?;
    Ok(StoredUser {
        id: user_id,
        username: username.to_owned(),
        password_hash: Some(password_hash.to_owned()),
        role: role.to_owned(),
        enabled,
        lifetime_cost_units: 0,
        cost_limit_units,
        max_concurrency,
        created_at_ms: now_ms,
        updated_at_ms: now_ms,
        last_seen_at_ms: None,
    })
}

pub(crate) async fn update(
    pool: &SqlitePool,
    id: i64,
    changes: UserChanges<'_>,
    now_ms: i64,
) -> Result<Option<StoredUser>, UserWriteError> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let current: Option<(String, bool)> =
        sqlx::query_as("SELECT role, enabled FROM users WHERE id = ? AND deleted_at_ms IS NULL")
            .bind(id)
            .fetch_optional(&mut *transaction)
            .await?;
    let Some((current_role, current_enabled)) = current else {
        transaction.rollback().await?;
        return Ok(None);
    };
    let next_role = changes.role.unwrap_or(&current_role);
    let next_enabled = changes.enabled.unwrap_or(current_enabled);
    if (current_role == "root" && (next_role != "root" || !next_enabled))
        || (current_role != "root" && next_role == "root")
    {
        return Err(UserWriteError::RootInvariant);
    }
    if let Some(group_ids) = changes.group_ids {
        validate_groups(&mut transaction, group_ids).await?;
    }

    let mut query = QueryBuilder::<Sqlite>::new("UPDATE users SET ");
    let mut fields = query.separated(", ");
    if let Some(username) = changes.username {
        fields.push("username = ").push_bind_unseparated(username);
    }
    if let Some(password_hash) = changes.password_hash {
        fields
            .push("password_hash = ")
            .push_bind_unseparated(password_hash);
    }
    if let Some(role) = changes.role {
        fields.push("role = ").push_bind_unseparated(role);
    }
    if let Some(enabled) = changes.enabled {
        fields.push("enabled = ").push_bind_unseparated(enabled);
    }
    if let Some(cost_limit_units) = changes.cost_limit_units {
        fields
            .push("cost_limit_units = ")
            .push_bind_unseparated(cost_limit_units);
    }
    if let Some(max_concurrency) = changes.max_concurrency {
        fields
            .push("max_concurrency = ")
            .push_bind_unseparated(max_concurrency);
    }
    fields
        .push("updated_at_ms = MAX(updated_at_ms, ")
        .push_bind_unseparated(now_ms)
        .push_unseparated(")");
    query.push(" WHERE id = ").push_bind(id);
    query.push(" AND deleted_at_ms IS NULL");
    let result = query.build().execute(&mut *transaction).await?;
    if result.rows_affected() == 0 {
        transaction.rollback().await?;
        return Ok(None);
    }
    if let Some(group_ids) = changes.group_ids {
        sqlx::query(
            "DELETE FROM user_groups WHERE user_id = ? AND group_id IN (SELECT id FROM groups WHERE deleted_at_ms IS NULL)",
        )
        .bind(id)
        .execute(&mut *transaction)
        .await?;
        insert_grants(&mut transaction, id, group_ids).await?;
    }
    if changes.enabled == Some(false) {
        sqlx::query("DELETE FROM admin_sessions WHERE user_id = ?")
            .bind(id)
            .execute(&mut *transaction)
            .await?;
    }
    let user = sqlx::query_as::<_, StoredUser>(
        "SELECT id, username, password_hash, role, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, created_at_ms, updated_at_ms, (SELECT MAX(last_seen_at_ms) FROM admin_sessions WHERE user_id = users.id) AS last_seen_at_ms FROM users WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(id)
    .fetch_one(&mut *transaction)
    .await?;
    transaction.commit().await?;
    Ok(Some(user))
}

pub(crate) async fn soft_delete(
    pool: &SqlitePool,
    id: i64,
    now_ms: i64,
) -> Result<bool, UserWriteError> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let role: Option<String> =
        sqlx::query_scalar("SELECT role FROM users WHERE id = ? AND deleted_at_ms IS NULL")
            .bind(id)
            .fetch_optional(&mut *transaction)
            .await?;
    let Some(role) = role else {
        transaction.rollback().await?;
        return Ok(false);
    };
    if role == "root" {
        return Err(UserWriteError::RootInvariant);
    }
    sqlx::query(
        "UPDATE users SET enabled = 0, password_hash = NULL, deleted_at_ms = ?, updated_at_ms = ? WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(now_ms)
    .bind(now_ms)
    .bind(id)
    .execute(&mut *transaction)
    .await?;
    sqlx::query("DELETE FROM admin_sessions WHERE user_id = ?")
        .bind(id)
        .execute(&mut *transaction)
        .await?;
    transaction.commit().await?;
    Ok(true)
}

async fn validate_groups(
    transaction: &mut Transaction<'_, Sqlite>,
    group_ids: &[i64],
) -> Result<(), UserWriteError> {
    if group_ids.is_empty() {
        return Ok(());
    }
    let mut query = QueryBuilder::<Sqlite>::new(
        "SELECT id FROM groups WHERE deleted_at_ms IS NULL AND id IN (",
    );
    let mut separated = query.separated(", ");
    for group_id in group_ids {
        separated.push_bind(*group_id);
    }
    separated.push_unseparated(")");
    let found: Vec<i64> = query
        .build_query_scalar()
        .fetch_all(&mut **transaction)
        .await?;
    let found: HashSet<i64> = found.into_iter().collect();
    let missing: Vec<i64> = group_ids
        .iter()
        .copied()
        .filter(|group_id| !found.contains(group_id))
        .collect();
    if missing.is_empty() {
        Ok(())
    } else {
        Err(UserWriteError::MissingGroups(missing))
    }
}

async fn insert_grants(
    transaction: &mut Transaction<'_, Sqlite>,
    user_id: i64,
    group_ids: &[i64],
) -> Result<(), sqlx::Error> {
    for group_id in group_ids {
        sqlx::query("INSERT INTO user_groups(user_id, group_id) VALUES(?, ?)")
            .bind(user_id)
            .bind(group_id)
            .execute(&mut **transaction)
            .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use crate::store::Stores;

    use super::{UserChanges, active_group_ids, create, get_active, soft_delete, update};

    #[tokio::test]
    async fn ordinary_updates_preserve_sessions_but_disable_and_delete_revoke_them() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let first_group =
            crate::store::groups::create(&stores.control, "First", "", true, 1_000_000, 100)
                .await
                .unwrap();
        let second_group =
            crate::store::groups::create(&stores.control, "Second", "", true, 1_000_000, 100)
                .await
                .unwrap();
        let user = create(
            &stores.control,
            "member",
            "old-password-hash",
            "user",
            true,
            None,
            None,
            &[first_group.id],
            100,
        )
        .await
        .unwrap();
        let first_digest = [1_u8; 32];
        let second_digest = [2_u8; 32];
        for digest in [&first_digest, &second_digest] {
            crate::store::sessions::create_session(
                &stores.control,
                digest,
                user.id,
                100,
                10_000,
                20_000,
            )
            .await
            .unwrap();
        }

        update(
            &stores.control,
            user.id,
            UserChanges {
                group_ids: Some(&[second_group.id]),
                ..UserChanges::default()
            },
            150,
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(session_count(&stores, user.id).await, 2);
        assert_eq!(
            active_group_ids(&stores.control, user.id).await.unwrap(),
            vec![second_group.id]
        );

        update(
            &stores.control,
            user.id,
            UserChanges {
                password_hash: Some("new-password-hash"),
                ..UserChanges::default()
            },
            200,
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(session_count(&stores, user.id).await, 2);

        update(
            &stores.control,
            user.id,
            UserChanges {
                enabled: Some(false),
                ..UserChanges::default()
            },
            300,
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(session_count(&stores, user.id).await, 0);

        update(
            &stores.control,
            user.id,
            UserChanges {
                enabled: Some(true),
                ..UserChanges::default()
            },
            400,
        )
        .await
        .unwrap()
        .unwrap();
        crate::store::sessions::create_session(
            &stores.control,
            &first_digest,
            user.id,
            400,
            10_000,
            20_000,
        )
        .await
        .unwrap();
        assert!(soft_delete(&stores.control, user.id, 500).await.unwrap());
        assert_eq!(session_count(&stores, user.id).await, 0);
        stores.close().await;
    }

    #[tokio::test]
    async fn concurrent_password_change_and_disable_preserve_both_changes() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let user = create(
            &stores.control,
            "member",
            "old-password-hash",
            "user",
            true,
            None,
            None,
            &[],
            100,
        )
        .await
        .unwrap();

        let password_change = update(
            &stores.control,
            user.id,
            UserChanges {
                password_hash: Some("new-password-hash"),
                ..UserChanges::default()
            },
            200,
        );
        let disable = update(
            &stores.control,
            user.id,
            UserChanges {
                enabled: Some(false),
                ..UserChanges::default()
            },
            201,
        );

        let (password_result, disable_result) = tokio::join!(password_change, disable);
        password_result.unwrap().unwrap();
        disable_result.unwrap().unwrap();

        let stored = get_active(&stores.control, user.id).await.unwrap().unwrap();
        assert_eq!(stored.password_hash.as_deref(), Some("new-password-hash"));
        assert!(!stored.enabled);
        stores.close().await;
    }

    #[tokio::test]
    async fn older_update_does_not_move_updated_at_backwards() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let user = create(
            &stores.control,
            "member",
            "password-hash",
            "user",
            true,
            None,
            None,
            &[],
            100,
        )
        .await
        .unwrap();

        update(
            &stores.control,
            user.id,
            UserChanges {
                username: Some("renamed-member"),
                ..UserChanges::default()
            },
            300,
        )
        .await
        .unwrap()
        .unwrap();
        let updated = update(
            &stores.control,
            user.id,
            UserChanges {
                enabled: Some(false),
                ..UserChanges::default()
            },
            200,
        )
        .await
        .unwrap()
        .unwrap();

        assert_eq!(updated.username, "renamed-member");
        assert!(!updated.enabled);
        assert_eq!(updated.updated_at_ms, 300);
        stores.close().await;
    }

    async fn session_count(stores: &Stores, user_id: i64) -> i64 {
        sqlx::query_scalar("SELECT COUNT(*) FROM admin_sessions WHERE user_id = ?")
            .bind(user_id)
            .fetch_one(&stores.control)
            .await
            .unwrap()
    }
}
