use sqlx::{FromRow, QueryBuilder, Sqlite, SqliteConnection, SqlitePool};

/// `secret` is nullable in SQL only so a soft-deleted row can drop it. Every
/// query here filters live rows, where a CHECK constraint keeps it present.
#[derive(Debug, Clone, FromRow)]
pub(crate) struct AccessKeyRow {
    pub id: i64,
    pub secret: String,
    pub group_id: i64,
    pub name: String,
    pub enabled: bool,
    pub lifetime_cost_units: i64,
    pub cost_limit_units: Option<i64>,
    pub max_concurrency: Option<i64>,
    pub expires_at_ms: Option<i64>,
    pub last_used_at_ms: Option<i64>,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

#[derive(Debug, thiserror::Error)]
pub(crate) enum AccessKeyWriteError {
    #[error("the selected group is not available to the owner")]
    GroupNotGranted,
    #[error(transparent)]
    Database(#[from] sqlx::Error),
}

#[derive(Debug)]
pub(crate) struct NewAccessKey<'a> {
    pub user_id: i64,
    pub secret: &'a str,
    pub group_id: i64,
    pub name: &'a str,
    pub enabled: bool,
    pub cost_limit_units: Option<i64>,
    pub max_concurrency: Option<i64>,
    pub expires_at_ms: Option<i64>,
    pub allowed_models: &'a [String],
}

#[derive(Debug, Default)]
pub(crate) struct AccessKeyChanges<'a> {
    pub group_id: Option<i64>,
    pub name: Option<&'a str>,
    pub enabled: Option<bool>,
    pub cost_limit_units: Option<Option<i64>>,
    pub max_concurrency: Option<Option<i64>>,
    pub expires_at_ms: Option<Option<i64>>,
    pub allowed_models: Option<&'a [String]>,
}

