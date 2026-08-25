import Ban from "lucide-solid/icons/ban";
import Check from "lucide-solid/icons/check";
import CircleDollarSign from "lucide-solid/icons/circle-dollar-sign";
import MoreHorizontal from "lucide-solid/icons/more-horizontal";
import Pencil from "lucide-solid/icons/pencil";
import Trash2 from "lucide-solid/icons/trash-2";
import UserIcon from "lucide-solid/icons/user";
import UserCog from "lucide-solid/icons/user-cog";
import UserShield from "lucide-solid/icons/user-shield";
import { createMemo, type JSX, Show } from "solid-js";
import { Button } from "@/components/button";
import * as Dropdown from "@/components/dropdown-menu";
import * as HoverCard from "@/components/hover-card";
import * as Progress from "@/components/progress";
import { Skeleton } from "@/components/skeleton";
import { Status } from "@/components/status";
import * as Tooltip from "@/components/tooltip";
import type { Group } from "@/lib/api/groups";
import type { User } from "@/lib/api/users";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, formatDateTime } from "@/lib/i18n/format";
import {
    createDataTable,
    DataTable,
    type DataTableColumn,
    type DataTableController,
} from "@/page/feature/data-table";
import { groupName } from "./model";

export interface UserTableProps {
    users: User[];
    groups: Group[];
    loading?: boolean;
    onEdit: (user: User) => void;
    onDelete: (user: User) => void;
    onToggle: (user: User) => void;
    onQuota: (user: User) => void;
    emptyView?: JSX.Element;
    children?: (table: DataTableController<User, number>) => JSX.Element;
}

export function UserTable(props: UserTableProps) {
    const i18n = useI18n();
    const roleLabel = (role: User["role"]) => i18n.t(`roles.${role}`);
    const columns = createMemo<DataTableColumn<User>[]>(() => [
        {
            id: "id",
            header: i18n.t("common.id"),
            cell: (user) => (
                <span class="font-mono text-xs tabular-nums text-muted-foreground">
                    {user.id}
                </span>
            ),
            sortable: true,
            sortValue: (user) => user.id,
            hideable: true,
        },
        {
            id: "username",
            header: i18n.t("auth.username"),
            cell: (user) => (
                <div class="w-36 min-w-0">
                    <span class="truncate font-medium" title={user.username}>
                        {user.username}
                    </span>
                </div>
            ),
            sortable: true,
            sortValue: (user) => user.username.toLocaleLowerCase(),
            class: "w-36 max-w-36",
        },
        {
            id: "enabled",
            header: i18n.t("common.status"),
            cell: (user) => (
                <Status
                    variant="plain"
                    tone={user.enabled ? "success" : "neutral"}
                >
                    {user.enabled
                        ? i18n.t("status.enabled")
                        : i18n.t("status.disabled")}
                </Status>
            ),
            sortable: true,
            sortValue: (user) => user.enabled,
            hideable: true,
        },
        {
            id: "billing",
            header: i18n.t("users.billing"),
            cell: (user) => <UserBillingCell user={user} />,
            sortable: true,
            sortValue: (user) => user.lifetime_cost_units,
            hideable: true,
            class: "w-40 max-w-40",
        },
        {
            id: "groups",
            header: i18n.t("groups.title"),
            cell: (user) => (
                <UserGroupsCell user={user} groups={props.groups} />
            ),
            class: "w-40 max-w-40",
        },
        {
            id: "role",
            header: i18n.t("users.role"),
            cell: (user) => (
                <RoleCell role={user.role} label={roleLabel(user.role)} />
            ),
            sortable: true,
            sortValue: (user) => user.role,
            hideable: true,
        },
        {
            id: "createdAt",
            header: i18n.t("common.createdAt"),
            cell: (user) => <DateTimeCell value={user.created_at_ms} />,
            sortable: true,
            sortValue: (user) => user.created_at_ms,
            hideable: true,
        },
        {
            id: "updatedAt",
            header: i18n.t("common.updatedAt"),
            cell: (user) => <DateTimeCell value={user.updated_at_ms} />,
            sortable: true,
            sortValue: (user) => user.updated_at_ms,
            hideable: true,
        },
        {
            id: "lastSeenAt",
            header: i18n.t("common.lastSeenAt"),
            cell: (user) => <DateTimeCell value={user.last_seen_at_ms} />,
            sortable: true,
            sortValue: (user) => user.last_seen_at_ms ?? -1,
            hideable: true,
        },
        {
            id: "actions",
            header: <span class="sr-only">{i18n.t("common.actions")}</span>,
            cell: (user) => (
                <UserActions
                    user={user}
                    onEdit={props.onEdit}
                    onDelete={props.onDelete}
                    onToggle={props.onToggle}
                    onQuota={props.onQuota}
                />
            ),
            class: "w-12",
            headerClass: "w-12",
        },
    ]);
    const table = createDataTable({
        rows: () => props.users,
        rowKey: (user: User) => user.id,
        columns,
        canSelect: (user) => user.role !== "root",
        initialPageSize: 10,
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
                        userLoadingCell(column.id, rowIndex)
                    }
                />
            </div>
            <DataTable.Mobile<User, number>
                loading={props.loading}
                loadingView={<UserMobileSkeleton />}
                emptyView={props.emptyView}
                renderItem={(user) => (
                    <div class="flex min-w-0 items-start justify-between gap-3">
                        <div class="flex min-w-0 flex-col gap-1">
                            <p class="truncate text-sm font-medium">
                                {user.username}
                            </p>
                            <p class="text-xs text-muted-foreground">
                                <RoleCell
                                    role={user.role}
                                    label={roleLabel(user.role)}
                                />{" "}
                                · #{user.id}
                            </p>
                            <div class="flex flex-wrap items-center gap-2">
                                <Status
                                    variant="plain"
                                    tone={user.enabled ? "success" : "neutral"}
                                >
                                    {user.enabled
                                        ? i18n.t("status.enabled")
                                        : i18n.t("status.disabled")}
                                </Status>
                                <span class="font-mono text-xs text-muted-foreground">
                                    {user.cost_limit_units === null
                                        ? i18n.t("common.unlimited")
                                        : formatCurrency(
                                              user.cost_limit_units / 1_000_000,
                                              i18n.locale(),
                                          )}
                                </span>
                            </div>
                        </div>
                        <UserActions
                            user={user}
                            onEdit={props.onEdit}
                            onDelete={props.onDelete}
                            onToggle={props.onToggle}
                            onQuota={props.onQuota}
                        />
                    </div>
                )}
            />
            <DataTable.Pagination loading={props.loading} />
        </DataTable.Root>
    );
}

