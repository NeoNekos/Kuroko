export const CONFIRMATIONS_STORAGE_KEY = "kuroko.confirmations";

export interface ConfirmationPreferences {
    version: 1;
    warnOnCreateDiscard: boolean;
}

const DEFAULT_CONFIRMATIONS: ConfirmationPreferences = {
    version: 1,
    warnOnCreateDiscard: true,
};

export function readConfirmationPreferences(
    storage?: Storage,
): ConfirmationPreferences {
    const source =
        storage ??
        (typeof window === "undefined" ? undefined : window.localStorage);
    if (!source) return { ...DEFAULT_CONFIRMATIONS };
    try {
        const raw = source.getItem(CONFIRMATIONS_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_CONFIRMATIONS };
        const value = JSON.parse(raw) as Partial<ConfirmationPreferences>;
        return {
            version: 1,
            warnOnCreateDiscard: value.warnOnCreateDiscard !== false,
        };
    } catch {
        return { ...DEFAULT_CONFIRMATIONS };
    }
}

export function writeConfirmationPreferences(
    value: ConfirmationPreferences,
    storage?: Storage,
): void {
    const target =
        storage ??
        (typeof window === "undefined" ? undefined : window.localStorage);
    target?.setItem(CONFIRMATIONS_STORAGE_KEY, JSON.stringify(value));
}

export function shouldWarnOnCreateDiscard(storage?: Storage): boolean {
    return readConfirmationPreferences(storage).warnOnCreateDiscard;
}

export function snapshotDraft(value: unknown): string {
    return JSON.stringify(value);
}
