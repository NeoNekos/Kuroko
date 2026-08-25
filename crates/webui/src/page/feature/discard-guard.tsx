import { useBeforeLeave } from "@solidjs/router";
import { createEffect, createSignal, onCleanup } from "solid-js";
import * as AlertDialog from "@/components/alert-dialog";
import { Button } from "@/components/button";
import * as Checkbox from "@/components/checkbox";
import {
    readConfirmationPreferences,
    writeConfirmationPreferences,
} from "@/lib/drafts";
import { useI18n } from "@/lib/i18n";

export type DraftState = { dirty: boolean; submitting: boolean };

const initialDraftState: DraftState = { dirty: false, submitting: false };

/**
 * Guards an editor against losing a draft. Only creation is guarded: an edit
 * can be reopened from the row it came from, while a discarded new resource is
 * gone. Navigation and tab close are covered too, because closing the sheet is
 * not the only way to lose the draft.
 */
export function createDiscardGuard(options: {
    isCreate: () => boolean;
    onClose: () => void;
}) {
    const [draftState, setDraftState] = createSignal(initialDraftState);
    const [discardOpen, setDiscardOpen] = createSignal(false);
    const [doNotRemind, setDoNotRemind] = createSignal(false);
    const [continuation, setContinuation] = createSignal<
        (() => void) | undefined
    >();

    const shouldWarn = () =>
        options.isCreate() &&
        draftState().dirty &&
        readConfirmationPreferences().warnOnCreateDiscard;

    const closeImmediately = () => {
        options.onClose();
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

    return {
        setDraftState,
        requestClose,
        closeImmediately,
        discardOpen,
        setDiscardOpen,
        doNotRemind,
        setDoNotRemind,
        confirmDiscard,
    };
}

export function DiscardDialog(props: {
    open: boolean;
    doNotRemind: boolean;
    onOpenChange: (open: boolean) => void;
    onDoNotRemind: (value: boolean) => void;
    onConfirm: () => void;
}) {
    const i18n = useI18n();
    return (
        <AlertDialog.Root open={props.open} onOpenChange={props.onOpenChange}>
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
                    checked={props.doNotRemind}
                    onChange={props.onDoNotRemind}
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
                        onClick={() => props.onOpenChange(false)}
                    >
                        {i18n.t("common.cancel")}
                    </AlertDialog.Cancel>
                    <Button onClick={props.onConfirm}>
                        {i18n.t("common.discardChanges")}
                    </Button>
                </AlertDialog.Footer>
            </AlertDialog.Content>
        </AlertDialog.Root>
    );
}
