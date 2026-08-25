import * as solidI18n from "@solid-primitives/i18n";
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
import { type Dictionary, enUS } from "./dictionaries/en-US";
import { zhCN } from "./dictionaries/zh-CN";
import {
    type LocalePreference,
    resolveLocale,
    type SupportedLocale,
    type TemplateValues,
    translate,
} from "./format";

const LOCALE_STORAGE_KEY = "kuroko.locale";
const dictionaries: Record<SupportedLocale, Partial<Dictionary>> = {
    "en-US": enUS,
    "zh-CN": zhCN,
};

interface I18nController {
    preference: () => LocalePreference;
    locale: () => SupportedLocale;
    setPreference: (value: LocalePreference) => void;
    t: (key: string, values?: TemplateValues) => string;
}

const I18nContext = createContext<I18nController>();

function readPreference(): LocalePreference {
    if (typeof window === "undefined") return "auto";
    const value = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return value === "zh-CN" || value === "en-US" ? value : "auto";
}

function browserLanguages(): readonly string[] {
    return typeof navigator === "undefined" ? ["en-US"] : navigator.languages;
}

export function I18nProvider(props: ParentProps) {
    const [preference, setPreference] = createSignal<LocalePreference>(
        readPreference(),
    );
    const [languages, setLanguages] = createSignal(browserLanguages());
    const locale = createMemo(() => resolveLocale(preference(), languages()));
    const current = createMemo(() => dictionaries[locale()]);
    const fallback = enUS as Dictionary;
    const flatCurrent = createMemo(() => solidI18n.flatten(current()));
    const flatFallback = solidI18n.flatten(fallback);

    const controller: I18nController = {
        preference,
        locale,
        setPreference: (value) => setPreference(value),
        t: (key, values) => translate(flatCurrent(), flatFallback, key, values),
    };

    createEffect(() => {
        const value = preference();
        if (typeof window !== "undefined")
            window.localStorage.setItem(LOCALE_STORAGE_KEY, value);
        if (typeof document !== "undefined")
            document.documentElement.lang = locale();
    });

    onMount(() => {
        const onStorage = (event: StorageEvent) => {
            if (event.key !== LOCALE_STORAGE_KEY) return;
            setPreference(readPreference());
        };
        window.addEventListener("storage", onStorage);
        const onLanguageChange = () => setLanguages(browserLanguages());
        window.addEventListener("languagechange", onLanguageChange);
        onCleanup(() => {
            window.removeEventListener("storage", onStorage);
            window.removeEventListener("languagechange", onLanguageChange);
        });
    });

    return (
        <I18nContext.Provider value={controller}>
            {props.children}
        </I18nContext.Provider>
    );
}

export function useI18n(): I18nController {
    const context = useContext(I18nContext);
    if (!context) throw new Error("useI18n must be used inside I18nProvider");
    return context;
}
