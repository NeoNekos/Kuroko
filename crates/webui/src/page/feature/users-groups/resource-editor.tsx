import { useBeforeLeave } from "@solidjs/router";
import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import * as AlertDialog from "@/components/alert-dialog";
import { Button } from "@/components/button";
import * as Checkbox from "@/components/checkbox";
import * as Sheet from "@/components/sheet";
import { showToast } from "@/components/toast";
import type { Group, GroupInput } from "@/lib/api/groups";
import type { User, UserInput } from "@/lib/api/users";
import {
    readConfirmationPreferences,
    writeConfirmationPreferences,
} from "@/lib/drafts";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import { GroupForm } from "@/page/feature/users-groups/group-form";
import { UserForm } from "@/page/feature/users-groups/user-form";

export type Editor =
    | { kind: "user"; resource?: User }
    | { kind: "group"; resource?: Group };

const initialDraftState = { dirty: false, submitting: false };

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
    const [draftState, setDraftState] = createSignal(initialDraftState);
    const [discardOpen, setDiscardOpen] = createSignal(false);
    const [doNotRemind, setDoNotRemind] = createSignal(false);
    const [continuation, setContinuation] = createSignal<
        (() => void) | undefined
    >();

    const isCreate = () =>
        props.editor !== undefined && props.editor.resource === undefined;
    const shouldWarn = () =>
        isCreate() &&
        draftState().dirty &&
        readConfirmationPreferences().warnOnCreateDiscard;

    const closeImmediately = () => {
        props.onClose();
        setDraftState(initialDraftState);
        setDiscardOpen(false);
        setDoNotRemind(false);
        setContinuation(undefined);
    };

    const requestClose = (next?: () => void) => {
        if (draftState().submitting) return;
        if (shouldWarn()) {
            setContinuation(() => next);
            setDoNotRemind(false);
            setDiscardOpen(true);
            return;
        }
        closeImmediately();
        next?.();
    };

    useBeforeLeave((event) => {
        if (!shouldWarn() || event.defaultPrevented) return;
        event.preventDefault();
        setContinuation(() => () => event.retry(true));
        setDoNotRemind(false);
        setDiscardOpen(true);
    });

    createEffect(() => {
        if (!shouldWarn()) return;
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("beforeunload", handleBeforeUnload);
        onCleanup(() =>
            window.removeEventListener("beforeunload", handleBeforeUnload),
        );
    });

    const confirmDiscard = () => {
        if (doNotRemind()) {
            writeConfirmationPreferences({
                version: 1,
                warnOnCreateDiscard: false,
            });
        }
        const next = continuation();
        closeImmediately();
        next?.();
    };

    const afterSubmit = (isUpdate: boolean, name: string) => {
        closeImmediately();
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
                    if (!open) requestClose();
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
                                            onCancel={() => requestClose()}
                                            onStateChange={setDraftState}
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
                                        onCancel={() => requestClose()}
                                        onStateChange={setDraftState}
                                    />
                                </Show>
                            </Sheet.Body>
                        </Sheet.Content>
                    )}
                </Show>
            </Sheet.Root>

            <AlertDialog.Root
                open={discardOpen()}
                onOpenChange={setDiscardOpen}
            >
                <AlertDialog.Content closeLabel={i18n.t("common.close")}>
                    <AlertDialog.Header>
                        <AlertDialog.Title>
                            {i18n.t("common.discardChanges")}
                        </AlertDialog.Title>
                        <AlertDialog.Description>
                            {i18n.t("common.discardDescription")}
                        </AlertDialog.Description>
                    </AlertDialog.Header>
                    <Checkbox.Root
                        checked={doNotRemind()}
                        onChange={setDoNotRemind}
                    >
                        <Checkbox.Control />
                        <Checkbox.Label>
                            {i18n.t("common.doNotRemindAgain")}
                        </Checkbox.Label>
                    </Checkbox.Root>
                    <AlertDialog.Footer>
                        <AlertDialog.Cancel
                            as={Button}
                            variant="outline"
                            onClick={() => setDiscardOpen(false)}
                        >
                            {i18n.t("common.cancel")}
                        </AlertDialog.Cancel>
                        <Button onClick={confirmDiscard}>
                            {i18n.t("common.discardChanges")}
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Content>
            </AlertDialog.Root>
        </>
    );
}
