import CircleDollarSign from "lucide-solid/icons/circle-dollar-sign";
import Plus from "lucide-solid/icons/plus";
import {
    createEffect,
    createMemo,
    createResource,
    createSignal,
    on,
} from "solid-js";
import { Button } from "@/components/button";
import { PageHeader } from "@/components/page-header";
import * as Tabs from "@/components/tabs";
import {
    createGroup,
    deleteGroup,
    type Group,
    type GroupInput,
    listGroups,
    updateGroup,
} from "@/lib/api/groups";
import {
    createUser,
    deleteUser,
    listUsers,
    type User,
    type UserInput,
    updateUser,
} from "@/lib/api/users";
import { useI18n } from "@/lib/i18n";
import {
    type DeleteTarget,
    ResourceDeleteDialog,
} from "@/page/feature/resource-delete-dialog";
import { ResourceEmptyState } from "@/page/feature/resource-empty-state";
import {
    type BatchOperation,
    ResourceToolbar,
} from "@/page/feature/resource-toolbar";
import { runBatch } from "@/page/feature/users-groups/batch";
import { GroupTable } from "@/page/feature/users-groups/group-table";
import { filterGroups, filterUsers } from "@/page/feature/users-groups/model";
import {
    QuotaDialog,
    type QuotaTarget,
} from "@/page/feature/users-groups/quota-dialog";
import {
    type Editor,
    ResourceEditor,
} from "@/page/feature/users-groups/resource-editor";
import { UserTable } from "@/page/feature/users-groups/user-table";

type Tab = "users" | "groups";

