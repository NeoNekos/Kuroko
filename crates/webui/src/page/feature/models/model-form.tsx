import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { Button } from "@/components/button";
import * as TextField from "@/components/text-field";
import { asApiError } from "@/lib/api/client";
import type { Model, ModelInput } from "@/lib/api/models";
import { snapshotDraft } from "@/lib/drafts";
import { useI18n } from "@/lib/i18n";
import { byteLength } from "@/lib/text";
import { showErrorToast } from "@/page/feature/error-toast";
import { type FieldErrors, mapApiError } from "@/page/feature/form-errors";
import {
    formatPriceInput,
    parsePriceInput,
    priceIssue,
} from "@/page/feature/models/model";

const MAX_MODEL_ID_BYTES = 256;
const MAX_NAME_BYTES = 128;
const MAX_VENDOR_BYTES = 64;
const MAX_ICON_BYTES = 512;
const MAX_DESCRIPTION_BYTES = 4096;

/** Wire field name paired with the i18n label key the control renders. */
const PRICE_FIELDS = [
    ["input_price_per_mtok", "priceInput"],
    ["output_price_per_mtok", "priceOutput"],
    ["cache_write_price_per_mtok", "priceCacheWrite"],
    ["cache_read_price_per_mtok", "priceCacheRead"],
    ["image_price_per_mtok", "priceImage"],
] as const;

const ownedFields = new Set([
    "logical_model_id",
    "display_name",
    "description",
    "vendor",
    "icon",
    ...PRICE_FIELDS.map(([field]) => field),
]);

type ModelFormProps = {
    model?: Model;
    onSubmit: (input: ModelInput) => Promise<void>;
    onCancel: () => void;
    onStateChange: (state: { dirty: boolean; submitting: boolean }) => void;
};

