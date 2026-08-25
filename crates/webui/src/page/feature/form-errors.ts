import type { ApiError } from "@/lib/api/errors";
import type { useI18n } from "@/lib/i18n";

export type FieldErrors = Record<string, string>;

const messageKeys: Record<string, string> = {
    required: "validation.required",
    too_short: "validation.tooShort",
    too_long: "validation.tooLong",
    invalid: "validation.invalid",
    out_of_range: "validation.invalid",
    conflict: "validation.conflict",
    must_be_non_negative: "validation.mustBeNonNegative",
    must_be_positive: "validation.mustBePositive",
    duplicate_items: "validation.duplicateItems",
    too_many_items: "validation.tooManyItems",
    references_missing_resources: "validation.referencesMissingResources",
};

function validationMessage(
    code: string,
    serverMessage: string,
    i18n: ReturnType<typeof useI18n>,
): string {
    const key = messageKeys[code];
    if (!key) return serverMessage;
    const translated = i18n.t(key);
    return translated === key ? serverMessage : translated;
}

function pointerField(pointer: string): string | undefined {
    if (!pointer.startsWith("/")) return undefined;
    return pointer.slice(1).replaceAll("~1", "/").replaceAll("~0", "~");
}

/**
 * Splits a server error into per-control messages plus whatever pointer the
 * calling form owns no control for. A toast is only warranted when something is
 * not attributable to a control — an error the user's input cannot explain.
 */
export function mapApiError(
    error: ApiError,
    i18n: ReturnType<typeof useI18n>,
    ownedFields: ReadonlySet<string>,
): { fields: FieldErrors; detail?: string; attributed: boolean } {
    const fields: FieldErrors = {};
    const unmatched: string[] = [];
    for (const [pointer, issue] of Object.entries(error.fields)) {
        const field = pointerField(pointer);
        const message = validationMessage(issue.code, issue.message, i18n);
        if (field && ownedFields.has(field)) {
            fields[field] = message;
        } else {
            unmatched.push(`${pointer}: ${message}`);
        }
    }
    return {
        fields,
        detail: unmatched.length > 0 ? unmatched.join(" ") : undefined,
        attributed: unmatched.length === 0 && Object.keys(fields).length > 0,
    };
}
