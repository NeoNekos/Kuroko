import ArrowDown from "lucide-solid/icons/arrow-down";
import ArrowUp from "lucide-solid/icons/arrow-up";
import ChevronDown from "lucide-solid/icons/chevron-down";
import ChevronFirst from "lucide-solid/icons/chevron-first";
import ChevronLast from "lucide-solid/icons/chevron-last";
import ChevronLeft from "lucide-solid/icons/chevron-left";
import ChevronRight from "lucide-solid/icons/chevron-right";
import ChevronsUpDown from "lucide-solid/icons/chevrons-up-down";
import Columns3Cog from "lucide-solid/icons/columns-3-cog";
import Ellipsis from "lucide-solid/icons/ellipsis";
import EyeOff from "lucide-solid/icons/eye-off";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import type { Accessor, JSX } from "solid-js";
import {
    createContext,
    createEffect,
    createMemo,
    createSignal,
    For,
    Show,
    useContext,
} from "solid-js";
import { Button } from "@/components/button";
import * as Checkbox from "@/components/checkbox";
import * as Dialog from "@/components/dialog";
import * as Dropdown from "@/components/dropdown-menu";
import * as Select from "@/components/select";
import { Skeleton } from "@/components/skeleton";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableShell,
} from "@/components/table";
import * as TextField from "@/components/text-field";
import { cx } from "@/lib/cx";
import { useI18n } from "@/lib/i18n";
import {
    readTablePreference,
    type TablePreference,
    writeTablePreference,
} from "@/lib/table-preferences";

export type DataTableRowId = string | number;

export type DataTableColumn<T> = {
    id: string;
    header: JSX.Element | (() => JSX.Element);
    cell: (row: T) => JSX.Element;
    sortValue?: (row: T) => string | number | boolean | null;
    sortable?: boolean;
    hideable?: boolean;
    defaultVisible?: boolean;
    class?: string;
    headerClass?: string;
};

export type DataTableCellContext<T> = {
    row: T;
    column: DataTableColumn<T>;
};

type DataTableEntry<T, K extends DataTableRowId> = {
    id: K;
    key: string;
    row: T;
    selectable: boolean;
};

export type DataTableSelection<T, K extends DataTableRowId> = {
    ids: K[];
    rows: T[];
    count: number;
    clear: () => void;
};

export type DataTableController<T, K extends DataTableRowId> = {
    rows: Accessor<T[]>;
    columns: Accessor<DataTableColumn<T>[]>;
    visibleColumns: Accessor<DataTableColumn<T>[]>;
    pageRows: Accessor<T[]>;
    pageEntries: Accessor<DataTableEntry<T, K>[]>;
    page: Accessor<number>;
    pageCount: Accessor<number>;
    pageSize: Accessor<number>;
    setPage: (value: number) => void;
    setPageSize: (value: number) => void;
    sort: Accessor<{ id?: string; direction: "asc" | "desc" }>;
    setSort: (id: string, direction: "asc" | "desc") => void;
    resetSort: () => void;
    selection: Accessor<DataTableSelection<T, K>>;
    selected: (row: T) => boolean;
    canSelect: (row: T) => boolean;
    pageSelection: Accessor<{
        all: boolean;
        some: boolean;
        count: number;
        total: number;
    }>;
    toggleRow: (row: T, checked: boolean) => void;
    togglePage: (checked: boolean) => void;
    clearSelection: () => void;
    columnVisible: (id: string) => boolean;
    toggleColumn: (id: string, visible: boolean) => void;
    resetColumns: () => void;
};

export type CreateDataTableOptions<T, K extends DataTableRowId> = {
    rows: Accessor<readonly T[]>;
    rowKey: (row: T) => K;
    columns: Accessor<readonly DataTableColumn<T>[]>;
    canSelect?: (row: T) => boolean;
    initialPageSize?: number;
    /**
     * Identifies this table in localStorage. Column choices, rows per page and
     * sorting are remembered when set; page and selection never are, since they
     * belong to one visit rather than to the user's setup.
     */
    storageKey?: string;
};