pub(crate) async fn list_for_owner(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Vec<AccessKeyRow>, sqlx::Error> {
    sqlx::query_as::<_, AccessKeyRow>(
        "SELECT id, secret, group_id, name, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, expires_at_ms, last_used_at_ms, created_at_ms, updated_at_ms FROM access_keys WHERE user_id = ? AND deleted_at_ms IS NULL ORDER BY id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

pub(crate) async fn get_for_owner(
    pool: &SqlitePool,
    id: i64,
    user_id: i64,
) -> Result<Option<AccessKeyRow>, sqlx::Error> {
    sqlx::query_as::<_, AccessKeyRow>(
        "SELECT id, secret, group_id, name, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, expires_at_ms, last_used_at_ms, created_at_ms, updated_at_ms FROM access_keys WHERE id = ? AND user_id = ? AND deleted_at_ms IS NULL",
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
}

pub(crate) async fn allowed_models(
    pool: &SqlitePool,
    access_key_id: i64,
) -> Result<Vec<String>, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT logical_model_id FROM access_key_models WHERE access_key_id = ? ORDER BY logical_model_id",
    )
    .bind(access_key_id)
    .fetch_all(pool)
    .await
}

pub(crate) async fn create(
    pool: &SqlitePool,
    key: NewAccessKey<'_>,
    now_ms: i64,
) -> Result<AccessKeyRow, AccessKeyWriteError> {
    let mut transaction = pool.begin().await?;
    ensure_group_granted(&mut transaction, key.user_id, key.group_id).await?;
    let result = sqlx::query(
        "INSERT INTO access_keys(secret, user_id, group_id, name, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, expires_at_ms, last_used_at_ms, created_at_ms, updated_at_ms, deleted_at_ms) VALUES(?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, ?, ?, NULL)",
    )
    .bind(key.secret)
    .bind(key.user_id)
    .bind(key.group_id)
    .bind(key.name)
    .bind(key.enabled)
    .bind(key.cost_limit_units)
    .bind(key.max_concurrency)
    .bind(key.expires_at_ms)
    .bind(now_ms)
    .bind(now_ms)
    .execute(&mut *transaction)
    .await?;
    let id = result.last_insert_rowid();
    insert_allowed_models(&mut transaction, id, key.allowed_models).await?;
    transaction.commit().await?;
    Ok(AccessKeyRow {
        id,
        secret: key.secret.to_owned(),
        group_id: key.group_id,
        name: key.name.to_owned(),
        enabled: key.enabled,
        lifetime_cost_units: 0,
        cost_limit_units: key.cost_limit_units,
        max_concurrency: key.max_concurrency,
        expires_at_ms: key.expires_at_ms,
        last_used_at_ms: None,
        created_at_ms: now_ms,
        updated_at_ms: now_ms,
    })
}

pub(crate) async fn update(
    pool: &SqlitePool,
    id: i64,
    user_id: i64,
    changes: AccessKeyChanges<'_>,
    now_ms: i64,
) -> Result<Option<AccessKeyRow>, AccessKeyWriteError> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let owned: Option<i64> = sqlx::query_scalar(
        "SELECT id FROM access_keys WHERE id = ? AND user_id = ? AND deleted_at_ms IS NULL",
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(&mut *transaction)
    .await?;
    if owned.is_none() {
        transaction.rollback().await?;
        return Ok(None);
    }
    if let Some(group_id) = changes.group_id {
        ensure_group_granted(&mut transaction, user_id, group_id).await?;
    }

    let mut query = QueryBuilder::<Sqlite>::new("UPDATE access_keys SET ");
    let mut fields = query.separated(", ");
    if let Some(group_id) = changes.group_id {
        fields.push("group_id = ").push_bind_unseparated(group_id);
    }
    if let Some(name) = changes.name {
        fields.push("name = ").push_bind_unseparated(name);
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
    if let Some(expires_at_ms) = changes.expires_at_ms {
        fields
            .push("expires_at_ms = ")
            .push_bind_unseparated(expires_at_ms);
    }
    fields
        .push("updated_at_ms = MAX(updated_at_ms, ")
        .push_bind_unseparated(now_ms)
        .push_unseparated(")");
    query.push(" WHERE id = ").push_bind(id);
    query.push(" AND user_id = ").push_bind(user_id);
    query.push(" AND deleted_at_ms IS NULL");
    let result = query.build().execute(&mut *transaction).await?;
    if result.rows_affected() == 0 {
        transaction.rollback().await?;
        return Ok(None);
    }
    if let Some(allowed_models) = changes.allowed_models {
        sqlx::query("DELETE FROM access_key_models WHERE access_key_id = ?")
            .bind(id)
            .execute(&mut *transaction)
            .await?;
        insert_allowed_models(&mut transaction, id, allowed_models).await?;
    }
    let row = sqlx::query_as::<_, AccessKeyRow>(
        "SELECT id, secret, group_id, name, enabled, lifetime_cost_units, cost_limit_units, max_concurrency, expires_at_ms, last_used_at_ms, created_at_ms, updated_at_ms FROM access_keys WHERE id = ? AND deleted_at_ms IS NULL",
    )
    .bind(id)
    .fetch_one(&mut *transaction)
    .await?;
    transaction.commit().await?;
    Ok(Some(row))
}

pub(crate) async fn soft_delete(
    pool: &SqlitePool,
    id: i64,
    user_id: i64,
    now_ms: i64,
) -> Result<bool, sqlx::Error> {
    let result = sqlx::query(
        "UPDATE access_keys SET enabled = 0, secret = NULL, deleted_at_ms = ?, updated_at_ms = ? WHERE id = ? AND user_id = ? AND deleted_at_ms IS NULL",
    )
    .bind(now_ms)
    .bind(now_ms)
    .bind(id)
    .bind(user_id)
    .execute(pool)
    .await?;
    Ok(result.rows_affected() != 0)
}

async fn ensure_group_granted(
    connection: &mut SqliteConnection,
    user_id: i64,
    group_id: i64,
) -> Result<(), AccessKeyWriteError> {
    let granted: i64 = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM user_groups ug JOIN groups g ON g.id = ug.group_id WHERE ug.user_id = ? AND ug.group_id = ? AND g.deleted_at_ms IS NULL)",
    )
    .bind(user_id)
    .bind(group_id)
    .fetch_one(connection)
    .await?;
    if granted == 0 {
        Err(AccessKeyWriteError::GroupNotGranted)
    } else {
        Ok(())
    }
}

async fn insert_allowed_models(
    connection: &mut SqliteConnection,
    access_key_id: i64,
    logical_model_ids: &[String],
) -> Result<(), sqlx::Error> {
    for logical_model_id in logical_model_ids {
        sqlx::query("INSERT INTO access_key_models(access_key_id, logical_model_id) VALUES(?, ?)")
            .bind(access_key_id)
            .bind(logical_model_id)
            .execute(&mut *connection)
            .await?;
    }
    Ok(())
}
