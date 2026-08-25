import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { Button } from "@/components/button";
import * as NumberField from "@/components/number-field";
import * as Select from "@/components/select";
import * as TextField from "@/components/text-field";
import type { AccessKey, AccessKeyInput } from "@/lib/api/access-keys";
import { asApiError } from "@/lib/api/client";
import type { Group } from "@/lib/api/groups";
import { snapshotDraft } from "@/lib/drafts";
import { useI18n } from "@/lib/i18n";
import { byteLength } from "@/lib/text";
import { parseModelList } from "@/page/feature/access-keys/model";
import { DateTimeField } from "@/page/feature/date-time-field";
import { showErrorToast } from "@/page/feature/error-toast";
import { type FieldErrors, mapApiError } from "@/page/feature/form-errors";

const MAX_NAME_BYTES = 128;
const MAX_MODEL_ID_BYTES = 256;
const MAX_ALLOWED_MODELS = 256;

const ownedFields = new Set([
    "name",
    "group_id",
    "allowed_models",
    "cost_limit_units",
    "max_concurrency",
    "expires_at_ms",
]);

type AccessKeyFormProps = {
    accessKey?: AccessKey;
    groups: Group[];
    onSubmit: (input: AccessKeyInput) => Promise<void>;
    onCancel: () => void;
    onStateChange: (state: { dirty: boolean; submitting: boolean }) => void;
};

type GroupOption = { id: number; name: string; enabled: boolean };