export function createDataTable<T, K extends DataTableRowId>(
    options: CreateDataTableOptions<T, K>,
): DataTableController<T, K> {
    const stored = options.storageKey
        ? readTablePreference(options.storageKey)
        : {};
    const defaultPageSize = options.initialPageSize ?? 10;
    const [page, setPage] = createSignal(1);
    const [pageSize, setPageSizeSignal] = createSignal(
        stored.pageSize ?? defaultPageSize,
    );
    const [sort, setSortState] = createSignal<{
        id?: string;
        direction: "asc" | "desc";
    }>({
        id: stored.sortId,
        direction: stored.sortDirection ?? "asc",
    });
    const [selectedKeys, setSelectedKeys] = createSignal<Set<string>>(
        new Set(),
    );
    const [visibleIds, setVisibleIds] = createSignal<Set<string> | undefined>(
        restoreVisibleIds(options.columns(), stored),
    );

    const columns = createMemo(() => [...options.columns()]);
    const entries = createMemo<DataTableEntry<T, K>[]>(() =>
        options.rows().map((row) => {
            const id = options.rowKey(row);
            return {
                id,
                key: String(id),
                row,
                selectable: options.canSelect?.(row) ?? true,
            };
        }),
    );
    const sortedEntries = createMemo(() => {
        const currentSort = sort();
        if (!currentSort.id) return entries();
        const column = columns().find((item) => item.id === currentSort.id);
        if (!column?.sortable || !column.sortValue) return entries();
        return [...entries()].sort((left, right) => {
            const leftValue = column.sortValue?.(left.row) ?? null;
            const rightValue = column.sortValue?.(right.row) ?? null;
            if (leftValue === rightValue) return 0;
            if (leftValue === null) return 1;
            if (rightValue === null) return -1;
            const result = leftValue < rightValue ? -1 : 1;
            return currentSort.direction === "asc" ? result : -result;
        });
    });
    const pageCount = createMemo(() =>
        Math.max(1, Math.ceil(sortedEntries().length / pageSize())),
    );
    const currentPage = createMemo(() =>
        Math.min(Math.max(1, page()), pageCount()),
    );
    const pageEntries = createMemo(() => {
        const start = (currentPage() - 1) * pageSize();
        return sortedEntries().slice(start, start + pageSize());
    });
    const pageRows = createMemo(() => pageEntries().map((entry) => entry.row));
    const selection = createMemo<DataTableSelection<T, K>>(() => {
        const selected = selectedKeys();
        const selectedEntries = entries().filter(
            (entry) => entry.selectable && selected.has(entry.key),
        );
        return {
            ids: selectedEntries.map((entry) => entry.id),
            rows: selectedEntries.map((entry) => entry.row),
            count: selectedEntries.length,
            clear: () => setSelectedKeys(new Set()),
        };
    });
    const pageSelection = createMemo(() => {
        const rows = pageEntries().filter((entry) => entry.selectable);
        const count = rows.filter((entry) =>
            selectedKeys().has(entry.key),
        ).length;
        return {
            all: rows.length > 0 && count === rows.length,
            some: count > 0 && count < rows.length,
            count,
            total: rows.length,
        };
    });
    const visibleColumns = createMemo(() =>
        columns().filter((column) => {
            if (!column.hideable) return true;
            return (
                visibleIds()?.has(column.id) ?? column.defaultVisible !== false
            );
        }),
    );

    createEffect(() => {
        const available = new Set(
            entries()
                .filter((entry) => entry.selectable)
                .map((entry) => entry.key),
        );
        const current = selectedKeys();
        const next = new Set([...current].filter((key) => available.has(key)));
        if (next.size !== current.size) setSelectedKeys(next);
        if (page() !== currentPage()) setPage(currentPage());
    });

    const storageKey = options.storageKey;
    if (storageKey) {
        createEffect(() => {
            const currentSort = sort();
            const size = pageSize();
            writeTablePreference(storageKey, {
                ...columnOverrides(columns(), visibleIds()),
                pageSize: size === defaultPageSize ? undefined : size,
                sortId: currentSort.id,
                sortDirection: currentSort.direction,
            });
        });
    }

    const setPageSize = (value: number) => {
        setPageSizeSignal(value);
        setPage(1);
    };
    const setSort = (id: string, direction: "asc" | "desc") => {
        setSortState({ id, direction });
        setPage(1);
    };
    const resetSort = () => {
        setSortState({ id: undefined, direction: "asc" });
        setPage(1);
    };
    const toggleRow = (row: T, checked: boolean) => {
        if (!(options.canSelect?.(row) ?? true)) return;
        const key = String(options.rowKey(row));
        const next = new Set(selectedKeys());
        if (checked) next.add(key);
        else next.delete(key);
        setSelectedKeys(next);
    };
    const togglePage = (checked: boolean) => {
        const next = new Set(selectedKeys());
        for (const entry of pageEntries()) {
            if (!entry.selectable) continue;
            if (checked) next.add(entry.key);
            else next.delete(entry.key);
        }
        setSelectedKeys(next);
    };
    const columnVisible = (id: string) =>
        visibleColumns().some((column) => column.id === id);
    const toggleColumn = (id: string, visible: boolean) => {
        const column = columns().find((item) => item.id === id);
        if (!column?.hideable) return;
        const next = new Set(
            visibleIds() ??
                columns()
                    .filter((item) => item.defaultVisible !== false)
                    .map((item) => item.id),
        );
        if (visible) next.add(id);
        else next.delete(id);
        setVisibleIds(next);
    };

    return {
        rows: () => [...options.rows()],
        columns,
        visibleColumns,
        pageRows,
        pageEntries,
        page: currentPage,
        pageCount,
        pageSize,
        setPage: (value) => setPage(Math.min(Math.max(1, value), pageCount())),
        setPageSize,
        sort,
        setSort,
        resetSort,
        selection,
        selected: (row) => selectedKeys().has(String(options.rowKey(row))),
        canSelect: (row) => options.canSelect?.(row) ?? true,
        pageSelection,
        toggleRow,
        togglePage,
        clearSelection: () => setSelectedKeys(new Set()),
        columnVisible,
        toggleColumn,
        resetColumns: () => setVisibleIds(undefined),
    };
}