function RoleCell(props: { role: User["role"]; label: string }) {
    return (
        <span class="inline-flex items-center gap-1.5">
            <RoleIcon role={props.role} />
            <span>{props.label}</span>
        </span>
    );
}

function RoleIcon(props: { role: User["role"] }) {
    const iconClass = "size-4 shrink-0 text-muted-foreground";
    switch (props.role) {
        case "root":
            return <UserShield class={iconClass} aria-hidden="true" />;
        case "admin":
            return <UserCog class={iconClass} aria-hidden="true" />;
        default:
            return <UserIcon class={iconClass} aria-hidden="true" />;
    }
}

function userLoadingCell(columnId: string, rowIndex: number) {
    switch (columnId) {
        case "id":
            return <Skeleton class="h-3 w-5" />;
        case "username":
            return (
                <div class="flex flex-col gap-1.5">
                    <Skeleton
                        class={rowIndex % 2 === 0 ? "h-3.5 w-24" : "h-3.5 w-20"}
                    />
                    <Skeleton class="h-3 w-12" />
                </div>
            );
        case "enabled":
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
        case "groups":
            return <Skeleton class="h-3 w-24" />;
        case "role":
            return <Skeleton class="h-3 w-12" />;
        case "createdAt":
        case "updatedAt":
        case "lastSeenAt":
            return <Skeleton class="h-3 w-28" />;
        case "actions":
            return <Skeleton class="ml-auto size-8 rounded-md" />;
        default:
            return <Skeleton class="h-3 w-20" />;
    }
}

