import { Show } from "solid-js";
import * as Sheet from "@/components/sheet";
import { showToast } from "@/components/toast";
import type { Model, ModelInput } from "@/lib/api/models";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import {
    createDiscardGuard,
    DiscardDialog,
} from "@/page/feature/discard-guard";
import { ModelForm } from "@/page/feature/models/model-form";

export type Editor = { resource?: Model };

export function ModelEditor(props: {
    editor: Editor | undefined;
    onClose: () => void;
    onSubmit: (resource: Model | undefined, input: ModelInput) => Promise<void>;
}) {
    const i18n = useI18n();
    const rendered = createSticky(() => props.editor);
    const guard = createDiscardGuard({
        isCreate: () =>
            props.editor !== undefined && props.editor.resource === undefined,
        onClose: () => props.onClose(),
    });

    const submit = async (input: ModelInput) => {
        const current = props.editor;
        if (!current) return;
        await props.onSubmit(current.resource, input);
        guard.closeImmediately();
        showToast({
            title: current.resource
                ? i18n.t("common.updated")
                : i18n.t("common.created"),
            description: input.logical_model_id,
            tone: "success",
            closeLabel: i18n.t("common.close"),
        });
    };

    return (
        <>
            <Sheet.Root
                open={props.editor !== undefined}
                onOpenChange={(open) => {
                    if (!open) guard.requestClose();
                }}
            >
                <Show when={rendered()} keyed>
                    {(current) => (
                        <Sheet.Content
                            size="default"
                            closeLabel={i18n.t("common.close")}
                        >
                            <Sheet.Header>
                                <Sheet.Title>
                                    {current.resource
                                        ? i18n.t("models.edit")
                                        : i18n.t("models.create")}
                                </Sheet.Title>
                                <Sheet.Description>
                                    {i18n.t("models.formDescription")}
                                </Sheet.Description>
                            </Sheet.Header>
                            <Sheet.Body>
                                <ModelForm
                                    model={current.resource}
                                    onSubmit={submit}
                                    onCancel={() => guard.requestClose()}
                                    onStateChange={guard.setDraftState}
                                />
                            </Sheet.Body>
                        </Sheet.Content>
                    )}
                </Show>
            </Sheet.Root>

            <DiscardDialog
                open={guard.discardOpen()}
                doNotRemind={guard.doNotRemind()}
                onOpenChange={guard.setDiscardOpen}
                onDoNotRemind={guard.setDoNotRemind}
                onConfirm={guard.confirmDiscard}
            />
        </>
    );
}
