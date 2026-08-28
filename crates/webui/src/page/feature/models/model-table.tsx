import Ban from "lucide-solid/icons/ban";
import Check from "lucide-solid/icons/check";
import MoreHorizontal from "lucide-solid/icons/more-horizontal";
import Pencil from "lucide-solid/icons/pencil";
import Trash2 from "lucide-solid/icons/trash-2";
import { createMemo, type JSX, Show } from "solid-js";
import { Button } from "@/components/button";
import * as Dropdown from "@/components/dropdown-menu";
import * as HoverCard from "@/components/hover-card";
import { Skeleton } from "@/components/skeleton";
import { Status } from "@/components/status";
import * as Tooltip from "@/components/tooltip";
import type { Model } from "@/lib/api/models";
import { useI18n } from "@/lib/i18n";
import { formatPriceAmount } from "@/lib/i18n/format";
import {
    createDataTable,
    DataTable,
    type DataTableColumn,
    type DataTableController,
} from "@/page/feature/data-table";
import { DateTimeCell } from "@/page/feature/date-time-cell";

export function ModelTable(props: {
    models: Model[];
    loading?: boolean;
    onEdit: (model: Model) => void;
    onDelete: (model: Model) => void;
    onToggle: (model: Model) => void;
    emptyView?: JSX.Element;
    children?: (table: DataTableController<Model, number>) => JSX.Element;
}) {
    const i18n = useI18n();
    const columns = createMemo<DataTableColumn<Model>[]>(() => [
        {
            id: "id",
            header: i18n.t("common.id"),
            cell: (model) => (
                <span class="font-mono text-xs tabular-nums text-muted-foreground">
                    {model.id}
                </span>
            ),
            sortable: true,
            sortValue: (model) => model.id,
            hideable: true,
        },
        {
            id: "logicalModelId",
            header: i18n.t("models.logicalModelId"),
            cell: (model) => (
                <TruncatedText
                    value={model.logical_model_id}
                    class="font-mono text-xs"
                />
            ),
            sortable: true,
            sortValue: (model) => model.logical_model_id.toLocaleLowerCase(),
            class: "w-56 max-w-56",
        },
        {
            id: "displayName",
            header: i18n.t("models.displayName"),
            cell: (model) => (
                <TruncatedText
                    value={model.display_name}
                    class="font-medium"
                    empty={i18n.t("common.notSet")}
                />
            ),
            sortable: true,
            sortValue: (model) => model.display_name.toLocaleLowerCase(),
            hideable: true,
            class: "w-40 max-w-40",
        },
        {
            id: "vendor",
            header: i18n.t("models.vendor"),
            cell: (model) => (
                <TruncatedText
                    value={model.vendor}
                    class="text-muted-foreground"
                    empty={i18n.t("common.notSet")}
                />
            ),
            sortable: true,
            sortValue: (model) => model.vendor.toLocaleLowerCase(),
            hideable: true,
            class: "w-28 max-w-28",
        },
        {
            id: "enabled",
            header: i18n.t("common.status"),
            cell: (model) => <StatusCell enabled={model.enabled} />,
            sortable: true,
            sortValue: (model) => model.enabled,
            hideable: true,
        },
        {
            id: "pricing",
            // The unit is identical on every row, so it belongs to the column
            // rather than being repeated four times per screen.
            header: `${i18n.t("models.pricing")}`,
            cell: (model) => <PricingCell model={model} />,
            sortable: true,
            sortValue: (model) => model.input_price_per_mtok,
            hideable: true,
            class: "w-32 max-w-32",
        },
        {
            id: "createdAt",
            header: i18n.t("common.createdAt"),
            cell: (model) => <DateTimeCell value={model.created_at_ms} />,
            sortable: true,
            sortValue: (model) => model.created_at_ms,
            hideable: true,
            defaultVisible: false,
        },
        {
            id: "updatedAt",
            header: i18n.t("common.updatedAt"),
            cell: (model) => <DateTimeCell value={model.updated_at_ms} />,
            sortable: true,
            sortValue: (model) => model.updated_at_ms,
            hideable: true,
            defaultVisible: false,
        },
        {
            id: "actions",
            header: <span class="sr-only">{i18n.t("common.actions")}</span>,
            cell: (model) => (
                <ModelActions
                    model={model}
                    onEdit={props.onEdit}
                    onDelete={props.onDelete}
                    onToggle={props.onToggle}
                />
            ),
            class: "w-12",
            headerClass: "w-12",
        },
    ]);
    const table = createDataTable({
        rows: () => props.models,
        rowKey: (model: Model) => model.id,
        columns,
        initialPageSize: 10,
        storageKey: "models",
    });

    return (
        <DataTable.Root table={table}>
            {props.children?.(table)}
            <div class="hidden md:block">
                <DataTable.Table
                    class="min-w-[64rem]"
                    loading={props.loading}
                    emptyView={props.emptyView}
                    renderLoadingCell={(column, rowIndex) =>
                        loadingCell(column.id, rowIndex)
                    }
                />
            </div>
            <DataTable.Mobile<Model, number>
                loading={props.loading}
                loadingView={<MobileSkeleton />}
                emptyView={props.emptyView}
                renderItem={(model) => (
                    <div class="flex min-w-0 items-start justify-between gap-3">
                        <div class="flex min-w-0 flex-col gap-1">
                            <p class="truncate font-mono text-xs">
                                {model.logical_model_id}
                            </p>
                            <Show when={model.display_name}>
                                <p class="truncate text-sm font-medium">
                                    {model.display_name}
                                </p>
                            </Show>
                            <div class="flex flex-wrap items-center gap-2">
                                <StatusCell enabled={model.enabled} />
                                <span class="font-mono text-xs text-muted-foreground">
                                    {formatPriceAmount(
                                        model.input_price_per_mtok,
                                        i18n.locale(),
                                    )}
                                    {i18n.t("models.priceUnit")}
                                </span>
                            </div>
                        </div>
                        <ModelActions
                            model={model}
                            onEdit={props.onEdit}
                            onDelete={props.onDelete}
                            onToggle={props.onToggle}
                        />
                    </div>
                )}
            />
            <DataTable.Pagination loading={props.loading} />
        </DataTable.Root>
    );
}

