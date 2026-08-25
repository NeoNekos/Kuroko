import {
    createContext,
    createEffect,
    createMemo,
    createSignal,
    onCleanup,
    onMount,
    type ParentProps,
    useContext,
} from "solid-js";
import {
    applyThemePreference,
    readThemePreference,
    THEME_STORAGE_KEY,
    writeThemePreference,
} from "./storage";
import {
    type Appearance,
    clampRadius,
    DEFAULT_THEME,
    type FontFamily,
    normalizeFontFamily,
    resolveAppearance,
    type ThemePreference,
    wrapHue,
} from "./types";

export interface ThemeController {
    preference: () => ThemePreference;
    resolvedAppearance: () => "light" | "dark";
    setAppearance: (value: Appearance) => void;
    setHue: (value: number | null) => void;
    setRadius: (value: number) => void;
    setFont: (value: FontFamily) => void;
    reset: () => void;
}

const ThemeContext = createContext<ThemeController>();

export function ThemeProvider(props: ParentProps) {
    const [preference, setPreference] = createSignal<ThemePreference>(
        readThemePreference(),
    );
    const [systemDark, setSystemDark] = createSignal(false);
    const resolvedAppearance = createMemo(() =>
        resolveAppearance(preference().appearance, systemDark()),
    );

    const update = (patch: Partial<ThemePreference>) =>
        setPreference((current) => ({ ...current, ...patch, version: 2 }));

    const controller: ThemeController = {
        preference,
        resolvedAppearance,
        setAppearance: (appearance) => update({ appearance }),
        setHue: (hue) => update({ hue: hue === null ? null : wrapHue(hue) }),
        setRadius: (radius) => update({ radius: clampRadius(radius) }),
        setFont: (font) => update({ font: normalizeFontFamily(font) }),
        reset: () => setPreference({ ...DEFAULT_THEME }),
    };

    createEffect(() => {
        const value = preference();
        writeThemePreference(value);
        if (typeof document !== "undefined") {
            applyThemePreference(
                document.documentElement,
                value,
                resolvedAppearance(),
            );
        }
    });

    onMount(() => {
        const media = window.matchMedia("(prefers-color-scheme: dark)");
        setSystemDark(media.matches);
        const onMediaChange = (event: MediaQueryListEvent) =>
            setSystemDark(event.matches);
        media.addEventListener("change", onMediaChange);
        const onStorage = (event: StorageEvent) => {
            if (event.key !== THEME_STORAGE_KEY) return;
            try {
                setPreference(readThemePreference());
            } catch {
                setPreference({ ...DEFAULT_THEME });
            }
        };
        window.addEventListener("storage", onStorage);
        onCleanup(() => {
            media.removeEventListener("change", onMediaChange);
            window.removeEventListener("storage", onStorage);
        });
    });

    return (
        <ThemeContext.Provider value={controller}>
            {props.children}
        </ThemeContext.Provider>
    );
}

export function useTheme(): ThemeController {
    const context = useContext(ThemeContext);
    if (!context) throw new Error("useTheme must be used inside ThemeProvider");

    return context;
}
