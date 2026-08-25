import { createEffect, createSignal, Show } from "solid-js";
import * as AlertDialog from "@/components/alert-dialog";
import { Button } from "@/components/button";
import * as TextField from "@/components/text-field";
import type { User } from "@/lib/api/users";
import { useI18n } from "@/lib/i18n";
import { createSticky } from "@/lib/sticky";
import { runBatch } from "@/page/feature/users-groups/batch";

export type QuotaTarget = {
    users: User[];
    initialValue: string;
    onApplied: () => void;
};

export function QuotaDialog(props: {
    target: QuotaTarget | undefined;
    onClose: () => void;
    onMutate: (user: User, costLimitUnits: number | null) => Promise<unknown>;
    onRefetch: () => unknown;
}) {
    const i18n = useI18n();
    const rendered = createSticky(() => props.target);
    const [value, setValue] = createSignal("");
    const [fieldError, setFieldError] = createSignal<string>();
    const [busy, setBusy] = createSignal(false);

    createEffect(() => {
        const target = props.target;
        if (target) {
            setValue(target.initialValue);
            setFieldError(undefined);
        }
    });

    const confirm = async () => {
        const target = props.target;
        if (!target) return;
        const raw = value().trim();
        const parsed = raw ? Number(raw) : null;
        if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
            setFieldError(i18n.t("validation.mustBeNonNegative"));
            return;
        }
        const costLimitUnits =
            parsed === null ? null : Math.round(parsed * 1_000_000);
        await runBatch({
            items: target.users,
            mutate: (user) => props.onMutate(user, costLimitUnits),
            refetch: props.onRefetch,
            onSuccess: () => {
                target.onApplied();
                props.onClose();
            },
            title: i18n.t("batch.quotaSuccess"),
            setBusy,
            i18n,
        });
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
                                {i18n.t("batch.quotaTitle")}
                            </AlertDialog.Title>
                            <AlertDialog.Description>
                                {i18n.t("batch.quotaDescription", {
                                    count: current.users.length,
                                })}
                            </AlertDialog.Description>
                        </AlertDialog.Header>
                        <TextField.Root
                            validationState={fieldError() ? "invalid" : "valid"}
                        >
                            <TextField.Label>
                                {i18n.t("users.costLimit")}
                            </TextField.Label>
                            <TextField.Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={value()}
                                onInput={(event) => {
                                    setValue(event.currentTarget.value);
                                    setFieldError(undefined);
                                }}
                                disabled={busy()}
                            />
                            <TextField.Description>
                                {i18n.t("users.costLimitDescription")}
                            </TextField.Description>
                            <Show when={fieldError()}>
                                <TextField.ErrorMessage>
                                    {fieldError()}
                                </TextField.ErrorMessage>
                            </Show>
                        </TextField.Root>
                        <AlertDialog.Footer>
                            <AlertDialog.Cancel
                                as={Button}
                                variant="outline"
                                disabled={busy()}
                            >
                                {i18n.t("common.cancel")}
                            </AlertDialog.Cancel>
                            <Button
                                onClick={() => void confirm()}
                                disabled={busy()}
                                loading={busy()}
                            >
                                {i18n.t("common.save")}
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Content>
                )}
            </Show>
        </AlertDialog.Root>
    );
}
