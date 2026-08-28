use sqlx::{FromRow, QueryBuilder, Sqlite, SqlitePool};

/// Kept in one place because every read has to project the same fourteen
/// columns and a silent mismatch would surface as a `FromRow` failure.
const COLUMNS: &str = "id, logical_model_id, display_name, description, vendor, icon, enabled, \
     input_price_units_per_mtok, output_price_units_per_mtok, cache_write_price_units_per_mtok, \
     cache_read_price_units_per_mtok, image_price_units_per_mtok, created_at_ms, updated_at_ms";

#[derive(Debug, Clone, FromRow)]
pub(crate) struct ModelRow {
    pub id: i64,
    pub logical_model_id: String,
    pub display_name: String,
    pub description: String,
    pub vendor: String,
    pub icon: String,
    pub enabled: bool,
    pub input_price_units_per_mtok: i64,
    pub output_price_units_per_mtok: i64,
    pub cache_write_price_units_per_mtok: i64,
    pub cache_read_price_units_per_mtok: i64,
    pub image_price_units_per_mtok: i64,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

/// Cost units per 1,000,000 tokens for each metered dimension. The REST layer
/// quantizes the operator-facing currency rate into these before it gets here.
#[derive(Debug, Clone, Copy, Default)]
pub(crate) struct Pricing {
    pub input: i64,
    pub output: i64,
    pub cache_write: i64,
    pub cache_read: i64,
    pub image: i64,
}

#[derive(Debug)]
pub(crate) struct NewModel<'a> {
    pub logical_model_id: &'a str,
    pub display_name: &'a str,
    pub description: &'a str,
    pub vendor: &'a str,
    pub icon: &'a str,
    pub enabled: bool,
    pub pricing: Pricing,
}

/// Every column is `NOT NULL`, so a plain `Option` already says "submitted" and
/// no clear-to-null state is needed.
#[derive(Debug, Default)]
pub(crate) struct ModelChanges<'a> {
    pub logical_model_id: Option<&'a str>,
    pub display_name: Option<&'a str>,
    pub description: Option<&'a str>,
    pub vendor: Option<&'a str>,
    pub icon: Option<&'a str>,
    pub enabled: Option<bool>,
    pub input_price_units_per_mtok: Option<i64>,
    pub output_price_units_per_mtok: Option<i64>,
    pub cache_write_price_units_per_mtok: Option<i64>,
    pub cache_read_price_units_per_mtok: Option<i64>,
    pub image_price_units_per_mtok: Option<i64>,
}

impl ModelChanges<'_> {
    fn is_empty(&self) -> bool {
        self.logical_model_id.is_none()
            && self.display_name.is_none()
            && self.description.is_none()
            && self.vendor.is_none()
            && self.icon.is_none()
            && self.enabled.is_none()
            && self.input_price_units_per_mtok.is_none()
            && self.output_price_units_per_mtok.is_none()
            && self.cache_write_price_units_per_mtok.is_none()
            && self.cache_read_price_units_per_mtok.is_none()
            && self.image_price_units_per_mtok.is_none()
    }
}

pub(crate) async fn list_all(pool: &SqlitePool) -> Result<Vec<ModelRow>, sqlx::Error> {
    sqlx::query_as::<_, ModelRow>(&format!("SELECT {COLUMNS} FROM models ORDER BY id"))
        .fetch_all(pool)
        .await
}

pub(crate) async fn get(pool: &SqlitePool, id: i64) -> Result<Option<ModelRow>, sqlx::Error> {
    sqlx::query_as::<_, ModelRow>(&format!("SELECT {COLUMNS} FROM models WHERE id = ?"))
        .bind(id)
        .fetch_optional(pool)
        .await
}