function columnDefaultsVisible<T>(column: DataTableColumn<T>): boolean {
    return column.defaultVisible !== false;
}

function restoreVisibleIds<T>(
    columns: readonly DataTableColumn<T>[],
    stored: TablePreference,
): Set<string> | undefined {
    const hidden = new Set(stored.hidden ?? []);
    const shown = new Set(stored.shown ?? []);
    if (hidden.size === 0 && shown.size === 0) return undefined;
    const ids = columns
        .filter((column) => {
            if (!column.hideable) return false;
            if (shown.has(column.id)) return true;
            if (hidden.has(column.id)) return false;
            return columnDefaultsVisible(column);
        })
        .map((column) => column.id);
    return new Set(ids);
}

function columnOverrides<T>(
    columns: readonly DataTableColumn<T>[],
    visibleIds: Set<string> | undefined,
): { hidden: string[]; shown: string[] } {
    const hidden: string[] = [];
    const shown: string[] = [];
    for (const column of columns) {
        if (!column.hideable) continue;
        const byDefault = columnDefaultsVisible(column);
        const visible = visibleIds?.has(column.id) ?? byDefault;
        if (visible === byDefault) continue;
        (visible ? shown : hidden).push(column.id);
    }
    return { hidden, shown };
}

type DataTableContextValue<T, K extends DataTableRowId> = DataTableController<
    T,
    K
>;
const DataTableContext =
    createContext<DataTableContextValue<unknown, DataTableRowId>>();

function useDataTable<T, K extends DataTableRowId>(): DataTableController<
    T,
    K
> {
    const table = useContext(DataTableContext);
    if (!table)
        throw new Error(
            "DataTable compound parts must be inside DataTable.Root",
        );
    return table as DataTableController<T, K>;
}

function renderHeader<T>(header: DataTableColumn<T>["header"]): JSX.Element {
    return typeof header === "function" ? header() : header;
}

