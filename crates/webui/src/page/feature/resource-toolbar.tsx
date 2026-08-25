import Ban from "lucide-solid/icons/ban";
import Check from "lucide-solid/icons/check";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import type { JSX } from "solid-js";
import { Button } from "@/components/button";
import { SearchInput } from "@/components/input-group";
import { Spinner } from "@/components/spinner";
import { useI18n } from "@/lib/i18n";
import {
    DataTable,
    type DataTableController,
    type DataTableRowId,
} from "@/page/feature/data-table";

export type BatchOperation = "enable" | "disable" | "remove";

export function ResourceToolbar<T, K extends DataTableRowId>(props: {
    table: DataTableController<T, K>;
    query: string;
    searchPlaceholder: string;
    busy: boolean;
    loading: boolean;
    onQuery: (value: string) => void;
    onBatch: (operation: BatchOperation, rows: T[], clear: () => void) => void;
    onRefresh: () => void;
    leading?: JSX.Element;
}) {
    const i18n = useI18n();
    const run = (operation: BatchOperation) =>
        props.onBatch(
            operation,
            props.table.selection().rows,
            props.table.clearSelection,
        );
    return (
        <DataTable.Toolbar>
            <DataTable.ToolbarFilters>
                <SearchInput
                    class="w-full min-w-0 flex-1 sm:max-w-xs"
                    aria-label={i18n.t("common.search")}
                    value={props.query}
                    placeholder={props.searchPlaceholder}
                    onInput={(event) =>
                        props.onQuery(event.currentTarget.value)
                    }
                />
            </DataTable.ToolbarFilters>
            <DataTable.ToolbarSelection>
                {props.leading}
                <Button
                    variant="outline"
                    size="sm"
                    disabled={props.busy}
                    onClick={() => run("enable")}
                >
                    <Check data-icon="inline-start" aria-hidden="true" />
                    {i18n.t("batch.enable")}
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    disabled={props.busy}
                    onClick={() => run("disable")}
                >
                    <Ban data-icon="inline-start" aria-hidden="true" />
                    {i18n.t("batch.disable")}
                </Button>
                <Button
                    variant="destructive"
                    size="sm"
                    disabled={props.busy}
                    onClick={() => run("remove")}
                >
                    {i18n.t("batch.remove")}
                </Button>
            </DataTable.ToolbarSelection>
            <DataTable.ToolbarActions>
                <DataTable.ColumnVisibility />
                <Button
                    variant="outline"
                    size="icon-sm"
                    disabled={props.loading}
                    aria-label={i18n.t("common.refresh")}
                    title={i18n.t("common.refresh")}
                    onClick={props.onRefresh}
                >
                    {props.loading ? (
                        <Spinner aria-hidden="true" />
                    ) : (
                        <RotateCcw aria-hidden="true" />
                    )}
                </Button>
            </DataTable.ToolbarActions>
        </DataTable.Toolbar>
    );
}
