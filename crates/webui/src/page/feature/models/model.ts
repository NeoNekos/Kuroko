import type { Model } from "@/lib/api/models";

/**
 * The API speaks currency per million tokens; the server quantizes it into
 * fixed-point cost units, so a client only has to respect the same six-decimal
 * ceiling it enforces.
 */
export const MAX_UNIT_PRICE = 1_000_000;
const PRICE_QUANTUM = 1_000_000;

export function filterModels(models: Model[], query: string): Model[] {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return models;
    return models.filter((model) =>
        [model.logical_model_id, model.display_name, model.vendor].some(
            (value) => value.toLocaleLowerCase().includes(normalized),
        ),
    );
}

/** The display name is optional; the logical model ID always exists. */
export function modelLabel(model: Model): string {
    return model.display_name.trim() || model.logical_model_id;
}

/**
 * Empty means zero, so an operator can leave a dimension a model never bills
 * blank instead of typing a nought into all five fields. A half-typed value
 * such as `0.` also lands here, and `Number` reads it as `0`.
 */
export function parsePriceInput(raw: string): number {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    const value = Number(trimmed);
    return Number.isFinite(value) ? value : 0;
}

export function formatPriceInput(value: number): string {
    return value === 0 ? "" : String(value);
}

/**
 * Returns the validation code an input violates, or `undefined` when the server
 * will accept it. Excess precision is refused rather than rounded, because
 * silently turning a nonzero rate into a free one is worse than a rejection.
 */
export function priceIssue(
    raw: string,
): "mustBeNonNegative" | "invalid" | undefined {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const value = Number(trimmed);
    // The control is a text field so a partially typed value survives, which
    // means anything at all can arrive here.
    if (!Number.isFinite(value)) return "invalid";
    if (value < 0) return "mustBeNonNegative";
    if (value > MAX_UNIT_PRICE) return "invalid";
    const scaled = value * PRICE_QUANTUM;
    const tolerance = Math.max(Math.abs(scaled) * Number.EPSILON, 1e-6) * 8;
    return Math.abs(scaled - Math.round(scaled)) > tolerance
        ? "invalid"
        : undefined;
}
