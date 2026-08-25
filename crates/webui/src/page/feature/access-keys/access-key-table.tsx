import Ban from "lucide-solid/icons/ban";
import Check from "lucide-solid/icons/check";
import Copy from "lucide-solid/icons/copy";
import MoreHorizontal from "lucide-solid/icons/more-horizontal";
import Pencil from "lucide-solid/icons/pencil";
import Trash2 from "lucide-solid/icons/trash-2";
import { createMemo, createSignal, type JSX, Show } from "solid-js";
import { Button } from "@/components/button";
import * as Dropdown from "@/components/dropdown-menu";
import * as Popover from "@/components/popover";
import { Skeleton } from "@/components/skeleton";
import { Status } from "@/components/status";
import { showToast } from "@/components/toast";
import * as Tooltip from "@/components/tooltip";
import type { AccessKey } from "@/lib/api/access-keys";
import type { Group } from "@/lib/api/groups";
import { useI18n } from "@/lib/i18n";
import { createLongPress } from "@/lib/long-press";
import {
    groupLabel,
    isExpired,
    maskSecret,
} from "@/page/feature/access-keys/model";
import { BillingCell } from "@/page/feature/billing-cell";
import {
    createDataTable,
    DataTable,
    type DataTableColumn,
    type DataTableController,
} from "@/page/feature/data-table";
import { DateTimeCell } from "@/page/feature/date-time-cell";

