import * as solidI18n from "@solid-primitives/i18n";

export type SupportedLocale = "zh-CN" | "en-US";
export type LocalePreference = "auto" | SupportedLocale;
export type Messages = Record<string, string>;
export type TemplateValues = Record<string, string | number | boolean>;

export function normalizeLocaleTag(value: string): SupportedLocale | undefined {
    const lower = value.toLowerCase();
    if (lower === "zh-cn" || lower.startsWith("zh-")) return "zh-CN";
    if (lower === "en-us" || lower.startsWith("en-")) return "en-US";
    return undefined;
}

export function resolveLocale(
    preference: LocalePreference,
    languages: readonly string[],
): SupportedLocale {
    if (preference !== "auto") return preference;
    for (const language of languages) {
        const normalized = normalizeLocaleTag(language);
        if (normalized) return normalized;
    }
    return "en-US";
}

export function interpolate(template: string, values?: TemplateValues): string {
    return solidI18n.resolveTemplate(template, values ?? {});
}

export function translate(
    current: Messages,
    fallback: Messages,
    key: string,
    values?: TemplateValues,
): string {
    const template = current[key] ?? fallback[key] ?? key;
    return interpolate(template, values);
}

export function formatNumber(value: number, locale: SupportedLocale): string {
    return new Intl.NumberFormat(locale).format(value);
}

export function formatInteger(value: number, locale: SupportedLocale): string {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(
        value,
    );
}

export function formatMultiplier(
    value: number | null | undefined,
    locale: SupportedLocale,
): string {
    if (value === null || value === undefined) return "";
    return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}x`;
}

export function formatCurrency(
    value: number,
    locale: SupportedLocale,
    currency = "USD",
): string {
    return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
    }).format(value);
}

/**
 * The bare amount of a unit rate. The currency and the "per million tokens"
 * part are left to the caller's label, so a rate reads as one uninterrupted
 * token instead of having Intl place a currency symbol mid-string. Two fraction
 * digits are enough for a spend total but not for a rate: a cache read can cost
 * a small fraction of a cent.
 */
export function formatPriceAmount(
    value: number,
    locale: SupportedLocale,
): string {
    return new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
    }).format(value);
}

export function formatDateTime(
    value: number | Date,
    locale: SupportedLocale,
): string {
    return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(value);
}
