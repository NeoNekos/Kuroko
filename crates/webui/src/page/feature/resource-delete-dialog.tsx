import { createEffect, createSignal, Show } from "solid-js";
import * as AlertDialog from "@/components/alert-dialog";
import { Button } from "@/components/button";
import * as TextField from "@/components/text-field";
import { showToast } from "@/components/toast";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import { showErrorToast } from "@/page/feature/error-toast";

/**
 * Carries its own copy and action so the dialog stays resource-agnostic: the
 * page already knows which endpoint to call and which wording applies.
 */
export type DeleteTarget = {
    name: string;
    title: string;
    description: string;
    confirm: () => Promise<void>;
};

export function ResourceDeleteDialog(props: {
    target: DeleteTarget | undefined;
    onClose: () => void;
}) {
    const i18n = useI18n();
    const rendered = createSticky(() => props.target);
    const [name, setName] = createSignal("");
    const [busy, setBusy] = createSignal(false);

    createEffect(() => {
        if (props.target) setName("");
    });

    const confirm = async () => {
        const target = props.target;
        if (!target || name() !== target.name) return;
        setBusy(true);
        try {
            await target.confirm();
            props.onClose();
            showToast({
                title: i18n.t("common.deleted"),
                description: target.name,
                tone: "success",
                closeLabel: i18n.t("common.close"),
            });
        } catch (reason) {
            showErrorToast(reason, i18n);
        } finally {
            setBusy(false);
        }
    };

    return (
        <AlertDialog.Root
            open={props.target !== undefined}
            onOpenChange={(open) => {
                if (!open && !busy()) props.onClose();
            }}
        >
            <Show when={rendered()} keyed>
                {(current) => (
                    <AlertDialog.Content closeLabel={i18n.t("common.close")}>
                        <AlertDialog.Header>
                            <AlertDialog.Title>
                                {current.title}
                            </AlertDialog.Title>
                            <AlertDialog.Description>
                                {current.description}
                            </AlertDialog.Description>
                        </AlertDialog.Header>
                        <div class="flex flex-col gap-2">
                            <p class="font-mono text-sm">{current.name}</p>
                            <TextField.Root>
                                <TextField.Label>
                                    {i18n.t("common.confirmName")}
                                </TextField.Label>
                                <TextField.Input
                                    value={name()}
                                    onInput={(event) =>
                                        setName(event.currentTarget.value)
                                    }
                                    autocomplete="off"
                                    disabled={busy()}
                                />
                                <TextField.Description>
                                    {i18n.t("common.nameMustMatch")}
                                </TextField.Description>
                            </TextField.Root>
                        </div>
                        <AlertDialog.Footer>
                            <AlertDialog.Cancel
                                as={Button}
                                variant="outline"
                                disabled={busy()}
                            >
                                {i18n.t("common.cancel")}
                            </AlertDialog.Cancel>
                            <Button
                                variant="destructive"
                                disabled={name() !== current.name || busy()}
                                loading={busy()}
                                onClick={() => void confirm()}
                            >
                                {i18n.t("common.delete")}
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Content>
                )}
            </Show>
        </AlertDialog.Root>
    );
}