export function AccessKeyTable(props: {
    accessKeys: AccessKey[];
    groups: Group[];
    loading?: boolean;
    onEdit: (accessKey: AccessKey) => void;
    onDelete: (accessKey: AccessKey) => void;
    onToggle: (accessKey: AccessKey) => void;
    emptyView?: JSX.Element;
    children?: (table: DataTableController<AccessKey, number>) => JSX.Element;
}) {
    const i18n = useI18n();
    const columns = createMemo<DataTableColumn<AccessKey>[]>(() => [
        {
            id: "id",
            header: i18n.t("common.id"),
            cell: (key) => (
                <span class="font-mono text-xs tabular-nums text-muted-foreground">
                    {key.id}
                </span>
            ),
            sortable: true,
            sortValue: (key) => key.id,
            hideable: true,
        },
        {
            id: "name",
            header: i18n.t("accessKeys.name"),
            cell: (key) => (
                <div class="w-36 min-w-0">
                    <span class="truncate font-medium" title={key.name}>
                        {key.name}
                    </span>
                </div>
            ),
            sortable: true,
            sortValue: (key) => key.name.toLocaleLowerCase(),
            class: "w-36 max-w-36",
        },
        {
            id: "secret",
            header: i18n.t("accessKeys.secret"),
            cell: (key) => <SecretCell secret={key.secret} />,
            class: "w-64 max-w-64",
        },
        {
            id: "status",
            header: i18n.t("common.status"),
            cell: (key) => <StatusCell accessKey={key} />,
            sortable: true,
            sortValue: (key) => key.enabled,
            hideable: true,
        },
        {
            id: "group",
            header: i18n.t("accessKeys.group"),
            cell: (key) => (
                <GroupCell groups={props.groups} groupId={key.group_id} />
            ),
            class: "w-32 max-w-32",
        },
        {
            id: "billing",
            header: i18n.t("users.billing"),
            cell: (key) => (
                <BillingCell
                    usedUnits={key.lifetime_cost_units}
                    limitUnits={key.cost_limit_units}
                />
            ),
            sortable: true,
            sortValue: (key) => key.lifetime_cost_units,
            hideable: true,
            class: "w-40 max-w-40",
        },
        {
            id: "allowedModels",
            header: i18n.t("accessKeys.allowedModels"),
            cell: (key) => <ModelsCell models={key.allowed_models} />,
            hideable: true,
        },
        {
            id: "concurrency",
            header: i18n.t("accessKeys.concurrency"),
            cell: (key) => (
                <span class="text-xs tabular-nums text-muted-foreground">
                    {key.max_concurrency === null
                        ? i18n.t("common.unlimited")
                        : key.max_concurrency}
                </span>
            ),
            sortable: true,
            sortValue: (key) => key.max_concurrency ?? -1,
            hideable: true,
        },
        {
            id: "expiresAt",
            header: i18n.t("accessKeys.expiresAt"),
            cell: (key) => (
                <DateTimeCell
                    value={key.expires_at_ms}
                    empty={i18n.t("accessKeys.never")}
                />
            ),
            sortable: true,
            sortValue: (key) => key.expires_at_ms ?? Number.MAX_SAFE_INTEGER,
            hideable: true,
        },
        {
            id: "lastUsedAt",
            header: i18n.t("accessKeys.lastUsedAt"),
            cell: (key) => <DateTimeCell value={key.last_used_at_ms} />,
            sortable: true,
            sortValue: (key) => key.last_used_at_ms ?? -1,
            hideable: true,
        },
        {
            id: "createdAt",
            header: i18n.t("common.createdAt"),
            cell: (key) => <DateTimeCell value={key.created_at_ms} />,
            sortable: true,
            sortValue: (key) => key.created_at_ms,
            hideable: true,
            defaultVisible: false,
        },
        {
            id: "updatedAt",
            header: i18n.t("common.updatedAt"),
            cell: (key) => <DateTimeCell value={key.updated_at_ms} />,
            sortable: true,
            sortValue: (key) => key.updated_at_ms,
            hideable: true,
            defaultVisible: false,
        },
        {
            id: "actions",
            header: <span class="sr-only">{i18n.t("common.actions")}</span>,
            cell: (key) => (
                <AccessKeyActions
                    accessKey={key}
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
        rows: () => props.accessKeys,
        rowKey: (key: AccessKey) => key.id,
        columns,
        initialPageSize: 10,
        storageKey: "access-keys",
    });

    return (
        <DataTable.Root table={table}>
            {props.children?.(table)}
            <div class="hidden md:block">
                <DataTable.Table
                    class="min-w-[72rem]"
                    loading={props.loading}
                    emptyView={props.emptyView}
                    renderLoadingCell={(column, rowIndex) =>
                        loadingCell(column.id, rowIndex)
                    }
                />
            </div>
            <DataTable.Mobile<AccessKey, number>
                loading={props.loading}
                loadingView={<MobileSkeleton />}
                emptyView={props.emptyView}
                renderItem={(key) => (
                    <div class="flex min-w-0 items-start justify-between gap-3">
                        <div class="flex min-w-0 flex-col gap-1">
                            <p class="truncate text-sm font-medium">
                                {key.name}
                            </p>
                            <p class="font-mono text-xs text-muted-foreground">
                                {maskSecret(key.secret)}
                            </p>
                            <div class="flex flex-wrap items-center gap-2">
                                <StatusCell accessKey={key} />
                                <span class="text-xs text-muted-foreground">
                                    {groupLabel(props.groups, key.group_id)}
                                </span>
                            </div>
                        </div>
                        <AccessKeyActions
                            accessKey={key}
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

function SecretCell(props: { secret: string }) {
    const i18n = useI18n();
    const [open, setOpen] = createSignal(false);
    const longPress = createLongPress({ onTrigger: () => setOpen(true) });
    let anchor: HTMLButtonElement | undefined;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(props.secret);
            showToast({
                title: i18n.t("common.copied"),
                tone: "success",
                closeLabel: i18n.t("common.close"),
            });
        } catch {
            // Clipboard access needs a secure context, so open the plaintext
            // instead of pretending the copy worked.
            setOpen(true);
            showToast({
                title: i18n.t("accessKeys.copyFailed"),
                tone: "warning",
                closeLabel: i18n.t("common.close"),
            });
        }
    };
    return (
        <div class="flex min-w-0 items-center">
            <Popover.Root
                open={open()}
                onOpenChange={(next) => {
                    setOpen(next);
                    // Without a Popover.Trigger there is nothing for Kobalte to
                    // hand focus back to on close.
                    if (!next) anchor?.focus();
                }}
            >
                <Popover.Anchor
                    as="button"
                    ref={(element: HTMLButtonElement) => {
                        anchor = element;
                    }}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open()}
                    aria-label={i18n.t("accessKeys.copySecret")}
                    title={i18n.t("accessKeys.secretHint")}
                    class="min-w-0 shrink cursor-pointer truncate rounded-sm text-left font-mono text-xs select-none hover:underline hover:decoration-dotted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() => {
                        // The click that ends a hold must not also copy.
                        if (longPress.fired()) return;
                        void copy();
                    }}
                    onKeyDown={(event: KeyboardEvent) => {
                        if (event.key === "ArrowDown") {
                            event.preventDefault();
                            setOpen(true);
                        }
                    }}
                    {...longPress.handlers}
                >
                    {maskSecret(props.secret)}
                </Popover.Anchor>
                <Popover.Content class="w-auto">
                    <p class="pr-6 font-mono text-xs break-all">
                        {props.secret}
                    </p>
                    <Popover.CloseButton label={i18n.t("common.close")} />
                </Popover.Content>
            </Popover.Root>
            <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                aria-label={i18n.t("common.copy")}
                title={i18n.t("common.copy")}
                onClick={() => void copy()}
            >
                <Copy aria-hidden="true" />
            </Button>
        </div>
    );
}

function GroupCell(props: { groups: Group[]; groupId: number }) {
    const i18n = useI18n();
    const known = () =>
        props.groups.some((group) => group.id === props.groupId);
    return (
        <div class="w-32 min-w-0">
            <Show
                when={known()}
                fallback={
                    <Status variant="plain" tone="warning">
                        {i18n.t("accessKeys.groupUnavailable")}
                    </Status>
                }
            >
                <span class="truncate text-sm">
                    {groupLabel(props.groups, props.groupId)}
                </span>
            </Show>
        </div>
    );
}

function StatusCell(props: { accessKey: AccessKey }) {
    const i18n = useI18n();
    const expired = () => isExpired(props.accessKey, Date.now());
    return (
        <Status
            variant="plain"
            tone={
                expired()
                    ? "warning"
                    : props.accessKey.enabled
                      ? "success"
                      : "neutral"
            }
        >
            {expired()
                ? i18n.t("accessKeys.expired")
                : props.accessKey.enabled
                  ? i18n.t("status.enabled")
                  : i18n.t("status.disabled")}
        </Status>
    );
}

function ModelsCell(props: { models: string[] }) {
    const i18n = useI18n();
    return (
        <Show
            when={props.models.length > 0}
            fallback={
                <span class="text-xs text-muted-foreground">
                    {i18n.t("accessKeys.anyModel")}
                </span>
            }
        >
            <Tooltip.Root openDelay={250} closeDelay={50}>
                <Tooltip.Trigger
                    as="span"
                    tabIndex={0}
                    class="text-xs tabular-nums text-muted-foreground underline decoration-dotted"
                >
                    {i18n.t("accessKeys.modelCount", {
                        count: props.models.length,
                    })}
                </Tooltip.Trigger>
                <Tooltip.Content class="max-w-72 break-words">
                    {props.models.join(", ")}
                </Tooltip.Content>
            </Tooltip.Root>
        </Show>
    );
}

function loadingCell(columnId: string, rowIndex: number) {
    switch (columnId) {
        case "id":
            return <Skeleton class="h-3 w-5" />;
        case "name":
            return (
                <Skeleton
                    class={rowIndex % 2 === 0 ? "h-3.5 w-24" : "h-3.5 w-20"}
                />
            );
        case "secret":
            return <Skeleton class="h-3 w-40" />;
        case "status":
            return (
                <div class="flex items-center gap-1.5">
                    <Skeleton class="size-1.5 rounded-full" />
                    <Skeleton class="h-3 w-14" />
                </div>
            );
        case "billing":
            return (
                <div class="flex min-w-28 flex-col gap-1">
                    <Skeleton class="h-3 w-20" />
                    <Skeleton class="h-1.5 w-24" />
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
                            class={rowIndex % 2 === 0 ? "h-4 w-28" : "h-4 w-20"}
                        />
                        <Skeleton class="h-3 w-36" />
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

function AccessKeyActions(props: {
    accessKey: AccessKey;
    onEdit: (accessKey: AccessKey) => void;
    onDelete: (accessKey: AccessKey) => void;
    onToggle: (accessKey: AccessKey) => void;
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
                    <Dropdown.Item
                        onSelect={() => props.onToggle(props.accessKey)}
                    >
                        {props.accessKey.enabled ? (
                            <Ban aria-hidden="true" />
                        ) : (
                            <Check aria-hidden="true" />
                        )}
                        {props.accessKey.enabled
                            ? i18n.t("batch.disable")
                            : i18n.t("batch.enable")}
                    </Dropdown.Item>
                    <Dropdown.Item
                        onSelect={() => props.onEdit(props.accessKey)}
                    >
                        <Pencil aria-hidden="true" />
                        {i18n.t("common.edit")}
                    </Dropdown.Item>
                </Dropdown.Group>
                <Dropdown.Separator class="my-1 h-px bg-border" />
                <Dropdown.Group>
                    <Dropdown.Item
                        onSelect={() => props.onDelete(props.accessKey)}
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