export function DataTableRoot<T, K extends DataTableRowId>(props: {
    table: DataTableController<T, K>;
    children: JSX.Element;
    class?: string;
}) {
    return (
        <DataTableContext.Provider
            value={
                props.table as DataTableContextValue<unknown, DataTableRowId>
            }
        >
            <section
                class={cx("flex min-w-0 flex-col gap-3", props.class)}
                data-slot="data-table"
            >
                {props.children}
            </section>
        </DataTableContext.Provider>
    );
}

export function DataTableToolbar(props: {
    children?: JSX.Element;
    class?: string;
}) {
    return (
        <div
            class={cx("flex min-w-0 flex-wrap items-center gap-2", props.class)}
            data-slot="data-table-toolbar"
        >
            {props.children}
        </div>
    );
}

export function DataTableToolbarFilters(props: {
    children?: JSX.Element;
    class?: string;
}) {
    return (
        <div
            class={cx(
                "flex min-w-0 flex-[1_1_auto] flex-wrap items-center gap-2",
                props.class,
            )}
            data-slot="data-table-toolbar-filters"
        >
            {props.children}
        </div>
    );
}

export function DataTableToolbarSelection(props: {
    children?: JSX.Element;
    class?: string;
}) {
    const table = useDataTable<unknown, DataTableRowId>();
    const i18n = useI18n();
    return (
        <Show when={table.selection().count > 0}>
            <div
                class={cx(
                    "flex min-w-0 flex-[0_1_auto] flex-wrap items-center gap-2",
                    props.class,
                )}
                data-slot="data-table-toolbar-selection"
            >
                <span class="text-xs tabular-nums text-muted-foreground">
                    {i18n.t("dataTable.selected", {
                        count: table.selection().count,
                    })}
                </span>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={table.clearSelection}
                >
                    {i18n.t("common.clear")}
                </Button>
                {props.children}
            </div>
        </Show>
    );
}

export function DataTableToolbarActions(props: {
    children?: JSX.Element;
    class?: string;
}) {
    return (
        <div
            class={cx(
                "flex shrink-0 flex-wrap items-center gap-2",
                props.class,
            )}
            data-slot="data-table-toolbar-actions"
        >
            {props.children}
        </div>
    );
}

export function DataTableContent(props: {
    children: JSX.Element;
    error?: JSX.Element;
    empty?: boolean;
    noResults?: boolean;
    emptyView?: JSX.Element;
    noResultsView?: JSX.Element;
}) {
    return (
        <Show when={!props.error} fallback={props.error}>
            <Show
                when={!props.empty && !props.noResults}
                fallback={props.empty ? props.emptyView : props.noResultsView}
            >
                {props.children}
            </Show>
        </Show>
    );
}

