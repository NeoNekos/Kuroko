export interface TablePreference {
    /** Hideable columns the user turned off even though they default to on. */
    hidden?: string[];
    /** Hideable columns the user turned on even though they default to off. */
    shown?: string[];
    pageSize?: number;
    sortId?: string;
    sortDirection?: "asc" | "desc";
}

interface StoredTablePreference extends TablePreference {
    version: 1;
}

export function tablePreferenceKey(id: string): string {
    return `kuroko.table.${id}`;
}

/**
 * Column choices are stored as deviations from each column's default rather
 * than as the visible set, so a column added in a later release still shows up
 * with its intended default for someone who already has a stored preference.
 */
export function readTablePreference(
    id: string,
    storage?: Storage,
): TablePreference {
    const source =
        storage ??
        (typeof window === "undefined" ? undefined : window.localStorage);
    if (!source) return {};
    try {
        const raw = source.getItem(tablePreferenceKey(id));
        if (!raw) return {};
        const value = JSON.parse(raw) as Partial<StoredTablePreference>;
        if (value.version !== 1) return {};
        return {
            hidden: stringList(value.hidden),
            shown: stringList(value.shown),
            pageSize:
                typeof value.pageSize === "number" &&
                Number.isInteger(value.pageSize) &&
                value.pageSize > 0
                    ? value.pageSize
                    : undefined,
            sortId:
                typeof value.sortId === "string" && value.sortId
                    ? value.sortId
                    : undefined,
            sortDirection:
                value.sortDirection === "desc"
                    ? "desc"
                    : value.sortDirection === "asc"
                      ? "asc"
                      : undefined,
        };
    } catch {
        return {};
    }
}

export function writeTablePreference(
    id: string,
    value: TablePreference,
    storage?: Storage,
): void {
    const target =
        storage ??
        (typeof window === "undefined" ? undefined : window.localStorage);
    if (!target) return;
    const stored: StoredTablePreference = { version: 1 };
    if (value.hidden?.length) stored.hidden = value.hidden;
    if (value.shown?.length) stored.shown = value.shown;
    if (value.pageSize !== undefined) stored.pageSize = value.pageSize;
    if (value.sortId !== undefined) {
        stored.sortId = value.sortId;
        stored.sortDirection = value.sortDirection ?? "asc";
    }
    try {
        // Nothing deviates from the defaults, so drop the record entirely rather
        // than pinning today's defaults into storage forever.
        if (Object.keys(stored).length === 1) {
            target.removeItem(tablePreferenceKey(id));
            return;
        }
        target.setItem(tablePreferenceKey(id), JSON.stringify(stored));
    } catch {
        // A full or blocked storage must not break the table.
    }
}

function stringList(value: unknown): string[] | undefined {
    if (!Array.isArray(value)) return undefined;
    const items = value.filter(
        (item): item is string => typeof item === "string" && item.length > 0,
    );
    return items.length > 0 ? items : undefined;
}
