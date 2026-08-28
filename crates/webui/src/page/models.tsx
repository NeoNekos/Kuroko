import Plus from "lucide-solid/icons/plus";
import { createMemo, createResource, createSignal } from "solid-js";
import { Button } from "@/components/button";
import { PageHeader } from "@/components/page-header";
import {
    createModel,
    deleteModel,
    listModels,
    type Model,
    type ModelInput,
    updateModel,
} from "@/lib/api/models";
import { useI18n } from "@/lib/i18n";
import { filterModels } from "@/page/feature/models/model";
import { type Editor, ModelEditor } from "@/page/feature/models/model-editor";
import { ModelTable } from "@/page/feature/models/model-table";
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

export function ModelsPage() {
    const i18n = useI18n();
    const [query, setQuery] = createSignal("");
    const [models, { refetch }] = createResource(() => listModels());
    const [editor, setEditor] = createSignal<Editor>();
    const [deleteTarget, setDeleteTarget] = createSignal<DeleteTarget>();
    const [batchBusy, setBatchBusy] = createSignal(false);

    const items = () => models()?.items ?? [];
    const filtered = createMemo(() => filterModels(items(), query()));

    const refresh = () => {
        if (models.loading) return;
        void refetch();
    };

    const runModelBatch = (
        operation: BatchOperation,
        rows: Model[],
        clear: () => void,
    ) => {
        if (rows.length === 0 || batchBusy()) return;
        void runBatch({
            items: rows,
            mutate: (model) =>
                operation === "remove"
                    ? deleteModel(model.id)
                    : updateModel(model.id, {
                          enabled: operation === "enable",
                      }),
            refetch,
            onSuccess: clear,
            title: i18n.t(`batch.${operation}Success`),
            setBusy: setBatchBusy,
            i18n,
        });
    };

    const submit = async (resource: Model | undefined, input: ModelInput) => {
        if (resource) await updateModel(resource.id, input);
        else await createModel(input);
        await refetch();
    };

    const deleteModelTarget = (model: Model): DeleteTarget => ({
        name: model.logical_model_id,
        title: i18n.t("models.deleteTitle"),
        description: i18n.t("models.deleteConfirm"),
        confirm: async () => {
            await deleteModel(model.id);
            await refetch();
        },
    });

    return (
        <section class="flex w-full flex-col gap-4">
            <PageHeader
                title={i18n.t("models.title")}
                actions={
                    <Button size="sm" onClick={() => setEditor({})}>
                        <Plus data-icon="inline-start" aria-hidden="true" />
                        {i18n.t("models.create")}
                    </Button>
                }
            />

            <ModelTable
                models={filtered()}
                loading={models.loading}
                emptyView={
                    <ResourceEmptyState
                        error={models.error}
                        total={items().length}
                        emptyTitle={i18n.t("models.noModels")}
                        emptyDescription={i18n.t("models.createDescription")}
                        createLabel={i18n.t("models.create")}
                        onRetry={() => void refetch()}
                        onCreate={() => setEditor({})}
                        onClearQuery={() => setQuery("")}
                    />
                }
                onEdit={(model) => setEditor({ resource: model })}
                onDelete={(model) => setDeleteTarget(deleteModelTarget(model))}
                onToggle={(model) =>
                    runModelBatch(
                        model.enabled ? "disable" : "enable",
                        [model],
                        () => {},
                    )
                }
            >
                {(table) => (
                    <ResourceToolbar
                        table={table}
                        query={query()}
                        searchPlaceholder={i18n.t("models.searchPlaceholder")}
                        busy={batchBusy()}
                        loading={models.loading}
                        onQuery={setQuery}
                        onBatch={runModelBatch}
                        onRefresh={refresh}
                    />
                )}
            </ModelTable>

            <ModelEditor
                editor={editor()}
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