export function DataTableTable<T, K extends DataTableRowId>(props: {
    class?: string;
    loading?: boolean;
    loadingRows?: number;
    emptyView?: JSX.Element;
    renderLoadingCell?: (
        column: DataTableColumn<T>,
        rowIndex: number,
    ) => JSX.Element;
}) {
    const table = useDataTable<T, K>();
    const i18n = useI18n();
    const loadingRows = () => Math.max(1, props.loadingRows ?? 5);
    return (
        <TableShell
            class="w-full"
            aria-busy={props.loading ? "true" : undefined}
        >
            <Table class={cx("min-w-[44rem] table-fixed", props.class)}>
                <TableHeader>
                    <TableRow>
                        <TableHead class="w-10 px-2">
                            <Checkbox.Root
                                checked={table.pageSelection().all}
                                indeterminate={table.pageSelection().some}
                                disabled={table.pageSelection().total === 0}
                                onChange={table.togglePage}
                                aria-label={i18n.t("dataTable.selectPage")}
                            >
                                <Checkbox.Control />
                            </Checkbox.Root>
                        </TableHead>
                        <For each={table.visibleColumns()}>
                            {(column) => (
                                <TableHead
                                    class={column.headerClass ?? column.class}
                                >
                                    <Show
                                        when={
                                            column.sortable && column.sortValue
                                        }
                                        fallback={renderHeader(column.header)}
                                    >
                                        <ColumnHeaderMenu column={column} />
                                    </Show>
                                </TableHead>
                            )}
                        </For>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <Show
                        when={!props.loading}
                        fallback={
                            <For each={Array.from({ length: loadingRows() })}>
                                {(_, rowIndex) => (
                                    <TableRow class="pointer-events-none hover:bg-transparent">
                                        <TableCell class="w-10 px-2">
                                            <Skeleton class="size-4" />
                                        </TableCell>
                                        <For each={table.visibleColumns()}>
                                            {(column) => (
                                                <TableCell class={column.class}>
                                                    {props.renderLoadingCell?.(
                                                        column,
                                                        rowIndex(),
                                                    ) ?? (
                                                        <Skeleton class="h-3 w-20" />
                                                    )}
                                                </TableCell>
                                            )}
                                        </For>
                                    </TableRow>
                                )}
                            </For>
                        }
                    >
                        <Show
                            when={table.pageEntries().length > 0}
                            fallback={
                                <TableRow class="hover:bg-transparent">
                                    <TableCell
                                        colSpan={
                                            table.visibleColumns().length + 1
                                        }
                                        class="h-48 whitespace-normal p-0 [&_[data-slot=empty-state]]:border-0"
                                    >
                                        {props.emptyView}
                                    </TableCell>
                                </TableRow>
                            }
                        >
                            <For each={table.pageEntries()}>
                                {(entry) => (
                                    <TableRow
                                        data-state={
                                            table.selected(entry.row)
                                                ? "selected"
                                                : undefined
                                        }
                                    >
                                        <TableCell class="w-10 px-2">
                                            <Checkbox.Root
                                                checked={table.selected(
                                                    entry.row,
                                                )}
                                                disabled={!entry.selectable}
                                                onChange={(checked) =>
                                                    table.toggleRow(
                                                        entry.row,
                                                        checked,
                                                    )
                                                }
                                                aria-label={i18n.t(
                                                    "dataTable.selectRow",
                                                    {
                                                        id: String(entry.id),
                                                    },
                                                )}
                                            >
                                                <Checkbox.Control />
                                            </Checkbox.Root>
                                        </TableCell>
                                        <For each={table.visibleColumns()}>
                                            {(column) => (
                                                <TableCell class={column.class}>
                                                    {column.cell(entry.row)}
                                                </TableCell>
                                            )}
                                        </For>
                                    </TableRow>
                                )}
                            </For>
                        </Show>
                    </Show>
                </TableBody>
            </Table>
        </TableShell>
    );
}

function ColumnHeaderMenu<T>(props: { column: DataTableColumn<T> }) {
    const table = useDataTable<T, DataTableRowId>();
    const i18n = useI18n();
    const sorted = () => table.sort().id === props.column.id;
    return (
        <Dropdown.Root>
            <Dropdown.Trigger
                as="button"
                type="button"
                class="-mx-2 inline-flex h-10 w-full items-center justify-start gap-1 rounded-md px-2 text-left hover:bg-accent hover:text-accent-foreground"
            >
                {renderHeader(props.column.header)}
                {sorted() ? (
                    table.sort().direction === "asc" ? (
                        <ArrowUp
                            class="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                        />
                    ) : (
                        <ArrowDown
                            class="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                        />
                    )
                ) : (
                    <ChevronsUpDown
                        class="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                    />
                )}
            </Dropdown.Trigger>
            <Dropdown.Content align="start">
                <Dropdown.Group>
                    <Dropdown.Item
                        onSelect={() => table.setSort(props.column.id, "asc")}
                    >
                        <ArrowUp aria-hidden="true" />
                        {i18n.t("dataTable.sortAscending")}
                    </Dropdown.Item>
                    <Dropdown.Item
                        onSelect={() => table.setSort(props.column.id, "desc")}
                    >
                        <ArrowDown aria-hidden="true" />
                        {i18n.t("dataTable.sortDescending")}
                    </Dropdown.Item>
                </Dropdown.Group>
                <Dropdown.Separator class="my-1 h-px bg-border" />
                <Dropdown.Group>
                    <Dropdown.Item
                        disabled={!sorted()}
                        onSelect={table.resetSort}
                    >
                        <RotateCcw aria-hidden="true" />
                        {i18n.t("dataTable.resetSort")}
                    </Dropdown.Item>
                    <Show when={props.column.hideable}>
                        <Dropdown.Item
                            onSelect={() =>
                                table.toggleColumn(props.column.id, false)
                            }
                        >
                            <EyeOff aria-hidden="true" />
                            {i18n.t("dataTable.hideColumn")}
                        </Dropdown.Item>
                    </Show>
                </Dropdown.Group>
            </Dropdown.Content>
        </Dropdown.Root>
    );
}