pub(crate) async fn create(
    pool: &SqlitePool,
    model: NewModel<'_>,
    now_ms: i64,
) -> Result<ModelRow, sqlx::Error> {
    let result = sqlx::query(
        "INSERT INTO models(logical_model_id, display_name, description, vendor, icon, enabled, \
         input_price_units_per_mtok, output_price_units_per_mtok, \
         cache_write_price_units_per_mtok, cache_read_price_units_per_mtok, \
         image_price_units_per_mtok, created_at_ms, updated_at_ms) \
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(model.logical_model_id)
    .bind(model.display_name)
    .bind(model.description)
    .bind(model.vendor)
    .bind(model.icon)
    .bind(model.enabled)
    .bind(model.pricing.input)
    .bind(model.pricing.output)
    .bind(model.pricing.cache_write)
    .bind(model.pricing.cache_read)
    .bind(model.pricing.image)
    .bind(now_ms)
    .bind(now_ms)
    .execute(pool)
    .await?;
    get(pool, result.last_insert_rowid())
        .await?
        .ok_or(sqlx::Error::RowNotFound)
}

/// Writes only the submitted columns inside `BEGIN IMMEDIATE`, so two
/// concurrent edits to different fields cannot overwrite each other.
pub(crate) async fn update(
    pool: &SqlitePool,
    id: i64,
    changes: ModelChanges<'_>,
    now_ms: i64,
) -> Result<Option<ModelRow>, sqlx::Error> {
    if changes.is_empty() {
        return get(pool, id).await;
    }
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;

    let mut query = QueryBuilder::<Sqlite>::new("UPDATE models SET ");
    let mut fields = query.separated(", ");
    if let Some(value) = changes.logical_model_id {
        fields
            .push("logical_model_id = ")
            .push_bind_unseparated(value);
    }
    if let Some(value) = changes.display_name {
        fields.push("display_name = ").push_bind_unseparated(value);
    }
    if let Some(value) = changes.description {
        fields.push("description = ").push_bind_unseparated(value);
    }
    if let Some(value) = changes.vendor {
        fields.push("vendor = ").push_bind_unseparated(value);
    }
    if let Some(value) = changes.icon {
        fields.push("icon = ").push_bind_unseparated(value);
    }
    if let Some(value) = changes.enabled {
        fields.push("enabled = ").push_bind_unseparated(value);
    }
    if let Some(value) = changes.input_price_units_per_mtok {
        fields
            .push("input_price_units_per_mtok = ")
            .push_bind_unseparated(value);
    }
    if let Some(value) = changes.output_price_units_per_mtok {
        fields
            .push("output_price_units_per_mtok = ")
            .push_bind_unseparated(value);
    }
    if let Some(value) = changes.cache_write_price_units_per_mtok {
        fields
            .push("cache_write_price_units_per_mtok = ")
            .push_bind_unseparated(value);
    }
    if let Some(value) = changes.cache_read_price_units_per_mtok {
        fields
            .push("cache_read_price_units_per_mtok = ")
            .push_bind_unseparated(value);
    }
    if let Some(value) = changes.image_price_units_per_mtok {
        fields
            .push("image_price_units_per_mtok = ")
            .push_bind_unseparated(value);
    }
    // An out-of-order write must not drag the timestamp backwards.
    fields
        .push("updated_at_ms = MAX(updated_at_ms, ")
        .push_bind_unseparated(now_ms)
        .push_unseparated(")");
    query.push(" WHERE id = ").push_bind(id);

    let result = query.build().execute(&mut *transaction).await?;
    if result.rows_affected() == 0 {
        transaction.rollback().await?;
        return Ok(None);
    }
    let row = sqlx::query_as::<_, ModelRow>(&format!("SELECT {COLUMNS} FROM models WHERE id = ?"))
        .bind(id)
        .fetch_one(&mut *transaction)
        .await?;
    transaction.commit().await?;
    Ok(Some(row))
}

/// Physical removal is safe: nothing references `models.id`, and dropping the
/// row is exactly how an operator restores unconfigured default behaviour.
pub(crate) async fn hard_delete(pool: &SqlitePool, id: i64) -> Result<bool, sqlx::Error> {
    let result = sqlx::query("DELETE FROM models WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(result.rows_affected() != 0)
}

#[cfg(test)]
mod tests {
    use tempfile::TempDir;

    use crate::store::Stores;

    use super::{ModelChanges, NewModel, Pricing, create, get, hard_delete, list_all, update};

    fn seed(logical_model_id: &str) -> NewModel<'_> {
        NewModel {
            logical_model_id,
            display_name: "",
            description: "",
            vendor: "",
            icon: "",
            enabled: true,
            pricing: Pricing::default(),
        }
    }

    #[tokio::test]
    async fn partial_updates_leave_other_columns_and_never_rewind_updated_at() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let model = create(
            &stores.control,
            NewModel {
                display_name: "Claude Sonnet",
                vendor: "anthropic",
                pricing: Pricing {
                    input: 3_000_000,
                    output: 15_000_000,
                    cache_write: 3_750_000,
                    cache_read: 300_000,
                    image: 0,
                },
                ..seed("claude-sonnet-4-6")
            },
            100,
        )
        .await
        .unwrap();

        let renamed = update(
            &stores.control,
            model.id,
            ModelChanges {
                display_name: Some("Claude Sonnet 4.6"),
                ..ModelChanges::default()
            },
            300,
        )
        .await
        .unwrap()
        .unwrap();
        assert_eq!(renamed.display_name, "Claude Sonnet 4.6");
        assert_eq!(renamed.vendor, "anthropic");
        assert_eq!(renamed.input_price_units_per_mtok, 3_000_000);
        assert_eq!(renamed.cache_read_price_units_per_mtok, 300_000);
        assert_eq!(renamed.updated_at_ms, 300);

        let stale = update(
            &stores.control,
            model.id,
            ModelChanges {
                enabled: Some(false),
                ..ModelChanges::default()
            },
            200,
        )
        .await
        .unwrap()
        .unwrap();
        assert!(!stale.enabled);
        assert_eq!(stale.display_name, "Claude Sonnet 4.6");
        assert_eq!(stale.updated_at_ms, 300);
        stores.close().await;
    }

    #[tokio::test]
    async fn hard_delete_frees_the_logical_id_without_reusing_the_row_id() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let first = create(&stores.control, seed("gpt-5"), 100).await.unwrap();

        let duplicate = create(&stores.control, seed("gpt-5"), 100).await;
        assert!(
            duplicate.is_err_and(|error| error
                .as_database_error()
                .is_some_and(|inner| inner.is_unique_violation())),
            "an active logical model ID must be unique"
        );

        assert!(hard_delete(&stores.control, first.id).await.unwrap());
        assert!(!hard_delete(&stores.control, first.id).await.unwrap());
        assert!(get(&stores.control, first.id).await.unwrap().is_none());

        let reborn = create(&stores.control, seed("gpt-5"), 200).await.unwrap();
        assert_ne!(
            reborn.id, first.id,
            "AUTOINCREMENT must not hand a retired id to a new model"
        );
        assert_eq!(list_all(&stores.control).await.unwrap().len(), 1);
        stores.close().await;
    }

    #[tokio::test]
    async fn updating_a_missing_model_reports_absence_rather_than_creating_one() {
        let temp = TempDir::new().unwrap();
        let stores = Stores::open(temp.path()).await.unwrap();
        let missing = update(
            &stores.control,
            4_242,
            ModelChanges {
                enabled: Some(false),
                ..ModelChanges::default()
            },
            100,
        )
        .await
        .unwrap();
        assert!(missing.is_none());
        assert!(list_all(&stores.control).await.unwrap().is_empty());
        stores.close().await;
    }
}
