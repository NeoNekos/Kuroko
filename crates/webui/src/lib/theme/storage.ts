import { type AccentRole, accentChroma } from "./gamut";
import {
    DEFAULT_FONT_FAMILY,
    DEFAULT_THEME,
    normalizeThemePreference,
    type ThemePreference,
} from "./types";

export const THEME_STORAGE_KEY = "kuroko.theme";

const ACCENT_ROLES: readonly AccentRole[] = ["primary", "ring", "link"];

export function readThemePreference(storage?: Storage): ThemePreference {
    const source =
        storage ??
        (typeof window === "undefined" ? undefined : window.localStorage);
    if (!source) return { ...DEFAULT_THEME };
    try {
        const raw = source.getItem(THEME_STORAGE_KEY);
        return raw
            ? normalizeThemePreference(JSON.parse(raw))
            : { ...DEFAULT_THEME };
    } catch {
        return { ...DEFAULT_THEME };
    }
}

export function writeThemePreference(
    preference: ThemePreference,
    storage?: Storage,
): void {
    const target =
        storage ??
        (typeof window === "undefined" ? undefined : window.localStorage);
    if (!target) return;
    target.setItem(THEME_STORAGE_KEY, JSON.stringify(preference));
}

export function applyThemePreference(
    root: HTMLElement,
    preference: ThemePreference,
    resolvedAppearance: "light" | "dark",
): void {
    root.classList.toggle("dark", resolvedAppearance === "dark");
    root.dataset.appearance = preference.appearance;
    root.dataset.font = preference.font ? "custom" : "default";
    root.dataset.theme = "kuroko";

    root.dataset.hue = preference.hue === null ? "off" : "on";
    root.style.setProperty("--theme-hue", String(preference.hue ?? 0));
    if (preference.hue === null) {
        for (const role of ACCENT_ROLES) {
            root.style.removeProperty(`--tint-${role}`);
        }
    } else {
        const chroma = accentChroma(resolvedAppearance, preference.hue);
        for (const role of ACCENT_ROLES) {
            root.style.setProperty(`--tint-${role}`, chroma[role].toFixed(4));
        }
    }
    root.style.setProperty("--theme-radius", `${preference.radius}px`);
    root.style.setProperty("--font-ui", preference.font || DEFAULT_FONT_FAMILY);
    root.style.colorScheme = resolvedAppearance;
}