export function DataTableMobile<T, K extends DataTableRowId>(props: {
    renderItem: (row: T) => JSX.Element;
    class?: string;
    loading?: boolean;
    loadingView?: JSX.Element;
    emptyView?: JSX.Element;
}) {
    const table = useDataTable<T, K>();
    const i18n = useI18n();
    return (
        <div
            class={cx("flex flex-col gap-2 md:hidden", props.class)}
            data-slot="data-table-mobile"
            aria-busy={props.loading ? "true" : undefined}
        >
            <Show
                when={!props.loading}
                fallback={props.loadingView ?? <MobileSkeleton />}
            >
                <Show
                    when={table.pageEntries().length > 0}
                    fallback={props.emptyView}
                >
                    <For each={table.pageEntries()}>
                        {(entry) => (
                            <div class="flex min-w-0 items-start gap-2 rounded-lg border bg-card p-3">
                                <Checkbox.Root
                                    class="mt-0.5"
                                    checked={table.selected(entry.row)}
                                    disabled={!entry.selectable}
                                    onChange={(checked) =>
                                        table.toggleRow(entry.row, checked)
                                    }
                                    aria-label={i18n.t("dataTable.selectRow", {
                                        id: String(entry.id),
                                    })}
                                >
                                    <Checkbox.Control />
                                </Checkbox.Root>
                                <div class="min-w-0 flex-1">
                                    {props.renderItem(entry.row)}
                                </div>
                            </div>
                        )}
                    </For>
                </Show>
            </Show>
        </div>
    );
}

function MobileSkeleton() {
    return (
        <For each={Array.from({ length: 5 })}>
            {(_, rowIndex) => (
                <div class="flex min-w-0 items-start gap-2 rounded-lg border bg-card p-3">
                    <Skeleton class="mt-0.5 size-4" />
                    <div class="flex min-w-0 flex-1 flex-col gap-2">
                        <Skeleton
                            class={
                                rowIndex() % 2 === 0 ? "h-4 w-28" : "h-4 w-20"
                            }
                        />
                        <Skeleton class="h-3 w-36" />
                        <Skeleton class="h-3 w-20" />
                    </div>
                    <Skeleton class="size-8 shrink-0 rounded-md" />
                </div>
            )}
        </For>
    );
}

export function DataTableColumnVisibility() {
    const table = useDataTable<unknown, DataTableRowId>();
    const i18n = useI18n();
    const columns = () => table.columns().filter((column) => column.hideable);
    return (
        <Show when={columns().length > 0}>
            <Dropdown.Root>
                <Dropdown.Trigger
                    as={Button}
                    variant="outline"
                    size="sm"
                    aria-label={i18n.t("dataTable.columns")}
                    title={i18n.t("dataTable.columns")}
                >
                    <Columns3Cog data-icon="inline-start" aria-hidden="true" />
                    {i18n.t("dataTable.columns")}
                    <ChevronDown
                        class="size-4 text-muted-foreground"
                        aria-hidden="true"
                    />
                </Dropdown.Trigger>
                <Dropdown.Content>
                    <Dropdown.Group>
                        <Dropdown.Label>
                            {i18n.t("dataTable.columnControl")}
                        </Dropdown.Label>
                        <For each={columns()}>
                            {(column) => (
                                <Dropdown.CheckboxItem
                                    checked={table.columnVisible(column.id)}
                                    onChange={(checked) =>
                                        table.toggleColumn(column.id, checked)
                                    }
                                >
                                    {renderHeader(column.header)}
                                </Dropdown.CheckboxItem>
                            )}
                        </For>
                    </Dropdown.Group>
                    <Dropdown.Separator class="my-1 h-px bg-border" />
                    <Dropdown.Group>
                        <Dropdown.Item onSelect={table.resetColumns}>
                            <RotateCcw aria-hidden="true" />
                            {i18n.t("dataTable.resetColumns")}
                        </Dropdown.Item>
                    </Dropdown.Group>
                </Dropdown.Content>
            </Dropdown.Root>
        </Show>
    );
}

