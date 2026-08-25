import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { Button } from "@/components/button";
import * as NumberField from "@/components/number-field";
import * as TextField from "@/components/text-field";
import { asApiError } from "@/lib/api/client";
import type { ApiError } from "@/lib/api/errors";
import type { Group, GroupInput } from "@/lib/api/groups";
import { snapshotDraft } from "@/lib/drafts";
import { useI18n } from "@/lib/i18n";
import { byteLength } from "@/lib/text";
import { showErrorToast } from "@/page/feature/error-toast";

const MAX_NAME_BYTES = 128;
const MAX_DESCRIPTION_BYTES = 4096;
const MAX_MULTIPLIER = 1000;

const ownedFields = new Set(["name", "description", "multiplier"]);

type GroupFormProps = {
    group?: Group;
    onSubmit: (input: GroupInput) => Promise<void>;
    onCancel: () => void;
    onStateChange: (state: { dirty: boolean; submitting: boolean }) => void;
};

type FieldErrors = Record<string, string>;

function validationMessage(
    code: string,
    serverMessage: string,
    i18n: ReturnType<typeof useI18n>,
): string {
    const keys: Record<string, string> = {
        required: "validation.required",
        too_long: "validation.tooLong",
        invalid: "validation.invalid",
        conflict: "validation.conflict",
        out_of_range: "validation.invalid",
    };
    const key = keys[code];
    if (!key) return serverMessage;
    const translated = i18n.t(key);
    return translated === key ? serverMessage : translated;
}

function pointerField(pointer: string): string | undefined {
    if (!pointer.startsWith("/")) return undefined;
    return pointer.slice(1).replaceAll("~1", "/").replaceAll("~0", "~");
}

/**
 * Splits a server error into per-control messages plus whatever pointer this
 * form owns no control for. A toast is only warranted when something is not
 * attributable to a control — an error the user's input cannot explain.
 */
function mapApiError(
    error: ApiError,
    i18n: ReturnType<typeof useI18n>,
): { fields: FieldErrors; detail?: string; attributed: boolean } {
    const fields: FieldErrors = {};
    const unmatched: string[] = [];
    for (const [pointer, issue] of Object.entries(error.fields)) {
        const field = pointerField(pointer);
        const message = validationMessage(issue.code, issue.message, i18n);
        if (field && ownedFields.has(field)) {
            fields[field] = message;
        } else {
            unmatched.push(`${pointer}: ${message}`);
        }
    }
    return {
        fields,
        detail: unmatched.length > 0 ? unmatched.join(" ") : undefined,
        attributed: unmatched.length === 0 && Object.keys(fields).length > 0,
    };
}

