import { createEffect, createSignal, Show } from "solid-js";
import * as AlertDialog from "@/components/alert-dialog";
import { Button } from "@/components/button";
import * as TextField from "@/components/text-field";
import { showToast } from "@/components/toast";
import type { Group } from "@/lib/api/groups";
import type { User } from "@/lib/api/users";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import { showErrorToast } from "@/page/feature/error-toast";

export type DeleteTarget =
    | { kind: "user"; resource: User }
    | { kind: "group"; resource: Group };

export function targetLabel(target: DeleteTarget): string {
    return target.kind === "user"
        ? target.resource.username
        : target.resource.name;
}

export function DeleteDialog(props: {
    target: DeleteTarget | undefined;
    onClose: () => void;
    onConfirm: (target: DeleteTarget) => Promise<void>;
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
        if (!target || name() !== targetLabel(target)) return;
        setBusy(true);
        try {
            const deletedName = targetLabel(target);
            await props.onConfirm(target);
            props.onClose();
            showToast({
                title: i18n.t("common.deleted"),
                description: deletedName,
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
                                {current.kind === "user"
                                    ? i18n.t("users.deleteTitle")
                                    : i18n.t("groups.deleteTitle")}
                            </AlertDialog.Title>
                            <AlertDialog.Description>
                                {current.kind === "user"
                                    ? i18n.t("users.deleteConfirm")
                                    : i18n.t("groups.deleteConfirm")}
                            </AlertDialog.Description>
                        </AlertDialog.Header>
                        <div class="flex flex-col gap-2">
                            <p class="font-mono text-sm">
                                {targetLabel(current)}
                            </p>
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
                                disabled={
                                    name() !== targetLabel(current) || busy()
                                }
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
