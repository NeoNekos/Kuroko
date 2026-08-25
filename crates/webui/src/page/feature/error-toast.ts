import { showToast } from "@/components/toast";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { useI18n } from "@/lib/i18n";

/**
 * Stable top-level `code` values the API can return, mapped to translations.
 * Per the error contract the UI translates the code and falls back to the
 * server's English message — never by matching the message text.
 */
const titleKeys: Record<string, string> = {
    validation_failed: "errors.validationFailed",
    username_conflict: "errors.usernameConflict",
    root_invariant: "errors.rootInvariant",
    forbidden: "errors.forbidden",
    not_found: "errors.notFound",
    invalid_request: "errors.invalidRequest",
    method_not_allowed: "errors.invalidRequest",
    unsupported_media_type: "errors.invalidRequest",
    payload_too_large: "errors.payloadTooLarge",
    password_service_busy: "errors.serviceBusy",
    database_unavailable: "errors.serviceBusy",
    session_required: "errors.sessionExpired",
    session_invalid: "errors.sessionExpired",
    setup_required: "errors.setupRequired",
    setup_complete: "errors.setupComplete",
    invalid_credentials: "auth.invalidCredentials",
    internal_error: "errors.unknown",
    network_error: "errors.network",
};

/**
 * Surfaces an operation failure as a toast. Field-level issues stay attached to
 * their controls; `detail` carries only what had no control to attach to.
 */
export function showErrorToast(
    reason: unknown,
    i18n: ReturnType<typeof useI18n>,
    detail?: string,
): void {
    const fallback = i18n.t("errors.unknown");
    const error = isApiError(reason) ? reason : undefined;
    const key = error ? titleKeys[error.code] : undefined;
    const translated = key ? i18n.t(key) : undefined;
    const title =
        translated && translated !== key
            ? translated
            : errorMessage(reason, fallback);
    showToast({
        title,
        description: detail || undefined,
        tone: "error",
        closeLabel: i18n.t("common.close"),
    });
}