export function DataTablePagination(props: { loading?: boolean } = {}) {
    const table = useDataTable<unknown, DataTableRowId>();
    const i18n = useI18n();
    const [jumpOpen, setJumpOpen] = createSignal(false);
    const [jumpValue, setJumpValue] = createSignal("");
    const [jumpError, setJumpError] = createSignal<string>();
    const pageSizes = [10, 20, 50, 100, 200].map((value) => ({
        value,
        label: String(value),
    }));
    const selectedPageSize = () =>
        pageSizes.find((option) => option.value === table.pageSize()) ??
        pageSizes[0];
    const pageItems = createMemo<(number | "ellipsis")[]>(() => {
        const total = table.pageCount();
        const current = table.page();
        if (total <= 3)
            return Array.from({ length: total }, (_, index) => index + 1);
        if (current <= 2) return [1, 2, "ellipsis"];
        if (current >= total - 1) return ["ellipsis", total - 1, total];
        return [current - 1, current, "ellipsis"];
    });
    const openJumpDialog = () => {
        setJumpValue(String(table.page()));
        setJumpError(undefined);
        setJumpOpen(true);
    };
    const confirmJump = () => {
        const target = Number(jumpValue());
        if (
            !Number.isInteger(target) ||
            target < 1 ||
            target > table.pageCount()
        ) {
            setJumpError(
                i18n.t("dataTable.invalidPage", { total: table.pageCount() }),
            );
            return;
        }
        try {
            table.setPage(target);
            if (table.page() !== target) table.setPage(1);
        } catch {
            table.setPage(1);
        }
        setJumpOpen(false);
    };
    return (
        <Show when={props.loading || table.rows().length > 0}>
            <div>
                <nav
                    class="flex min-w-0 flex-wrap items-center gap-2"
                    aria-label={i18n.t("dataTable.pagination")}
                    data-slot="data-table-pagination"
                    aria-busy={props.loading ? "true" : undefined}
                >
                    <div
                        class="min-w-0 flex-[1_1_auto] text-xs text-muted-foreground"
                        data-slot="data-table-pagination-count"
                    >
                        {i18n.t("dataTable.totalRows", {
                            count: table.rows().length,
                        })}
                    </div>
                    <div
                        class="flex shrink-0 items-center gap-2 text-xs text-muted-foreground"
                        data-slot="data-table-pagination-page-size"
                    >
                        <span>{i18n.t("dataTable.rowsPerPage")}</span>
                        <Select.Root
                            options={pageSizes}
                            optionValue="value"
                            optionTextValue="label"
                            value={selectedPageSize()}
                            disabled={props.loading}
                            onChange={(option) => {
                                if (option) table.setPageSize(option.value);
                            }}
                            itemComponent={(itemProps) => (
                                <Select.Item item={itemProps.item}>
                                    {itemProps.item.rawValue.label}
                                </Select.Item>
                            )}
                        >
                            <Select.Trigger
                                class="h-8 w-[4.5rem] px-2"
                                aria-label={i18n.t("dataTable.rowsPerPage")}
                            >
                                <Select.Value>
                                    {selectedPageSize().label}
                                </Select.Value>
                            </Select.Trigger>
                            <Select.Content />
                        </Select.Root>
                    </div>
                    <div
                        class="flex shrink-0 flex-nowrap items-center gap-1"
                        data-slot="data-table-pagination-navigation"
                    >
                        <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={props.loading || table.page() <= 1}
                            aria-label={i18n.t("dataTable.first")}
                            onClick={() => table.setPage(1)}
                        >
                            <ChevronFirst aria-hidden="true" />
                        </Button>
                        <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={props.loading || table.page() <= 1}
                            aria-label={i18n.t("dataTable.previous")}
                            onClick={() => table.setPage(table.page() - 1)}
                        >
                            <ChevronLeft aria-hidden="true" />
                        </Button>
                        <For each={pageItems()}>
                            {(item) =>
                                item === "ellipsis" ? (
                                    <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        aria-label={i18n.t(
                                            "dataTable.jumpToPage",
                                        )}
                                        disabled={props.loading}
                                        onClick={openJumpDialog}
                                    >
                                        <Ellipsis aria-hidden="true" />
                                    </Button>
                                ) : (
                                    <Button
                                        variant={
                                            table.page() === item
                                                ? "secondary"
                                                : "outline"
                                        }
                                        size="icon-sm"
                                        aria-current={
                                            table.page() === item
                                                ? "page"
                                                : undefined
                                        }
                                        disabled={props.loading}
                                        onClick={() => table.setPage(item)}
                                    >
                                        {item}
                                    </Button>
                                )
                            }
                        </For>
                        <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={
                                props.loading ||
                                table.page() >= table.pageCount()
                            }
                            aria-label={i18n.t("dataTable.next")}
                            onClick={() => table.setPage(table.page() + 1)}
                        >
                            <ChevronRight aria-hidden="true" />
                        </Button>
                        <Button
                            variant="outline"
                            size="icon-sm"
                            disabled={
                                props.loading ||
                                table.page() >= table.pageCount()
                            }
                            aria-label={i18n.t("dataTable.last")}
                            onClick={() => table.setPage(table.pageCount())}
                        >
                            <ChevronLast aria-hidden="true" />
                        </Button>
                    </div>
                </nav>
                <Dialog.Root
                    open={jumpOpen()}
                    onOpenChange={(open) => setJumpOpen(open)}
                >
                    <Dialog.Content closeLabel={i18n.t("common.close")}>
                        <Dialog.Header>
                            <Dialog.Title>
                                {i18n.t("dataTable.jumpToPage")}
                            </Dialog.Title>
                            <Dialog.Description>
                                {i18n.t("dataTable.jumpDescription", {
                                    total: table.pageCount(),
                                })}
                            </Dialog.Description>
                        </Dialog.Header>
                        <TextField.Root
                            validationState={jumpError() ? "invalid" : "valid"}
                        >
                            <TextField.Label>
                                {i18n.t("dataTable.pageNumber")}
                            </TextField.Label>
                            <TextField.Input
                                type="number"
                                min="1"
                                max={table.pageCount()}
                                step="1"
                                value={jumpValue()}
                                onInput={(event) => {
                                    setJumpValue(event.currentTarget.value);
                                    setJumpError(undefined);
                                }}
                            />
                            <Show when={jumpError()}>
                                <TextField.ErrorMessage>
                                    {jumpError()}
                                </TextField.ErrorMessage>
                            </Show>
                        </TextField.Root>
                        <Dialog.Footer>
                            <Dialog.Close as={Button} variant="outline">
                                {i18n.t("common.cancel")}
                            </Dialog.Close>
                            <Button onClick={confirmJump}>
                                {i18n.t("common.confirm")}
                            </Button>
                        </Dialog.Footer>
                    </Dialog.Content>
                </Dialog.Root>
            </div>
        </Show>
    );
}

export const DataTable = {
    Root: DataTableRoot,
    Toolbar: DataTableToolbar,
    ToolbarFilters: DataTableToolbarFilters,
    ToolbarSelection: DataTableToolbarSelection,
    ToolbarActions: DataTableToolbarActions,
    Content: DataTableContent,
    Table: DataTableTable,
    Mobile: DataTableMobile,
    ColumnVisibility: DataTableColumnVisibility,
    Pagination: DataTablePagination,
};