function UserMobileSkeleton() {
    return (
        <div class="flex flex-col gap-2">
            {Array.from({ length: 5 }).map((_, rowIndex) => (
                <div class="flex min-w-0 items-start gap-2 rounded-lg border bg-card p-3">
                    <Skeleton class="mt-0.5 size-4" />
                    <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Skeleton
                            class={rowIndex % 2 === 0 ? "h-4 w-28" : "h-4 w-20"}
                        />
                        <Skeleton class="h-3 w-20" />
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

function UserGroupsCell(props: { user: User; groups: Group[] }) {
    const label = () =>
        props.user.group_ids
            .map((id) => groupName(props.groups, id))
            .join(", ");
    return (
        <Show when={label()}>
            {(groups) => (
                <div class="w-40 min-w-0">
                    <Tooltip.Root openDelay={250} closeDelay={50}>
                        <Tooltip.Trigger
                            as="span"
                            tabIndex={0}
                            class="inline-block max-w-full truncate align-middle text-left text-sm"
                        >
                            {groups()}
                        </Tooltip.Trigger>
                        <Tooltip.Content class="max-w-72 break-words">
                            {groups()}
                        </Tooltip.Content>
                    </Tooltip.Root>
                </div>
            )}
        </Show>
    );
}

function DateTimeCell(props: { value: number | null }) {
    const i18n = useI18n();
    const compact = () =>
        props.value == null
            ? i18n.t("common.notAvailable")
            : formatDateTime(props.value, i18n.locale());
    const precise = () =>
        props.value == null
            ? ""
            : new Intl.DateTimeFormat(i18n.locale(), {
                  dateStyle: "full",
                  timeStyle: "medium",
              }).format(props.value);
    return (
        <div class="max-w-40 min-w-0">
            <Tooltip.Root openDelay={250} closeDelay={50}>
                <Tooltip.Trigger
                    as="span"
                    tabIndex={0}
                    class="inline-block max-w-full truncate align-middle text-xs tabular-nums text-muted-foreground"
                >
                    {compact()}
                </Tooltip.Trigger>
                <Show when={props.value != null}>
                    <Tooltip.Content>{precise()}</Tooltip.Content>
                </Show>
            </Tooltip.Root>
        </div>
    );
}

function UserBillingCell(props: { user: User }) {
    const i18n = useI18n();
    const used = () => props.user.lifetime_cost_units / 1_000_000;
    const limit = () =>
        props.user.cost_limit_units === null
            ? null
            : props.user.cost_limit_units / 1_000_000;
    const percentage = () =>
        limit() === null || limit() === 0
            ? 0
            : Math.min(100, (used() / (limit() as number)) * 100);
    const remaining = () =>
        limit() === null ? null : Math.max(0, (limit() as number) - used());
    const currency = (value: number) => formatCurrency(value, i18n.locale());
    return (
        <HoverCard.Root openDelay={250} closeDelay={80}>
            <HoverCard.Trigger
                as="span"
                tabIndex={0}
                class="block w-36 cursor-default"
            >
                <div class="flex items-center justify-between gap-2 font-mono text-xs">
                    <span>{currency(used())}</span>
                    <span class="text-muted-foreground">
                        {limit() === null
                            ? i18n.t("common.unlimited")
                            : currency(limit() as number)}
                    </span>
                </div>
                <Progress.Root
                    value={percentage()}
                    aria-label={i18n.t("users.usedPercentage")}
                    class="mt-1.5"
                >
                    <Progress.Track>
                        <Progress.Fill />
                    </Progress.Track>
                </Progress.Root>
            </HoverCard.Trigger>
            <HoverCard.Content>
                <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-xs">
                    <dt class="text-background/70">
                        {i18n.t("users.usedPercentage")}
                    </dt>
                    <dd class="text-right font-medium tabular-nums">
                        {percentage().toFixed(2)}%
                    </dd>
                    <dt class="text-background/70">
                        {i18n.t("users.currentUsage")}
                    </dt>
                    <dd class="text-right font-mono">{currency(used())}</dd>
                    <dt class="text-background/70">
                        {i18n.t("users.remainingQuota")}
                    </dt>
                    <dd class="text-right font-mono">
                        {remaining() === null
                            ? i18n.t("common.unlimited")
                            : currency(remaining() as number)}
                    </dd>
                    <dt class="text-background/70">
                        {i18n.t("users.limitQuota")}
                    </dt>
                    <dd class="text-right font-mono">
                        {limit() === null
                            ? i18n.t("common.unlimited")
                            : currency(limit() as number)}
                    </dd>
                </dl>
            </HoverCard.Content>
        </HoverCard.Root>
    );
}

function UserActions(props: {
    user: User;
    onEdit: (user: User) => void;
    onDelete: (user: User) => void;
    onToggle: (user: User) => void;
    onQuota: (user: User) => void;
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
                        disabled={props.user.role === "root"}
                        onSelect={() => props.onToggle(props.user)}
                    >
                        {props.user.enabled ? (
                            <Ban aria-hidden="true" />
                        ) : (
                            <Check aria-hidden="true" />
                        )}
                        {props.user.enabled
                            ? i18n.t("batch.disable")
                            : i18n.t("batch.enable")}
                    </Dropdown.Item>
                    <Dropdown.Item onSelect={() => props.onQuota(props.user)}>
                        <CircleDollarSign aria-hidden="true" />
                        {i18n.t("batch.quota")}
                    </Dropdown.Item>
                    <Dropdown.Item onSelect={() => props.onEdit(props.user)}>
                        <Pencil aria-hidden="true" />
                        {i18n.t("common.edit")}
                    </Dropdown.Item>
                </Dropdown.Group>
                <Dropdown.Separator class="my-1 h-px bg-border" />
                <Dropdown.Group>
                    <Dropdown.Item
                        onSelect={() => props.onDelete(props.user)}
                        disabled={props.user.role === "root"}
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