export function UsersGroupsPage() {
    const i18n = useI18n();
    const [tab, setTab] = createSignal<Tab>("users");
    const [userQuery, setUserQuery] = createSignal("");
    const [groupQuery, setGroupQuery] = createSignal("");
    const [users, { refetch: refetchUsers }] = createResource(() =>
        listUsers(),
    );
    const [groups, { refetch: refetchGroups }] = createResource(() =>
        listGroups(),
    );
    const [editor, setEditor] = createSignal<Editor>();
    const [deleteTarget, setDeleteTarget] = createSignal<DeleteTarget>();
    const [quotaTarget, setQuotaTarget] = createSignal<QuotaTarget>();
    const [batchBusy, setBatchBusy] = createSignal(false);

    const userItems = () => users()?.items ?? [];
    const groupItems = () => groups()?.items ?? [];
    const filteredUsers = createMemo(() =>
        filterUsers(userItems(), userQuery()),
    );
    const filteredGroups = createMemo(() =>
        filterGroups(groupItems(), groupQuery()),
    );

    const refreshAll = () => {
        void refetchUsers();
        void refetchGroups();
    };

    // The two resources are interdependent: a user row renders its group names
    // and the editor offers the group list. Refresh both whenever the view
    // changes so neither side shows a resource the other has already dropped.
    createEffect(on(tab, refreshAll, { defer: true }));

    const currentTabLoading = () =>
        tab() === "users" ? users.loading : groups.loading;

    const refresh = () => {
        if (users.loading || groups.loading) return;
        refreshAll();
    };

    const runUserBatch = (
        operation: BatchOperation,
        rows: User[],
        clear: () => void,
    ) => {
        const eligible = rows.filter((user) => user.role !== "root");
        if (eligible.length === 0 || batchBusy()) return;
        void runBatch({
            items: eligible,
            mutate: (user) =>
                operation === "remove"
                    ? deleteUser(user.id)
                    : updateUser(user.id, { enabled: operation === "enable" }),
            refetch: refetchUsers,
            onSuccess: clear,
            title: i18n.t(`batch.${operation}Success`),
            setBusy: setBatchBusy,
            i18n,
        });
    };

    const runGroupBatch = (
        operation: BatchOperation,
        rows: Group[],
        clear: () => void,
    ) => {
        if (rows.length === 0 || batchBusy()) return;
        void runBatch({
            items: rows,
            mutate: (group) =>
                operation === "remove"
                    ? deleteGroup(group.id)
                    : updateGroup(group.id, {
                          enabled: operation === "enable",
                      }),
            refetch: refetchGroups,
            onSuccess: clear,
            title: i18n.t(`batch.${operation}Success`),
            setBusy: setBatchBusy,
            i18n,
        });
    };

    const openQuotaBatch = (rows: User[], clear: () => void) => {
        const eligible = rows.filter((user) => user.role !== "root");
        if (eligible.length === 0) return;
        setQuotaTarget({ users: eligible, initialValue: "", onApplied: clear });
    };

    const openSingleUserQuota = (user: User) => {
        setQuotaTarget({
            users: [user],
            initialValue:
                user.cost_limit_units === null
                    ? ""
                    : String(user.cost_limit_units / 1_000_000),
            onApplied: () => {},
        });
    };

    const submitUser = async (resource: User | undefined, input: UserInput) => {
        if (resource) await updateUser(resource.id, input);
        else await createUser(input);
        await refetchUsers();
    };

    const submitGroup = async (
        resource: Group | undefined,
        input: GroupInput,
    ) => {
        if (resource) await updateGroup(resource.id, input);
        else await createGroup(input);
        await refetchGroups();
    };

    const deleteUserTarget = (user: User): DeleteTarget => ({
        name: user.username,
        title: i18n.t("users.deleteTitle"),
        description: i18n.t("users.deleteConfirm"),
        confirm: async () => {
            await deleteUser(user.id);
            await refetchUsers();
        },
    });

    const deleteGroupTarget = (group: Group): DeleteTarget => ({
        name: group.name,
        title: i18n.t("groups.deleteTitle"),
        description: i18n.t("groups.deleteConfirm"),
        confirm: async () => {
            await deleteGroup(group.id);
            await refetchGroups();
        },
    });

    return (
        <section class="flex w-full flex-col gap-4">
            <Tabs.Root
                class="gap-4"
                value={tab()}
                onChange={(value) => setTab(value as Tab)}
            >
                <PageHeader
                    title={i18n.t("nav.usersGroups")}
                    actions={
                        <Button
                            size="sm"
                            onClick={() =>
                                setEditor(
                                    tab() === "users"
                                        ? { kind: "user" }
                                        : { kind: "group" },
                                )
                            }
                        >
                            <Plus data-icon="inline-start" aria-hidden="true" />
                            {tab() === "users"
                                ? i18n.t("users.create")
                                : i18n.t("groups.create")}
                        </Button>
                    }
                />
                <Tabs.List>
                    <Tabs.Trigger value="users">
                        {i18n.t("users.title")}
                    </Tabs.Trigger>
                    <Tabs.Trigger value="groups">
                        {i18n.t("groups.title")}
                    </Tabs.Trigger>
                </Tabs.List>

                <Tabs.Content value="users">
                    <div class="flex flex-col gap-4">
                        <UserTable
                            users={filteredUsers()}
                            groups={groupItems()}
                            loading={users.loading}
                            emptyView={
                                <ResourceEmptyState
                                    error={users.error}
                                    total={userItems().length}
                                    emptyTitle={i18n.t("users.noUsers")}
                                    emptyDescription={i18n.t(
                                        "users.createDescription",
                                    )}
                                    createLabel={i18n.t("users.create")}
                                    onRetry={() => void refetchUsers()}
                                    onCreate={() => setEditor({ kind: "user" })}
                                    onClearQuery={() => setUserQuery("")}
                                />
                            }
                            onEdit={(user) =>
                                setEditor({ kind: "user", resource: user })
                            }
                            onDelete={(user) =>
                                setDeleteTarget(deleteUserTarget(user))
                            }
                            onToggle={(user) =>
                                runUserBatch(
                                    user.enabled ? "disable" : "enable",
                                    [user],
                                    () => {},
                                )
                            }
                            onQuota={openSingleUserQuota}
                        >
                            {(table) => (
                                <ResourceToolbar
                                    table={table}
                                    query={userQuery()}
                                    searchPlaceholder={i18n.t(
                                        "users.searchPlaceholder",
                                    )}
                                    busy={batchBusy()}
                                    loading={currentTabLoading()}
                                    onQuery={setUserQuery}
                                    onBatch={runUserBatch}
                                    onRefresh={refresh}
                                    leading={
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            disabled={batchBusy()}
                                            onClick={() =>
                                                openQuotaBatch(
                                                    table.selection().rows,
                                                    table.clearSelection,
                                                )
                                            }
                                        >
                                            <CircleDollarSign
                                                data-icon="inline-start"
                                                aria-hidden="true"
                                            />
                                            {i18n.t("batch.quota")}
                                        </Button>
                                    }
                                />
                            )}
                        </UserTable>
                    </div>
                </Tabs.Content>

                <Tabs.Content value="groups">
                    <div class="flex flex-col gap-4">
                        <GroupTable
                            groups={filteredGroups()}
                            loading={groups.loading}
                            emptyView={
                                <ResourceEmptyState
                                    error={groups.error}
                                    total={groupItems().length}
                                    emptyTitle={i18n.t("groups.noGroups")}
                                    emptyDescription={i18n.t(
                                        "groups.createDescription",
                                    )}
                                    createLabel={i18n.t("groups.create")}
                                    onRetry={() => void refetchGroups()}
                                    onCreate={() =>
                                        setEditor({ kind: "group" })
                                    }
                                    onClearQuery={() => setGroupQuery("")}
                                />
                            }
                            onEdit={(group) =>
                                setEditor({
                                    kind: "group",
                                    resource: group,
                                })
                            }
                            onDelete={(group) =>
                                setDeleteTarget(deleteGroupTarget(group))
                            }
                            onToggle={(group) =>
                                runGroupBatch(
                                    group.enabled ? "disable" : "enable",
                                    [group],
                                    () => {},
                                )
                            }
                        >
                            {(table) => (
                                <ResourceToolbar
                                    table={table}
                                    query={groupQuery()}
                                    searchPlaceholder={i18n.t(
                                        "groups.searchPlaceholder",
                                    )}
                                    busy={batchBusy()}
                                    loading={currentTabLoading()}
                                    onQuery={setGroupQuery}
                                    onBatch={runGroupBatch}
                                    onRefresh={refresh}
                                />
                            )}
                        </GroupTable>
                    </div>
                </Tabs.Content>
            </Tabs.Root>

            <ResourceEditor
                editor={editor()}
                groups={groupItems()}
                onClose={() => setEditor(undefined)}
                onSubmitUser={submitUser}
                onSubmitGroup={submitGroup}
            />

            <ResourceDeleteDialog
                target={deleteTarget()}
                onClose={() => setDeleteTarget(undefined)}
            />

            <QuotaDialog
                target={quotaTarget()}
                onClose={() => setQuotaTarget(undefined)}
                onMutate={(user, costLimitUnits) =>
                    updateUser(user.id, { cost_limit_units: costLimitUnits })
                }
                onRefetch={refetchUsers}
            />
        </section>
    );
}