export function GroupForm(props: GroupFormProps) {
    const i18n = useI18n();
    const isCreate = () => props.group === undefined;
    const [name, setName] = createSignal(props.group?.name ?? "");
    const [description, setDescription] = createSignal(
        props.group?.description ?? "",
    );
    const [multiplier, setMultiplier] = createSignal(
        (props.group?.multiplier ?? 1).toFixed(2),
    );
    const [busy, setBusy] = createSignal(false);
    const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});

    const baseline = snapshotDraft({
        name: props.group?.name ?? "",
        description: props.group?.description ?? "",
        multiplier: props.group?.multiplier ?? 1,
    });
    const draftSnapshot = createMemo(() =>
        snapshotDraft({
            name: name().trim(),
            description: description(),
            multiplier: Number(multiplier()),
        }),
    );
    const dirty = createMemo(() => draftSnapshot() !== baseline);

    createEffect(() => {
        props.onStateChange({ dirty: dirty(), submitting: busy() });
    });

    const clearField = (field: string) => {
        const current = fieldErrors();
        if (!(field in current)) return;
        const next = { ...current };
        delete next[field];
        setFieldErrors(next);
    };

    const validate = (): FieldErrors | undefined => {
        const errors: FieldErrors = {};
        const trimmed = name().trim();
        if (!trimmed) {
            errors.name = i18n.t("validation.required");
        } else if (byteLength(trimmed) > MAX_NAME_BYTES) {
            errors.name = i18n.t("validation.tooLong");
        }
        if (byteLength(description()) > MAX_DESCRIPTION_BYTES) {
            errors.description = i18n.t("validation.tooLong");
        }
        const value = Number(multiplier());
        if (
            !Number.isFinite(value) ||
            value < 0 ||
            value > MAX_MULTIPLIER ||
            Math.abs(value * 1_000_000 - Math.round(value * 1_000_000)) >
                0.000_001
        ) {
            errors.multiplier = i18n.t("validation.invalid");
        }
        return Object.keys(errors).length > 0 ? errors : undefined;
    };

    const submit = async (event: SubmitEvent) => {
        event.preventDefault();
        setFieldErrors({});
        const errors = validate();
        if (errors) {
            setFieldErrors(errors);
            return;
        }

        setBusy(true);
        try {
            await props.onSubmit({
                name: name().trim(),
                description: description(),
                multiplier: Number(multiplier()),
            });
        } catch (reason) {
            const mapped = mapApiError(asApiError(reason), i18n);
            setFieldErrors(mapped.fields);
            if (!mapped.attributed) showErrorToast(reason, i18n, mapped.detail);
        } finally {
            setBusy(false);
        }
    };

    return (
        <form class="flex min-h-full flex-col" onSubmit={submit}>
            <div class="flex flex-1 flex-col gap-6">
                <TextField.Root
                    required
                    validationState={fieldErrors().name ? "invalid" : "valid"}
                >
                    <TextField.Label>{i18n.t("groups.name")}</TextField.Label>
                    <TextField.Input
                        value={name()}
                        onInput={(event) => {
                            setName(event.currentTarget.value);
                            clearField("name");
                        }}
                        disabled={busy()}
                    />
                    <Show when={fieldErrors().name}>
                        <TextField.ErrorMessage>
                            {fieldErrors().name}
                        </TextField.ErrorMessage>
                    </Show>
                </TextField.Root>

                <TextField.Root
                    validationState={
                        fieldErrors().description ? "invalid" : "valid"
                    }
                >
                    <TextField.Label>
                        {i18n.t("groups.description")}
                    </TextField.Label>
                    <TextField.Input
                        value={description()}
                        onInput={(event) => {
                            setDescription(event.currentTarget.value);
                            clearField("description");
                        }}
                        disabled={busy()}
                    />
                    <Show when={fieldErrors().description}>
                        <TextField.ErrorMessage>
                            {fieldErrors().description}
                        </TextField.ErrorMessage>
                    </Show>
                </TextField.Root>

                <NumberField.Root
                    value={multiplier()}
                    onChange={(value) => {
                        setMultiplier(value);
                        clearField("multiplier");
                    }}
                    minValue={0}
                    maxValue={MAX_MULTIPLIER}
                    step={0.01}
                    validationState={
                        fieldErrors().multiplier ? "invalid" : "valid"
                    }
                    disabled={busy()}
                >
                    <NumberField.Label>
                        {i18n.t("groups.multiplier")}
                    </NumberField.Label>
                    <NumberField.Control>
                        <NumberField.Decrement />
                        <NumberField.Input
                            aria-label={i18n.t("groups.multiplier")}
                        />
                        <NumberField.Increment />
                    </NumberField.Control>
                    <NumberField.Description>
                        {i18n.t("groups.multiplierDescription")}
                    </NumberField.Description>
                    <Show when={fieldErrors().multiplier}>
                        <NumberField.ErrorMessage>
                            {fieldErrors().multiplier}
                        </NumberField.ErrorMessage>
                    </Show>
                </NumberField.Root>
            </div>
            <div class="mt-8 flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                <Button
                    type="button"
                    variant="ghost"
                    onClick={props.onCancel}
                    disabled={busy()}
                >
                    {i18n.t("common.cancel")}
                </Button>
                <Button type="submit" loading={busy()}>
                    {isCreate()
                        ? i18n.t("common.create")
                        : i18n.t("common.save")}
                </Button>
            </div>
        </form>
    );
}
