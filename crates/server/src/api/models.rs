use axum::{
    extract::{Extension, Json, Path, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::{Deserialize, Serialize};

use crate::{
    api::{
        FieldIssues, MAX_DESCRIPTION_BYTES, MAX_MODEL_ID_BYTES, MAX_NAME_BYTES, OptionalField,
        auth::now_ms, default_enabled, forbidden_error, json_rejection, reject_null,
        require_positive_id, session::Authenticated, validation,
    },
    error::{ApiError, FieldIssue, RequestId},
    state::AppState,
    store::models::{self, ModelChanges, ModelRow, NewModel, Pricing},
};

const MAX_VENDOR_BYTES: usize = 64;
const MAX_ICON_BYTES: usize = 512;

/// Currency per 1,000,000 tokens, as the operator edits it.
const MAX_PRICE_PER_MTOK: f64 = 1_000_000.0;

/// One stored cost unit is 1e-6 currency, matching `users.cost_limit_units`.
const PRICE_UNIT_SCALE: f64 = 1_000_000.0;

/// The REST boundary speaks the currency rate an operator reads off a pricing
/// page; storage keeps fixed-point cost units. Quantizing here rather than in a
/// client means every caller lands on the same integer.
pub(crate) fn price_to_units(value: f64) -> Result<i64, &'static str> {
    if !value.is_finite() || !(0.0..=MAX_PRICE_PER_MTOK).contains(&value) {
        return Err("must be between 0 and 1000000");
    }
    let scaled = value * PRICE_UNIT_SCALE;
    let rounded = scaled.round();
    // The tolerance tracks magnitude because f64 spacing near 1e12 is far
    // coarser than near 1e0, and a fixed epsilon would reject legitimate
    // six-decimal values at the top of the range.
    let tolerance = (scaled.abs() * f64::EPSILON).max(1e-6) * 8.0;
    if (scaled - rounded).abs() > tolerance {
        return Err("must have at most six decimal places");
    }
    Ok(rounded as i64)
}

fn units_to_price(units: i64) -> f64 {
    units as f64 / PRICE_UNIT_SCALE
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct CreateModel {
    logical_model_id: String,
    #[serde(default)]
    display_name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    vendor: String,
    #[serde(default)]
    icon: String,
    #[serde(default = "default_enabled")]
    enabled: bool,
    #[serde(default)]
    input_price_per_mtok: f64,
    #[serde(default)]
    output_price_per_mtok: f64,
    #[serde(default)]
    cache_write_price_per_mtok: f64,
    #[serde(default)]
    cache_read_price_per_mtok: f64,
    #[serde(default)]
    image_price_per_mtok: f64,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PatchModel {
    #[serde(default)]
    logical_model_id: OptionalField<String>,
    #[serde(default)]
    display_name: OptionalField<String>,
    #[serde(default)]
    description: OptionalField<String>,
    #[serde(default)]
    vendor: OptionalField<String>,
    #[serde(default)]
    icon: OptionalField<String>,
    #[serde(default)]
    enabled: OptionalField<bool>,
    #[serde(default)]
    input_price_per_mtok: OptionalField<f64>,
    #[serde(default)]
    output_price_per_mtok: OptionalField<f64>,
    #[serde(default)]
    cache_write_price_per_mtok: OptionalField<f64>,
    #[serde(default)]
    cache_read_price_per_mtok: OptionalField<f64>,
    #[serde(default)]
    image_price_per_mtok: OptionalField<f64>,
}

#[derive(Debug, Serialize)]
pub(crate) struct ModelResponse {
    id: i64,
    logical_model_id: String,
    display_name: String,
    description: String,
    vendor: String,
    icon: String,
    enabled: bool,
    input_price_per_mtok: f64,
    output_price_per_mtok: f64,
    cache_write_price_per_mtok: f64,
    cache_read_price_per_mtok: f64,
    image_price_per_mtok: f64,
    created_at_ms: i64,
    updated_at_ms: i64,
}

#[derive(Serialize)]
pub(crate) struct ModelCollection {
    items: Vec<ModelResponse>,
}

pub(crate) async fn list(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
) -> Response {
    if !authenticated.actor.role.can_manage_models() {
        return forbidden_error(request_id).into_response();
    }
    match models::list_all(&state.stores.control).await {
        Ok(rows) => Json(ModelCollection {
            items: rows.into_iter().map(ModelResponse::from).collect(),
        })
        .into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

pub(crate) async fn get(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Response {
    if !authenticated.actor.role.can_manage_models() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match models::get(&state.stores.control, id).await {
        Ok(Some(row)) => Json(ModelResponse::from(row)).into_response(),
        Ok(None) => ApiError::not_found(request_id).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

pub(crate) async fn create(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    payload: Result<Json<CreateModel>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !authenticated.actor.role.can_manage_models() {
        return forbidden_error(request_id).into_response();
    }
    let Json(mut request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    request.logical_model_id = request.logical_model_id.trim().to_owned();
    request.display_name = request.display_name.trim().to_owned();
    request.vendor = request.vendor.trim().to_owned();
    request.icon = request.icon.trim().to_owned();

    let mut fields = validate_logical_model_id(&request.logical_model_id);
    fields.extend(validate_metadata(
        &request.display_name,
        &request.description,
        &request.vendor,
        &request.icon,
    ));
    for (pointer, value) in create_prices(&request) {
        validate_price(&mut fields, pointer, value);
    }
    if !fields.is_empty() {
        return validation(request_id, fields);
    }

    match models::create(
        &state.stores.control,
        NewModel {
            logical_model_id: &request.logical_model_id,
            display_name: &request.display_name,
            description: &request.description,
            vendor: &request.vendor,
            icon: &request.icon,
            enabled: request.enabled,
            pricing: Pricing {
                input: quantized(request.input_price_per_mtok),
                output: quantized(request.output_price_per_mtok),
                cache_write: quantized(request.cache_write_price_per_mtok),
                cache_read: quantized(request.cache_read_price_per_mtok),
                image: quantized(request.image_price_per_mtok),
            },
        },
        now_ms(),
    )
    .await
    {
        Ok(row) => (StatusCode::CREATED, Json(ModelResponse::from(row))).into_response(),
        Err(error) => write_error(error, request_id),
    }
}

pub(crate) async fn patch(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
    payload: Result<Json<PatchModel>, axum::extract::rejection::JsonRejection>,
) -> Response {
    if !authenticated.actor.role.can_manage_models() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    let Json(request) = match payload {
        Ok(payload) => payload,
        Err(rejection) => return json_rejection(rejection, request_id),
    };
    let logical_model_id = trimmed(&request.logical_model_id);
    let display_name = trimmed(&request.display_name);
    let vendor = trimmed(&request.vendor);
    let icon = trimmed(&request.icon);

    let fields = validate_patch_shape(
        &request,
        logical_model_id.as_deref(),
        display_name.as_deref(),
        vendor.as_deref(),
        icon.as_deref(),
    );
    if !fields.is_empty() {
        return validation(request_id, fields);
    }

    match models::update(
        &state.stores.control,
        id,
        ModelChanges {
            logical_model_id: logical_model_id.as_deref(),
            display_name: display_name.as_deref(),
            description: request.description.value().map(String::as_str),
            vendor: vendor.as_deref(),
            icon: icon.as_deref(),
            enabled: request.enabled.into_value(),
            input_price_units_per_mtok: patched_units(request.input_price_per_mtok),
            output_price_units_per_mtok: patched_units(request.output_price_per_mtok),
            cache_write_price_units_per_mtok: patched_units(request.cache_write_price_per_mtok),
            cache_read_price_units_per_mtok: patched_units(request.cache_read_price_per_mtok),
            image_price_units_per_mtok: patched_units(request.image_price_per_mtok),
        },
        now_ms(),
    )
    .await
    {
        Ok(Some(row)) => Json(ModelResponse::from(row)).into_response(),
        Ok(None) => ApiError::not_found(request_id).into_response(),
        Err(error) => write_error(error, request_id),
    }
}

pub(crate) async fn delete(
    State(state): State<AppState>,
    Extension(request_id): Extension<RequestId>,
    authenticated: Authenticated,
    Path(id): Path<i64>,
) -> Response {
    if !authenticated.actor.role.can_manage_models() {
        return forbidden_error(request_id).into_response();
    }
    let id = match require_positive_id(id, request_id) {
        Ok(id) => id,
        Err(error) => return error.into_response(),
    };
    match models::hard_delete(&state.stores.control, id).await {
        Ok(true) => StatusCode::NO_CONTENT.into_response(),
        Ok(false) => ApiError::not_found(request_id).into_response(),
        Err(error) => ApiError::database(error, request_id).into_response(),
    }
}

impl From<ModelRow> for ModelResponse {
    fn from(row: ModelRow) -> Self {
        Self {
            id: row.id,
            logical_model_id: row.logical_model_id,
            display_name: row.display_name,
            description: row.description,
            vendor: row.vendor,
            icon: row.icon,
            enabled: row.enabled,
            input_price_per_mtok: units_to_price(row.input_price_units_per_mtok),
            output_price_per_mtok: units_to_price(row.output_price_units_per_mtok),
            cache_write_price_per_mtok: units_to_price(row.cache_write_price_units_per_mtok),
            cache_read_price_per_mtok: units_to_price(row.cache_read_price_units_per_mtok),
            image_price_per_mtok: units_to_price(row.image_price_units_per_mtok),
            created_at_ms: row.created_at_ms,
            updated_at_ms: row.updated_at_ms,
        }
    }
}

/// Only reachable after `validate_price` accepted the same value.
fn quantized(value: f64) -> i64 {
    price_to_units(value).expect("price was validated above")
}

fn patched_units(field: OptionalField<f64>) -> Option<i64> {
    field.into_value().map(quantized)
}

fn trimmed(field: &OptionalField<String>) -> Option<String> {
    field.value().map(|value| value.trim().to_owned())
}

fn create_prices(request: &CreateModel) -> [(&'static str, f64); 5] {
    [
        ("/input_price_per_mtok", request.input_price_per_mtok),
        ("/output_price_per_mtok", request.output_price_per_mtok),
        (
            "/cache_write_price_per_mtok",
            request.cache_write_price_per_mtok,
        ),
        (
            "/cache_read_price_per_mtok",
            request.cache_read_price_per_mtok,
        ),
        ("/image_price_per_mtok", request.image_price_per_mtok),
    ]
}

fn patch_prices(request: &PatchModel) -> [(&'static str, &OptionalField<f64>); 5] {
    [
        ("/input_price_per_mtok", &request.input_price_per_mtok),
        ("/output_price_per_mtok", &request.output_price_per_mtok),
        (
            "/cache_write_price_per_mtok",
            &request.cache_write_price_per_mtok,
        ),
        (
            "/cache_read_price_per_mtok",
            &request.cache_read_price_per_mtok,
        ),
        ("/image_price_per_mtok", &request.image_price_per_mtok),
    ]
}

fn validate_patch_shape(
    request: &PatchModel,
    logical_model_id: Option<&str>,
    display_name: Option<&str>,
    vendor: Option<&str>,
    icon: Option<&str>,
) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if request_is_empty(request) {
        fields.insert(
            "/body".to_owned(),
            FieldIssue::new("required", "must submit at least one field"),
        );
    }
    reject_null(&mut fields, "/logical_model_id", &request.logical_model_id);
    reject_null(&mut fields, "/display_name", &request.display_name);
    reject_null(&mut fields, "/description", &request.description);
    reject_null(&mut fields, "/vendor", &request.vendor);
    reject_null(&mut fields, "/icon", &request.icon);
    reject_null(&mut fields, "/enabled", &request.enabled);
    for (pointer, field) in patch_prices(request) {
        reject_null(&mut fields, pointer, field);
        if let Some(value) = field.value() {
            validate_price(&mut fields, pointer, *value);
        }
    }
    if let Some(value) = logical_model_id {
        fields.extend(validate_logical_model_id(value));
    }
    if let Some(value) = display_name {
        fields.extend(validate_display_name(value));
    }
    if let Some(value) = request.description.value() {
        fields.extend(validate_description(value));
    }
    if let Some(value) = vendor {
        fields.extend(validate_vendor(value));
    }
    if let Some(value) = icon {
        fields.extend(validate_icon(value));
    }
    fields
}

fn request_is_empty(request: &PatchModel) -> bool {
    request.logical_model_id.is_missing()
        && request.display_name.is_missing()
        && request.description.is_missing()
        && request.vendor.is_missing()
        && request.icon.is_missing()
        && request.enabled.is_missing()
        && patch_prices(request)
            .iter()
            .all(|(_, field)| field.is_missing())
}

fn validate_metadata(
    display_name: &str,
    description: &str,
    vendor: &str,
    icon: &str,
) -> FieldIssues {
    let mut fields = validate_display_name(display_name);
    fields.extend(validate_description(description));
    fields.extend(validate_vendor(vendor));
    fields.extend(validate_icon(icon));
    fields
}

fn validate_logical_model_id(value: &str) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if value.is_empty() {
        fields.insert(
            "/logical_model_id".to_owned(),
            FieldIssue::new("required", "must not be empty"),
        );
    } else if value.len() > MAX_MODEL_ID_BYTES {
        fields.insert(
            "/logical_model_id".to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    fields
}

fn validate_display_name(value: &str) -> FieldIssues {
    bounded("/display_name", value, MAX_NAME_BYTES)
}

fn validate_description(value: &str) -> FieldIssues {
    bounded("/description", value, MAX_DESCRIPTION_BYTES)
}

fn validate_vendor(value: &str) -> FieldIssues {
    bounded("/vendor", value, MAX_VENDOR_BYTES)
}

fn validate_icon(value: &str) -> FieldIssues {
    bounded("/icon", value, MAX_ICON_BYTES)
}

/// Metadata is optional, so an empty value is legitimate and only the ceiling
/// is enforced.
fn bounded(pointer: &str, value: &str, limit: usize) -> FieldIssues {
    let mut fields = FieldIssues::new();
    if value.len() > limit {
        fields.insert(
            pointer.to_owned(),
            FieldIssue::new("too_long", "is too long"),
        );
    }
    fields
}

fn validate_price(fields: &mut FieldIssues, pointer: &str, value: f64) {
    let Err(message) = price_to_units(value) else {
        return;
    };
    let code = if !value.is_finite() || value > MAX_PRICE_PER_MTOK {
        "out_of_range"
    } else if value < 0.0 {
        "must_be_non_negative"
    } else {
        "invalid"
    };
    fields.insert(pointer.to_owned(), FieldIssue::new(code, message));
}

fn write_error(error: sqlx::Error, request_id: RequestId) -> Response {
    if error
        .as_database_error()
        .is_some_and(|database_error| database_error.is_unique_violation())
    {
        let mut fields = FieldIssues::new();
        fields.insert(
            "/logical_model_id".to_owned(),
            FieldIssue::new("conflict", "is already configured"),
        );
        return ApiError::new(
            StatusCode::CONFLICT,
            "model_conflict",
            "another model already configures this logical model ID",
            request_id,
        )
        .with_fields(fields)
        .into_response();
    }
    ApiError::database(error, request_id).into_response()
}

#[cfg(test)]
mod tests {
    use super::price_to_units;

    #[test]
    fn prices_quantize_to_six_decimal_cost_units() {
        assert_eq!(price_to_units(0.0), Ok(0));
        assert_eq!(price_to_units(3.0), Ok(3_000_000));
        assert_eq!(price_to_units(0.075), Ok(75_000));
        assert_eq!(price_to_units(0.000_001), Ok(1));
        assert_eq!(price_to_units(1_000_000.0), Ok(1_000_000_000_000));
    }

    #[test]
    fn six_decimals_survive_at_the_top_of_the_range() {
        // A fixed epsilon on the scaled value would reject this, because f64
        // spacing near 1e12 is coarser than the tolerance it would use.
        assert_eq!(price_to_units(999_999.999_999), Ok(999_999_999_999));
        assert_eq!(price_to_units(123_456.654_321), Ok(123_456_654_321));
    }

    #[test]
    fn prices_reject_out_of_range_and_unstorable_precision() {
        assert!(price_to_units(-0.000_001).is_err());
        assert!(price_to_units(1_000_000.000_001).is_err());
        assert!(price_to_units(f64::NAN).is_err());
        assert!(price_to_units(f64::INFINITY).is_err());
        // Silently rounding a nonzero rate down to free would be worse than
        // refusing it.
        assert!(price_to_units(0.000_000_1).is_err());
    }
}