export function ModelForm(props: ModelFormProps) {
    const i18n = useI18n();
    const isCreate = () => props.model === undefined;
    const [logicalModelId, setLogicalModelId] = createSignal(
        props.model?.logical_model_id ?? "",
    );
    const [displayName, setDisplayName] = createSignal(
        props.model?.display_name ?? "",
    );
    const [vendor, setVendor] = createSignal(props.model?.vendor ?? "");
    const [icon, setIcon] = createSignal(props.model?.icon ?? "");
    const [description, setDescription] = createSignal(
        props.model?.description ?? "",
    );
    const [prices, setPrices] = createSignal<Record<string, string>>(
        Object.fromEntries(
            PRICE_FIELDS.map(([field]) => [
                field,
                formatPriceInput(props.model?.[field] ?? 0),
            ]),
        ),
    );
    const [busy, setBusy] = createSignal(false);
    const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});

    const priceValues = () =>
        Object.fromEntries(
            PRICE_FIELDS.map(([field]) => [
                field,
                parsePriceInput(prices()[field] ?? ""),
            ]),
        ) as Record<(typeof PRICE_FIELDS)[number][0], number>;

    // `snapshotDraft` is a plain stringify, so this key order has to stay
    // aligned with the draft below or the form reads as permanently dirty.
    const baseline = snapshotDraft({
        logicalModelId: props.model?.logical_model_id ?? "",
        displayName: props.model?.display_name ?? "",
        vendor: props.model?.vendor ?? "",
        icon: props.model?.icon ?? "",
        description: props.model?.description ?? "",
        prices: PRICE_FIELDS.map(([field]) => props.model?.[field] ?? 0),
    });
    const draftSnapshot = createMemo(() =>
        snapshotDraft({
            logicalModelId: logicalModelId().trim(),
            displayName: displayName().trim(),
            vendor: vendor().trim(),
            icon: icon().trim(),
            description: description(),
            prices: PRICE_FIELDS.map(([field]) => priceValues()[field]),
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

    const setPrice = (field: string, value: string) => {
        setPrices({ ...prices(), [field]: value });
        clearField(field);
    };

    const validate = (): FieldErrors | undefined => {
        const errors: FieldErrors = {};
        const id = logicalModelId().trim();
        if (!id) {
            errors.logical_model_id = i18n.t("validation.required");
        } else if (byteLength(id) > MAX_MODEL_ID_BYTES) {
            errors.logical_model_id = i18n.t("validation.tooLong");
        }
        if (byteLength(displayName().trim()) > MAX_NAME_BYTES) {
            errors.display_name = i18n.t("validation.tooLong");
        }
        if (byteLength(vendor().trim()) > MAX_VENDOR_BYTES) {
            errors.vendor = i18n.t("validation.tooLong");
        }
        if (byteLength(icon().trim()) > MAX_ICON_BYTES) {
            errors.icon = i18n.t("validation.tooLong");
        }
        if (byteLength(description()) > MAX_DESCRIPTION_BYTES) {
            errors.description = i18n.t("validation.tooLong");
        }
        for (const [field] of PRICE_FIELDS) {
            const issue = priceIssue(prices()[field] ?? "");
            if (issue) errors[field] = i18n.t(`validation.${issue}`);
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
                logical_model_id: logicalModelId().trim(),
                display_name: displayName().trim(),
                description: description(),
                vendor: vendor().trim(),
                icon: icon().trim(),
                ...priceValues(),
            });
        } catch (reason) {
            const mapped = mapApiError(asApiError(reason), i18n, ownedFields);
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
                    validationState={
                        fieldErrors().logical_model_id ? "invalid" : "valid"
                    }
                >
                    <TextField.Label>
                        {i18n.t("models.logicalModelId")}
                    </TextField.Label>
                    <TextField.Input
                        class="font-mono"
                        value={logicalModelId()}
                        onInput={(event) => {
                            setLogicalModelId(event.currentTarget.value);
                            clearField("logical_model_id");
                        }}
                        autocomplete="off"
                        spellcheck={false}
                        disabled={busy()}
                    />
                    <TextField.Description>
                        {i18n.t("models.logicalModelIdDescription")}
                    </TextField.Description>
                    <Show when={fieldErrors().logical_model_id}>
                        <TextField.ErrorMessage>
                            {fieldErrors().logical_model_id}
                        </TextField.ErrorMessage>
                    </Show>
                </TextField.Root>

                <div class="grid gap-4 sm:grid-cols-2">
                    <PlainField
                        label={i18n.t("models.displayName")}
                        description={i18n.t("models.displayNameDescription")}
                        value={displayName()}
                        error={fieldErrors().display_name}
                        disabled={busy()}
                        onInput={(value) => {
                            setDisplayName(value);
                            clearField("display_name");
                        }}
                    />
                    <PlainField
                        label={i18n.t("models.vendor")}
                        description={i18n.t("models.vendorDescription")}
                        value={vendor()}
                        error={fieldErrors().vendor}
                        disabled={busy()}
                        onInput={(value) => {
                            setVendor(value);
                            clearField("vendor");
                        }}
                    />
                </div>

                <PlainField
                    label={i18n.t("models.icon")}
                    description={i18n.t("models.iconDescription")}
                    value={icon()}
                    error={fieldErrors().icon}
                    disabled={busy()}
                    onInput={(value) => {
                        setIcon(value);
                        clearField("icon");
                    }}
                />

                <TextField.Root
                    validationState={
                        fieldErrors().description ? "invalid" : "valid"
                    }
                >
                    <TextField.Label>
                        {i18n.t("models.description")}
                    </TextField.Label>
                    <TextField.TextArea
                        class="min-h-20"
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

                <fieldset class="flex flex-col gap-4 border-t pt-4">
                    <legend class="sr-only">{i18n.t("models.pricing")}</legend>
                    <div class="flex flex-col gap-1">
                        <p class="text-sm font-medium">
                            {i18n.t("models.pricing")}
                        </p>
                        <p class="text-xs text-muted-foreground">
                            {i18n.t("models.pricingDescription")}
                        </p>
                    </div>
                    <div class="grid gap-4 sm:grid-cols-2">
                        {PRICE_FIELDS.map(([field, labelKey]) => (
                            <PriceField
                                label={i18n.t(`models.${labelKey}`)}
                                value={prices()[field] ?? ""}
                                error={fieldErrors()[field]}
                                disabled={busy()}
                                onInput={(value) => setPrice(field, value)}
                            />
                        ))}
                    </div>
                </fieldset>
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

function PlainField(props: {
    label: string;
    description?: string;
    value: string;
    error?: string;
    disabled: boolean;
    onInput: (value: string) => void;
}) {
    return (
        <TextField.Root validationState={props.error ? "invalid" : "valid"}>
            <TextField.Label>{props.label}</TextField.Label>
            <TextField.Input
                value={props.value}
                onInput={(event) => props.onInput(event.currentTarget.value)}
                autocomplete="off"
                disabled={props.disabled}
            />
            <Show when={props.description}>
                <TextField.Description>
                    {props.description}
                </TextField.Description>
            </Show>
            <Show when={props.error}>
                <TextField.ErrorMessage>{props.error}</TextField.ErrorMessage>
            </Show>
        </TextField.Root>
    );
}

function PriceField(props: {
    label: string;
    value: string;
    error?: string;
    disabled: boolean;
    onInput: (value: string) => void;
}) {
    return (
        <TextField.Root validationState={props.error ? "invalid" : "valid"}>
            <TextField.Label>{props.label}</TextField.Label>
            <TextField.Input
                // Deliberately not `type="number"`: a controlled number input
                // reports an empty string for a half-typed value like `0.`, so
                // writing that back would swallow the decimal point as it is
                // typed. Keeping the raw text lets `priceIssue` judge it.
                type="text"
                inputmode="decimal"
                class="font-mono"
                value={props.value}
                onInput={(event) => props.onInput(event.currentTarget.value)}
                autocomplete="off"
                spellcheck={false}
                disabled={props.disabled}
            />
            <Show when={props.error}>
                <TextField.ErrorMessage>{props.error}</TextField.ErrorMessage>
            </Show>
        </TextField.Root>
    );
}
