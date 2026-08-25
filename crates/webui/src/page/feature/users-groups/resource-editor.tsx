import { Show } from "solid-js";
import * as Sheet from "@/components/sheet";
import { showToast } from "@/components/toast";
import type { Group, GroupInput } from "@/lib/api/groups";
import type { User, UserInput } from "@/lib/api/users";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import {
    createDiscardGuard,
    DiscardDialog,
} from "@/page/feature/discard-guard";
import { GroupForm } from "@/page/feature/users-groups/group-form";
import { UserForm } from "@/page/feature/users-groups/user-form";

export type Editor =
    | { kind: "user"; resource?: User }
    | { kind: "group"; resource?: Group };

export function ResourceEditor(props: {
    editor: Editor | undefined;
    groups: Group[];
    onClose: () => void;
    onSubmitUser: (
        resource: User | undefined,
        input: UserInput,
    ) => Promise<void>;
    onSubmitGroup: (
        resource: Group | undefined,
        input: GroupInput,
    ) => Promise<void>;
}) {
    const i18n = useI18n();
    const rendered = createSticky(() => props.editor);
    const guard = createDiscardGuard({
        isCreate: () =>
            props.editor !== undefined && props.editor.resource === undefined,
        onClose: () => props.onClose(),
    });

    const afterSubmit = (isUpdate: boolean, name: string) => {
        guard.closeImmediately();
        showToast({
            title: isUpdate
                ? i18n.t("common.updated")
                : i18n.t("common.created"),
            description: name,
            tone: "success",
            closeLabel: i18n.t("common.close"),
        });
    };

    const submitUser = async (input: UserInput) => {
        const current = props.editor;
        if (current?.kind !== "user") return;
        await props.onSubmitUser(current.resource, input);
        afterSubmit(
            current.resource !== undefined,
            current.resource?.username ?? input.username,
        );
    };

    const submitGroup = async (input: GroupInput) => {
        const current = props.editor;
        if (current?.kind !== "group") return;
        await props.onSubmitGroup(current.resource, input);
        afterSubmit(
            current.resource !== undefined,
            current.resource?.name ?? input.name,
        );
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
                                    {current.kind === "user"
                                        ? current.resource
                                            ? i18n.t("users.edit")
                                            : i18n.t("users.create")
                                        : current.resource
                                          ? i18n.t("groups.edit")
                                          : i18n.t("groups.create")}
                                </Sheet.Title>
                                <Sheet.Description>
                                    {current.kind === "user"
                                        ? i18n.t("users.formDescription")
                                        : i18n.t("groups.formDescription")}
                                </Sheet.Description>
                            </Sheet.Header>
                            <Sheet.Body>
                                <Show
                                    when={current.kind === "user"}
                                    fallback={
                                        <GroupForm
                                            group={
                                                current.kind === "group"
                                                    ? current.resource
                                                    : undefined
                                            }
                                            onSubmit={submitGroup}
                                            onCancel={() =>
                                                guard.requestClose()
                                            }
                                            onStateChange={guard.setDraftState}
                                        />
                                    }
                                >
                                    <UserForm
                                        user={
                                            current.kind === "user"
                                                ? current.resource
                                                : undefined
                                        }
                                        groups={props.groups}
                                        onSubmit={submitUser}
                                        onCancel={() => guard.requestClose()}
                                        onStateChange={guard.setDraftState}
                                    />
                                </Show>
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
