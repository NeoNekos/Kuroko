import Plus from "lucide-solid/icons/plus";
import { createMemo, createResource, createSignal } from "solid-js";
import { Button } from "@/components/button";
import { PageHeader } from "@/components/page-header";
import {
    type AccessKey,
    type AccessKeyInput,
    createAccessKey,
    deleteAccessKey,
    listAccessKeys,
    updateAccessKey,
} from "@/lib/api/access-keys";
import { listOwnGroups } from "@/lib/api/groups";
import { useI18n } from "@/lib/i18n";
import {
    AccessKeyEditor,
    type Editor,
} from "@/page/feature/access-keys/access-key-editor";
import { AccessKeyTable } from "@/page/feature/access-keys/access-key-table";
import { filterAccessKeys } from "@/page/feature/access-keys/model";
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

export function AccessKeysPage() {
    const i18n = useI18n();
    const [query, setQuery] = createSignal("");
    const [accessKeys, { refetch: refetchAccessKeys }] = createResource(() =>
        listAccessKeys(),
    );
    const [groups, { refetch: refetchGroups }] = createResource(() =>
        listOwnGroups(),
    );
    const [editor, setEditor] = createSignal<Editor>();
    const [deleteTarget, setDeleteTarget] = createSignal<DeleteTarget>();
    const [batchBusy, setBatchBusy] = createSignal(false);

    const keyItems = () => accessKeys()?.items ?? [];
    const groupItems = () => groups()?.items ?? [];
    const filtered = createMemo(() => filterAccessKeys(keyItems(), query()));

    const refresh = () => {
        if (accessKeys.loading || groups.loading) return;
        void refetchAccessKeys();
        void refetchGroups();
    };

    const runKeyBatch = (
        operation: BatchOperation,
        rows: AccessKey[],
        clear: () => void,
    ) => {
        if (rows.length === 0 || batchBusy()) return;
        void runBatch({
            items: rows,
            mutate: (key) =>
                operation === "remove"
                    ? deleteAccessKey(key.id)
                    : updateAccessKey(key.id, {
                          enabled: operation === "enable",
                      }),
            refetch: refetchAccessKeys,
            onSuccess: clear,
            title: i18n.t(`batch.${operation}Success`),
            setBusy: setBatchBusy,
            i18n,
        });
    };

    const submit = async (
        resource: AccessKey | undefined,
        input: AccessKeyInput,
    ) => {
        if (resource) await updateAccessKey(resource.id, input);
        else await createAccessKey(input);
        await refetchAccessKeys();
    };

    const deleteKeyTarget = (key: AccessKey): DeleteTarget => ({
        name: key.name,
        title: i18n.t("accessKeys.deleteTitle"),
        description: i18n.t("accessKeys.deleteConfirm"),
        confirm: async () => {
            await deleteAccessKey(key.id);
            await refetchAccessKeys();
        },
    });

    return (
        <section class="flex w-full flex-col gap-4">
            <PageHeader
                title={i18n.t("accessKeys.title")}
                actions={
                    <Button size="sm" onClick={() => setEditor({})}>
                        <Plus data-icon="inline-start" aria-hidden="true" />
                        {i18n.t("accessKeys.create")}
                    </Button>
                }
            />

            <AccessKeyTable
                accessKeys={filtered()}
                groups={groupItems()}
                loading={accessKeys.loading}
                emptyView={
                    <ResourceEmptyState
                        error={accessKeys.error}
                        total={keyItems().length}
                        emptyTitle={i18n.t("accessKeys.noAccessKeys")}
                        emptyDescription={i18n.t(
                            "accessKeys.createDescription",
                        )}
                        createLabel={i18n.t("accessKeys.create")}
                        onRetry={() => void refetchAccessKeys()}
                        onCreate={() => setEditor({})}
                        onClearQuery={() => setQuery("")}
                    />
                }
                onEdit={(key) => setEditor({ resource: key })}
                onDelete={(key) => setDeleteTarget(deleteKeyTarget(key))}
                onToggle={(key) =>
                    runKeyBatch(
                        key.enabled ? "disable" : "enable",
                        [key],
                        () => {},
                    )
                }
            >
                {(table) => (
                    <ResourceToolbar
                        table={table}
                        query={query()}
                        searchPlaceholder={i18n.t(
                            "accessKeys.searchPlaceholder",
                        )}
                        busy={batchBusy()}
                        loading={accessKeys.loading}
                        onQuery={setQuery}
                        onBatch={runKeyBatch}
                        onRefresh={refresh}
                    />
                )}
            </AccessKeyTable>

            <AccessKeyEditor
                editor={editor()}
                groups={groupItems()}
                onClose={() => setEditor(undefined)}
                onSubmit={submit}
            />

            <ResourceDeleteDialog
                target={deleteTarget()}
                onClose={() => setDeleteTarget(undefined)}
            />
        </section>
    );
}