export function AccessKeyForm(props: AccessKeyFormProps) {
    const i18n = useI18n();
    const isCreate = () => props.accessKey === undefined;
    const [name, setName] = createSignal(props.accessKey?.name ?? "");
    const [groupId, setGroupId] = createSignal<number | undefined>(
        props.accessKey?.group_id,
    );
    const [models, setModels] = createSignal(
        (props.accessKey?.allowed_models ?? []).join("\n"),
    );
    const [costLimit, setCostLimit] = createSignal(
        props.accessKey?.cost_limit_units == null
            ? ""
            : String(props.accessKey.cost_limit_units / 1_000_000),
    );
    const [maxConcurrency, setMaxConcurrency] = createSignal(
        props.accessKey?.max_concurrency == null
            ? ""
            : String(props.accessKey.max_concurrency),
    );
    const [expiresAt, setExpiresAt] = createSignal<number | null>(
        props.accessKey?.expires_at_ms ?? null,
    );
    const [busy, setBusy] = createSignal(false);
    const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});

    const baseline = snapshotDraft({
        name: props.accessKey?.name ?? "",
        groupId: props.accessKey?.group_id ?? null,
        models: props.accessKey?.allowed_models ?? [],
        costLimit: props.accessKey?.cost_limit_units ?? null,
        maxConcurrency: props.accessKey?.max_concurrency ?? null,
        expiresAt: props.accessKey?.expires_at_ms ?? null,
    });

    const draftSnapshot = createMemo(() =>
        snapshotDraft({
            name: name().trim(),
            groupId: groupId() ?? null,
            models: parseModelList(models()),
            costLimit: costLimit().trim()
                ? Math.round(Number(costLimit()) * 1_000_000)
                : null,
            maxConcurrency: maxConcurrency().trim()
                ? Number(maxConcurrency())
                : null,
            expiresAt: expiresAt(),
        }),
    );
    const dirty = createMemo(() => draftSnapshot() !== baseline);

    createEffect(() => {
        props.onStateChange({ dirty: dirty(), submitting: busy() });
    });

    // A key can outlive the grant it points at. The stale id stays selectable
    // so the control is never blank, but saving requires picking a live group.
    const groupOptions = createMemo<GroupOption[]>(() => {
        const known: GroupOption[] = props.groups.map((group) => ({
            id: group.id,
            name: group.name,
            enabled: group.enabled,
        }));
        const selected = groupId();
        if (
            selected !== undefined &&
            !known.some((option) => option.id === selected)
        ) {
            known.push({
                id: selected,
                name: i18n.t("groups.deletedGroup", { id: selected }),
                enabled: false,
            });
        }
        return known.sort((a, b) => a.id - b.id);
    });
    const selectedGroup = createMemo(() =>
        groupOptions().find((option) => option.id === groupId()),
    );
    const groupUnavailable = createMemo(() => {
        const selected = groupId();
        return (
            selected !== undefined &&
            !props.groups.some((group) => group.id === selected)
        );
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
        if (groupId() === undefined) {
            errors.group_id = i18n.t("validation.required");
        } else if (groupUnavailable()) {
            errors.group_id = i18n.t("accessKeys.groupUnavailableHint");
        }
        const list = parseModelList(models());
        if (list.length > MAX_ALLOWED_MODELS) {
            errors.allowed_models = i18n.t("validation.tooManyItems");
        } else if (
            list.some((model) => byteLength(model) > MAX_MODEL_ID_BYTES)
        ) {
            errors.allowed_models = i18n.t("validation.tooLong");
        } else if (new Set(list).size !== list.length) {
            errors.allowed_models = i18n.t("validation.duplicateItems");
        }
        const rawLimit = costLimit().trim();
        if (rawLimit) {
            const value = Number(rawLimit);
            if (!Number.isFinite(value) || value < 0) {
                errors.cost_limit_units = i18n.t(
                    "validation.mustBeNonNegative",
                );
            }
        }
        const rawConcurrency = maxConcurrency().trim();
        if (rawConcurrency) {
            const value = Number(rawConcurrency);
            if (!Number.isInteger(value) || value < 1) {
                errors.max_concurrency = i18n.t("validation.mustBePositive");
            }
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
        const selected = groupId();
        if (selected === undefined) return;
        const rawLimit = costLimit().trim();
        setBusy(true);
        try {
            await props.onSubmit({
                name: name().trim(),
                group_id: selected,
                allowed_models: parseModelList(models()),
                cost_limit_units: rawLimit
                    ? Math.round(Number(rawLimit) * 1_000_000)
                    : null,
                max_concurrency: maxConcurrency().trim()
                    ? Number(maxConcurrency())
                    : null,
                expires_at_ms: expiresAt(),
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
                    validationState={fieldErrors().name ? "invalid" : "valid"}
                >
                    <TextField.Label>
                        {i18n.t("accessKeys.name")}
                    </TextField.Label>
                    <TextField.Input
                        value={name()}
                        onInput={(event) => {
                            setName(event.currentTarget.value);
                            clearField("name");
                        }}
                        autocomplete="off"
                        disabled={busy()}
                    />
                    <TextField.Description>
                        {i18n.t("accessKeys.nameDescription")}
                    </TextField.Description>
                    <Show when={fieldErrors().name}>
                        <TextField.ErrorMessage>
                            {fieldErrors().name}
                        </TextField.ErrorMessage>
                    </Show>
                </TextField.Root>

                <Select.Root<GroupOption>
                    required
                    options={groupOptions()}
                    optionValue="id"
                    optionTextValue="name"
                    placeholder={i18n.t("accessKeys.selectGroup")}
                    value={selectedGroup() ?? null}
                    onChange={(option) => {
                        setGroupId(option?.id);
                        clearField("group_id");
                    }}
                    disabled={busy()}
                    validationState={
                        fieldErrors().group_id ? "invalid" : "valid"
                    }
                    itemComponent={(itemProps) => (
                        <Select.Item item={itemProps.item}>
                            {itemProps.item.rawValue.name}
                        </Select.Item>
                    )}
                >
                    <Select.Label>{i18n.t("accessKeys.group")}</Select.Label>
                    <Select.Trigger aria-label={i18n.t("accessKeys.group")}>
                        <Select.Value>{selectedGroup()?.name}</Select.Value>
                    </Select.Trigger>
                    <Select.Content />
                    <Show
                        when={fieldErrors().group_id}
                        fallback={
                            <Select.Description>
                                {groupOptions().length === 0
                                    ? i18n.t("accessKeys.noSelectableGroups")
                                    : i18n.t("accessKeys.groupDescription")}
                            </Select.Description>
                        }
                    >
                        <Select.ErrorMessage>
                            {fieldErrors().group_id}
                        </Select.ErrorMessage>
                    </Show>
                </Select.Root>

                <div class="grid gap-4 sm:grid-cols-2">
                    <TextField.Root
                        validationState={
                            fieldErrors().cost_limit_units ? "invalid" : "valid"
                        }
                    >
                        <TextField.Label>
                            {i18n.t("users.costLimit")}
                        </TextField.Label>
                        <TextField.Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={costLimit()}
                            onInput={(event) => {
                                setCostLimit(event.currentTarget.value);
                                clearField("cost_limit_units");
                            }}
                            disabled={busy()}
                        />
                        <TextField.Description>
                            {i18n.t("users.costLimitDescription")}
                        </TextField.Description>
                        <Show when={fieldErrors().cost_limit_units}>
                            <TextField.ErrorMessage>
                                {fieldErrors().cost_limit_units}
                            </TextField.ErrorMessage>
                        </Show>
                    </TextField.Root>

                    <NumberField.Root
                        value={maxConcurrency()}
                        onChange={(value) => {
                            setMaxConcurrency(value);
                            clearField("max_concurrency");
                        }}
                        minValue={1}
                        step={1}
                        validationState={
                            fieldErrors().max_concurrency ? "invalid" : "valid"
                        }
                        disabled={busy()}
                    >
                        <NumberField.Label>
                            {i18n.t("users.maxConcurrency")}
                        </NumberField.Label>
                        <NumberField.Control>
                            <NumberField.Decrement />
                            <NumberField.Input
                                aria-label={i18n.t("users.maxConcurrency")}
                            />
                            <NumberField.Increment />
                        </NumberField.Control>
                        <NumberField.Description>
                            {i18n.t("users.maxConcurrencyDescription")}
                        </NumberField.Description>
                        <Show when={fieldErrors().max_concurrency}>
                            <NumberField.ErrorMessage>
                                {fieldErrors().max_concurrency}
                            </NumberField.ErrorMessage>
                        </Show>
                    </NumberField.Root>
                </div>

                <DateTimeField
                    label={i18n.t("accessKeys.expiresAt")}
                    description={i18n.t("accessKeys.expiresAtDescription")}
                    error={fieldErrors().expires_at_ms}
                    value={expiresAt()}
                    disabled={busy()}
                    defaultTime="23:59"
                    onChange={(value) => {
                        setExpiresAt(value);
                        clearField("expires_at_ms");
                    }}
                />

                <TextField.Root
                    validationState={
                        fieldErrors().allowed_models ? "invalid" : "valid"
                    }
                >
                    <TextField.Label>
                        {i18n.t("accessKeys.allowedModels")}
                    </TextField.Label>
                    <TextField.TextArea
                        class="min-h-24 font-mono"
                        value={models()}
                        onInput={(event) => {
                            setModels(event.currentTarget.value);
                            clearField("allowed_models");
                        }}
                        autocomplete="off"
                        spellcheck={false}
                        disabled={busy()}
                    />
                    <TextField.Description>
                        {i18n.t("accessKeys.allowedModelsDescription")}
                    </TextField.Description>
                    <Show when={fieldErrors().allowed_models}>
                        <TextField.ErrorMessage>
                            {fieldErrors().allowed_models}
                        </TextField.ErrorMessage>
                    </Show>
                </TextField.Root>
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