function StatusCell(props: { enabled: boolean }) {
    const i18n = useI18n();
    return (
        <Status variant="plain" tone={props.enabled ? "success" : "neutral"}>
            {props.enabled
                ? i18n.t("status.enabled")
                : i18n.t("status.disabled")}
        </Status>
    );
}

/**
 * The row shows only the two rates every model bills; the hover card carries the
 * cache and image tiers, which would otherwise have no home now that the table
 * no longer has a column for them.
 */
function PricingCell(props: { model: Model }) {
    const i18n = useI18n();
    const amount = (value: number) => formatPriceAmount(value, i18n.locale());
    const breakdown = () =>
        [
            ["models.priceInput", props.model.input_price_per_mtok],
            ["models.priceOutput", props.model.output_price_per_mtok],
            ["models.priceCacheWrite", props.model.cache_write_price_per_mtok],
            ["models.priceCacheRead", props.model.cache_read_price_per_mtok],
            ["models.priceImage", props.model.image_price_per_mtok],
        ] as const;
    return (
        <HoverCard.Root openDelay={250} closeDelay={80}>
            {/*
             * `w-fit` rather than `w-full`: every other cell hugs its content,
             * so stretching label and value to the column edges would make this
             * one column look padded out next to the rest. The two-column grid
             * still lines the numbers up with each other.
             */}
            <HoverCard.Trigger
                as="span"
                tabIndex={0}
                class="grid w-fit cursor-default grid-cols-[auto_auto] gap-x-3 leading-tight"
            >
                <PriceEntry
                    label={i18n.t("models.priceInput")}
                    value={amount(props.model.input_price_per_mtok)}
                />
                <PriceEntry
                    label={i18n.t("models.priceOutput")}
                    value={amount(props.model.output_price_per_mtok)}
                />
            </HoverCard.Trigger>
            <HoverCard.Content>
                <p class="mb-2 text-xs text-background/70">
                    {i18n.t("models.pricingDescription")}
                </p>
                <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-xs">
                    {breakdown().map(([key, value]) => (
                        <>
                            <dt class="text-background/70">{i18n.t(key)}</dt>
                            <dd class="text-right font-mono tabular-nums">
                                {amount(value)}
                                {i18n.t("models.priceUnit")}
                            </dd>
                        </>
                    ))}
                </dl>
            </HoverCard.Content>
        </HoverCard.Root>
    );
}

/** Renders straight into the parent grid, so it emits cells rather than a row. */
function PriceEntry(props: { label: string; value: string }) {
    return (
        <>
            <span class="text-[0.7rem] text-muted-foreground">
                {props.label}
            </span>
            <span class="text-right font-mono text-xs tabular-nums">
                {props.value}
            </span>
        </>
    );
}

