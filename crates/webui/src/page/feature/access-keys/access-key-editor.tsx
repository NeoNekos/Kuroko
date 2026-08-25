import { Show } from "solid-js";
import * as Sheet from "@/components/sheet";
import { showToast } from "@/components/toast";
import type { AccessKey, AccessKeyInput } from "@/lib/api/access-keys";
import type { Group } from "@/lib/api/groups";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import { AccessKeyForm } from "@/page/feature/access-keys/access-key-form";
import {
    createDiscardGuard,
    DiscardDialog,
} from "@/page/feature/discard-guard";

export type Editor = { resource?: AccessKey };

export function AccessKeyEditor(props: {
    editor: Editor | undefined;
    groups: Group[];
    onClose: () => void;
    onSubmit: (
        resource: AccessKey | undefined,
        input: AccessKeyInput,
    ) => Promise<void>;
}) {
    const i18n = useI18n();
    const rendered = createSticky(() => props.editor);
    const guard = createDiscardGuard({
        isCreate: () =>
            props.editor !== undefined && props.editor.resource === undefined,
        onClose: () => props.onClose(),
    });

    const submit = async (input: AccessKeyInput) => {
        const current = props.editor;
        if (!current) return;
        await props.onSubmit(current.resource, input);
        guard.closeImmediately();
        showToast({
            title: current.resource
                ? i18n.t("common.updated")
                : i18n.t("common.created"),
            description: current.resource?.name ?? input.name,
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
                                        ? i18n.t("accessKeys.edit")
                                        : i18n.t("accessKeys.create")}
                                </Sheet.Title>
                                <Sheet.Description>
                                    {i18n.t("accessKeys.formDescription")}
                                </Sheet.Description>
                            </Sheet.Header>
                            <Sheet.Body>
                                <AccessKeyForm
                                    accessKey={current.resource}
                                    groups={props.groups}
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
