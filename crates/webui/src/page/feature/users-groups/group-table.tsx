import Ban from "lucide-solid/icons/ban";
import Check from "lucide-solid/icons/check";
import MoreHorizontal from "lucide-solid/icons/more-horizontal";
import Pencil from "lucide-solid/icons/pencil";
import Trash2 from "lucide-solid/icons/trash-2";
import { createMemo, type JSX } from "solid-js";
import { Button } from "@/components/button";
import * as Dropdown from "@/components/dropdown-menu";
import { Skeleton } from "@/components/skeleton";
import { Status } from "@/components/status";
import * as Tooltip from "@/components/tooltip";
import type { Group } from "@/lib/api/groups";
import { useI18n } from "@/lib/i18n";
import { formatMultiplier } from "@/lib/i18n/format";
import {
    createDataTable,
    DataTable,
    type DataTableColumn,
    type DataTableController,
} from "@/page/feature/data-table";

export function GroupTable(props: {
    groups: Group[];
    loading?: boolean;
    onEdit: (group: Group) => void;
    onDelete: (group: Group) => void;
    onToggle: (group: Group) => void;
    emptyView?: JSX.Element;
    children?: (table: DataTableController<Group, number>) => JSX.Element;
}) {
    const i18n = useI18n();
    const columns = createMemo<DataTableColumn<Group>[]>(() => [
        {
            id: "id",
            header: i18n.t("common.id"),
            cell: (group) => (
                <span class="font-mono text-xs tabular-nums text-muted-foreground">
                    {group.id}
                </span>
            ),
            sortable: true,
            sortValue: (group) => group.id,
            hideable: true,
        },
        {
            id: "name",
            header: i18n.t("groups.name"),
            cell: (group) => (
                <TruncatedGroupText
                    value={group.name}
                    class="w-48 font-medium"
                />
            ),
            sortable: true,
            sortValue: (group) => group.name.toLocaleLowerCase(),
            class: "w-48 max-w-48",
        },
        {
            id: "description",
            header: i18n.t("groups.description"),
            cell: (group) => (
                <TruncatedGroupText
                    value={group.description}
                    class="w-72 text-muted-foreground"
                />
            ),
            sortable: true,
            sortValue: (group) => group.description.toLocaleLowerCase(),
            hideable: true,
            class: "w-72 max-w-72",
        },
        {
            id: "enabled",
            header: i18n.t("common.status"),
            cell: (group) => (
                <Status
                    variant="plain"
                    tone={group.enabled ? "success" : "neutral"}
                >
                    {group.enabled
                        ? i18n.t("status.enabled")
                        : i18n.t("status.disabled")}
                </Status>
            ),
            sortable: true,
            sortValue: (group) => group.enabled,
            hideable: true,
        },
        {
            id: "multiplier",
            header: i18n.t("groups.multiplier"),
            cell: (group) => (
                <span class="font-mono text-xs">
                    {formatMultiplier(group.multiplier, i18n.locale())}
                </span>
            ),
            sortable: true,
            sortValue: (group) => group.multiplier,
            hideable: true,
            class: "w-28 max-w-28",
        },
        {
            id: "actions",
            header: <span class="sr-only">{i18n.t("common.actions")}</span>,
            cell: (group) => (
                <GroupActions
                    group={group}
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
        rows: () => props.groups,
        rowKey: (group: Group) => group.id,
        columns,
        initialPageSize: 10,
        storageKey: "groups",
    });

    return (
        <DataTable.Root table={table}>
            {props.children?.(table)}
            <div class="hidden md:block">
                <DataTable.Table
                    class="min-w-[48rem]"
                    loading={props.loading}
                    emptyView={props.emptyView}
                    renderLoadingCell={(column, rowIndex) =>
                        groupLoadingCell(column.id, rowIndex)
                    }
                />
            </div>
            <DataTable.Mobile<Group, number>
                loading={props.loading}
                loadingView={<GroupMobileSkeleton />}
                emptyView={props.emptyView}
                renderItem={(group) => (
                    <div class="flex min-w-0 items-start justify-between gap-3">
                        <div class="flex min-w-0 flex-col gap-1">
                            <p class="truncate text-sm font-medium">
                                {group.name}
                            </p>
                            <p class="truncate text-xs text-muted-foreground">
                                {group.description}
                            </p>
                            <div class="flex items-center gap-2">
                                <Status
                                    variant="plain"
                                    tone={group.enabled ? "success" : "neutral"}
                                >
                                    {group.enabled
                                        ? i18n.t("status.enabled")
                                        : i18n.t("status.disabled")}
                                </Status>
                                <span class="font-mono text-xs text-muted-foreground">
                                    {formatMultiplier(
                                        group.multiplier,
                                        i18n.locale(),
                                    )}
                                </span>
                            </div>
                        </div>
                        <GroupActions
                            group={group}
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

function groupLoadingCell(columnId: string, rowIndex: number) {
    switch (columnId) {
        case "id":
            return <Skeleton class="h-3 w-5" />;
        case "name":
            return (
                <Skeleton
                    class={rowIndex % 2 === 0 ? "h-3.5 w-32" : "h-3.5 w-24"}
                />
            );
        case "description":
            return <Skeleton class="h-3 w-52" />;
        case "enabled":
            return (
                <div class="flex items-center gap-1.5">
                    <Skeleton class="size-1.5 rounded-full" />
                    <Skeleton class="h-3 w-14" />
                </div>
            );
        case "multiplier":
            return <Skeleton class="h-3 w-16" />;
        case "actions":
            return <Skeleton class="ml-auto size-8 rounded-md" />;
        default:
            return <Skeleton class="h-3 w-20" />;
    }
}

function GroupMobileSkeleton() {
    return (
        <div class="flex flex-col gap-2">
            {Array.from({ length: 5 }).map((_, rowIndex) => (
                <div class="flex min-w-0 items-start gap-2 rounded-lg border bg-card p-3">
                    <Skeleton class="mt-0.5 size-4" />
                    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Skeleton
                            class={rowIndex % 2 === 0 ? "h-4 w-32" : "h-4 w-24"}
                        />
                        <Skeleton class="h-3 w-48 max-w-full" />
                        <div class="flex items-center gap-2">
                            <Skeleton class="h-3 w-14" />
                            <Skeleton class="h-3 w-16" />
                        </div>
                    </div>
                    <Skeleton class="size-8 shrink-0 rounded-md" />
                </div>
            ))}
        </div>
    );
}

function TruncatedGroupText(props: { value: string; class?: string }) {
    return (
        <div class={`min-w-0 max-w-full ${props.class ?? ""}`}>
            <Tooltip.Root openDelay={250} closeDelay={50}>
                <Tooltip.Trigger
                    as="span"
                    tabIndex={0}
                    class="inline-block max-w-full truncate align-middle text-sm"
                >
                    {props.value}
                </Tooltip.Trigger>
                <Tooltip.Content class="max-w-72 break-words">
                    {props.value}
                </Tooltip.Content>
            </Tooltip.Root>
        </div>
    );
}

function GroupActions(props: {
    group: Group;
    onEdit: (group: Group) => void;
    onDelete: (group: Group) => void;
    onToggle: (group: Group) => void;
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
                    <Dropdown.Item onSelect={() => props.onToggle(props.group)}>
                        {props.group.enabled ? (
                            <Ban aria-hidden="true" />
                        ) : (
                            <Check aria-hidden="true" />
                        )}
                        {props.group.enabled
                            ? i18n.t("batch.disable")
                            : i18n.t("batch.enable")}
                    </Dropdown.Item>
                    <Dropdown.Item onSelect={() => props.onEdit(props.group)}>
                        <Pencil aria-hidden="true" />
                        {i18n.t("common.edit")}
                    </Dropdown.Item>
                </Dropdown.Group>
                <Dropdown.Separator class="my-1 h-px bg-border" />
                <Dropdown.Group>
                    <Dropdown.Item
                        onSelect={() => props.onDelete(props.group)}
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