function TruncatedText(props: {
    value: string;
    class?: string;
    empty?: string;
}) {
    return (
        <div class={`w-full min-w-0 ${props.class ?? ""}`}>
            <Show
                when={props.value}
                fallback={
                    <span class="text-xs text-muted-foreground">
                        {props.empty}
                    </span>
                }
            >
                <Tooltip.Root openDelay={250} closeDelay={50}>
                    <Tooltip.Trigger
                        as="span"
                        tabIndex={0}
                        class="inline-block max-w-full truncate align-middle"
                    >
                        {props.value}
                    </Tooltip.Trigger>
                    <Tooltip.Content class="max-w-72 break-words">
                        {props.value}
                    </Tooltip.Content>
                </Tooltip.Root>
            </Show>
        </div>
    );
}

function loadingCell(columnId: string, rowIndex: number) {
    switch (columnId) {
        case "id":
            return <Skeleton class="h-3 w-5" />;
        case "logicalModelId":
            return (
                <Skeleton
                    class={rowIndex % 2 === 0 ? "h-3 w-44" : "h-3 w-36"}
                />
            );
        case "displayName":
            return <Skeleton class="h-3.5 w-28" />;
        case "vendor":
            return <Skeleton class="h-3 w-20" />;
        case "enabled":
            return (
                <div class="flex items-center gap-1.5">
                    <Skeleton class="size-1.5 rounded-full" />
                    <Skeleton class="h-3 w-14" />
                </div>
            );
        case "pricing":
            return (
                <div class="grid w-fit grid-cols-[auto_auto] items-center gap-x-3 gap-y-1">
                    <Skeleton class="h-2 w-8" />
                    <Skeleton class="h-3 w-10" />
                    <Skeleton class="h-2 w-8" />
                    <Skeleton class="h-3 w-10" />
                </div>
            );
        case "actions":
            return <Skeleton class="ml-auto size-8 rounded-md" />;
        default:
            return <Skeleton class="h-3 w-20" />;
    }
}

function MobileSkeleton() {
    return (
        <div class="flex flex-col gap-2">
            {Array.from({ length: 5 }).map((_, rowIndex) => (
                <div class="flex min-w-0 items-start gap-2 rounded-lg border bg-card p-3">
                    <Skeleton class="mt-0.5 size-4" />
                    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Skeleton
                            class={rowIndex % 2 === 0 ? "h-3 w-40" : "h-3 w-32"}
                        />
                        <Skeleton class="h-4 w-24" />
                        <div class="flex items-center gap-2">
                            <div class="flex items-center gap-1.5">
                                <Skeleton class="size-1.5 rounded-full" />
                                <Skeleton class="h-3 w-14" />
                            </div>
                            <Skeleton class="h-3 w-16" />
                        </div>
                    </div>
                    <Skeleton class="size-8 shrink-0 rounded-md" />
                </div>
            ))}
        </div>
    );
}

function ModelActions(props: {
    model: Model;
    onEdit: (model: Model) => void;
    onDelete: (model: Model) => void;
    onToggle: (model: Model) => void;
}) {
    const i18n = useI18n();
    return (
        <Dropdown.Root>
            <Dropdown.Trigger
                as={Button}
                variant="ghost"
                size="icon-sm"
                type="button"
                aria-label={i18n.t("common.actions")}
                title={i18n.t("common.actions")}
            >
                <MoreHorizontal aria-hidden="true" />
            </Dropdown.Trigger>
            <Dropdown.Content>
                <Dropdown.Group>
                    <Dropdown.Item onSelect={() => props.onToggle(props.model)}>
                        {props.model.enabled ? (
                            <Ban aria-hidden="true" />
                        ) : (
                            <Check aria-hidden="true" />
                        )}
                        {props.model.enabled
                            ? i18n.t("batch.disable")
                            : i18n.t("batch.enable")}
                    </Dropdown.Item>
                    <Dropdown.Item onSelect={() => props.onEdit(props.model)}>
                        <Pencil aria-hidden="true" />
                        {i18n.t("common.edit")}
                    </Dropdown.Item>
                </Dropdown.Group>
                <Dropdown.Separator class="my-1 h-px bg-border" />
                <Dropdown.Group>
                    <Dropdown.Item
                        onSelect={() => props.onDelete(props.model)}
                        class="text-destructive"
                    >
                        <Trash2 aria-hidden="true" />
                        {i18n.t("common.delete")}
                    </Dropdown.Item>
                </Dropdown.Group>
            </Dropdown.Content>
        </Dropdown.Root>
    );
}
