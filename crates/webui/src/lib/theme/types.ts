export type Appearance = "system" | "light" | "dark";
export type ResolvedAppearance = "light" | "dark";
export type FontFamily = string;
export const DEFAULT_FONT_FAMILY =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export interface ThemePreference {
    version: 2;
    appearance: Appearance;
    /** Null keeps the exact neutral palette. A number enables the accent hue. */
    hue: number | null;
    radius: number;
    font: FontFamily;
}

export const DEFAULT_THEME: ThemePreference = {
    version: 2,
    appearance: "system",
    hue: null,
    radius: 10,
    font: "",
};

export function wrapHue(value: number): number {
    if (!Number.isFinite(value)) return 0;
    const wrapped = value % 360;
    return wrapped < 0 ? wrapped + 360 : wrapped;
}

export function clampRadius(value: number): number {
    if (!Number.isFinite(value)) return DEFAULT_THEME.radius;
    return Math.min(16, Math.max(0, Math.round(value)));
}

const FONT_MAX_LENGTH = 256;

export function normalizeFontFamily(value: unknown): FontFamily {
    if (typeof value !== "string") return DEFAULT_THEME.font;
    if (!value.trim() || value.length > FONT_MAX_LENGTH)
        return DEFAULT_THEME.font;
    if (
        Array.from(value).some((character) => {
            const code = character.charCodeAt(0);
            return code < 32 || code === 127;
        }) ||
        /[;{}<>]/.test(value)
    ) {
        return DEFAULT_THEME.font;
    }
    return value;
}

export function normalizeThemePreference(value: unknown): ThemePreference {
    if (!value || typeof value !== "object") return { ...DEFAULT_THEME };
    const candidate = value as Partial<ThemePreference>;
    const appearance: Appearance =
        candidate.appearance === "light" ||
        candidate.appearance === "dark" ||
        candidate.appearance === "system"
            ? candidate.appearance
            : DEFAULT_THEME.appearance;
    const currentVersion = candidate.version === 2;
    const hue = !currentVersion
        ? null
        : candidate.hue === null
          ? null
          : typeof candidate.hue === "number" && Number.isFinite(candidate.hue)
            ? wrapHue(candidate.hue)
            : DEFAULT_THEME.hue;

    return {
        version: 2,
        appearance,
        hue,
        radius:
            typeof candidate.radius === "number"
                ? clampRadius(candidate.radius)
                : DEFAULT_THEME.radius,
        font: currentVersion
            ? normalizeFontFamily(candidate.font)
            : DEFAULT_THEME.font,
    };
}

export function resolveAppearance(
    appearance: Appearance,
    systemDark: boolean,
): ResolvedAppearance {
    if (appearance === "system") return systemDark ? "dark" : "light";
    return appearance;
}
