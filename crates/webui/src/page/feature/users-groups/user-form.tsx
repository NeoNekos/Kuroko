import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { Button } from "@/components/button";
import * as Combobox from "@/components/combobox";
import * as NumberField from "@/components/number-field";
import * as Select from "@/components/select";
import * as TextField from "@/components/text-field";
import { asApiError } from "@/lib/api/client";
import type { Group } from "@/lib/api/groups";
import type { User, UserInput } from "@/lib/api/users";
import { snapshotDraft } from "@/lib/drafts";
import { useI18n } from "@/lib/i18n";
import { byteLength } from "@/lib/text";
import { showErrorToast } from "@/page/feature/error-toast";
import { type FieldErrors, mapApiError } from "@/page/feature/form-errors";

const MAX_USERNAME_BYTES = 64;
const MIN_PASSWORD_BYTES = 8;
const MAX_PASSWORD_BYTES = 1024;

const roleOptions = ["admin", "user"] as const;

const ownedFields = new Set([
    "username",
    "password",
    "role",
    "group_ids",
    "cost_limit_units",
    "max_concurrency",
]);

type UserFormProps = {
    user?: User;
    groups: Group[];
    onSubmit: (input: UserInput) => Promise<void>;
    onCancel: () => void;
    onStateChange: (state: { dirty: boolean; submitting: boolean }) => void;
};

type GroupOption = {
    id: number;
    name: string;
    enabled: boolean;
    missing: boolean;
};

export function UserForm(props: UserFormProps) {
    const i18n = useI18n();
    const isCreate = () => props.user === undefined;
    const [username, setUsername] = createSignal(props.user?.username ?? "");
    const [password, setPassword] = createSignal("");
    const [role, setRole] = createSignal<User["role"]>(
        props.user?.role === "root" ? "root" : (props.user?.role ?? "user"),
    );
    const [groupIds, setGroupIds] = createSignal<number[]>(
        [...(props.user?.group_ids ?? [])].sort((a, b) => a - b),
    );
    const [costLimit, setCostLimit] = createSignal(
        props.user?.cost_limit_units === null || props.user === undefined
            ? ""
            : String(props.user.cost_limit_units / 1_000_000),
    );
    const [maxConcurrency, setMaxConcurrency] = createSignal(
        props.user?.max_concurrency == null
            ? ""
            : String(props.user.max_concurrency),
    );
    const [query, setQuery] = createSignal("");
    const [busy, setBusy] = createSignal(false);
    const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});

    const baseline = snapshotDraft({
        username: props.user?.username ?? "",
        password: "",
        role: props.user?.role ?? "user",
        groupIds: props.user?.group_ids ?? [],
        costLimit: props.user?.cost_limit_units ?? null,
        maxConcurrency: props.user?.max_concurrency ?? null,
    });

    const draftSnapshot = createMemo(() =>
        snapshotDraft({
            username: username().trim(),
            password: password(),
            role: role(),
            groupIds: [...groupIds()].sort((a, b) => a - b),
            costLimit: costLimit().trim()
                ? Math.round(Number(costLimit()) * 1_000_000)
                : null,
            maxConcurrency: maxConcurrency().trim()
                ? Number(maxConcurrency())
                : null,
        }),
    );
    const dirty = createMemo(() => draftSnapshot() !== baseline);

    createEffect(() => {
        props.onStateChange({ dirty: dirty(), submitting: busy() });
    });

    // Selected ids that no longer resolve to a group must stay in the option
    // list, otherwise they cannot be removed before saving.
    const groupOptions = createMemo<GroupOption[]>(() => {
        const known = props.groups.map((group) => ({
            id: group.id,
            name: group.name,
            enabled: group.enabled,
            missing: false,
        }));
        const knownIds = new Set(known.map((option) => option.id));
        const dangling = groupIds()
            .filter((id) => !knownIds.has(id))
            .map((id) => ({
                id,
                name: i18n.t("groups.deletedGroup", { id }),
                enabled: false,
                missing: true,
            }));
        return [...known, ...dangling].sort((a, b) => a.id - b.id);
    });

    const selectedGroups = createMemo(() =>
        groupOptions().filter((option) => groupIds().includes(option.id)),
    );
    const hasMissingGroups = createMemo(() =>
        selectedGroups().some((option) => option.missing),
    );
    // Mirrors Kobalte's own "contains" filter, only to decide whether the
    // listbox would be empty. The full list still goes to `options` so a
    // selected chip never vanishes while the query narrows the listbox.
    const matchCount = createMemo(() => {
        const needle = query().trim().toLocaleLowerCase();
        if (!needle) return groupOptions().length;
        return groupOptions().filter((option) =>
            option.name.toLocaleLowerCase().includes(needle),
        ).length;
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
        const trimmed = username().trim();
        if (!trimmed) {
            errors.username = i18n.t("validation.required");
        } else if (byteLength(trimmed) > MAX_USERNAME_BYTES) {
            errors.username = i18n.t("validation.tooLong");
        }
        const passwordBytes = byteLength(password());
        if (isCreate() && passwordBytes < MIN_PASSWORD_BYTES) {
            errors.password = i18n.t("validation.tooShort");
        } else if (
            !isCreate() &&
            password() &&
            passwordBytes < MIN_PASSWORD_BYTES
        ) {
            errors.password = i18n.t("validation.tooShort");
        } else if (passwordBytes > MAX_PASSWORD_BYTES) {
            errors.password = i18n.t("validation.tooLong");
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
        if (hasMissingGroups()) {
            errors.group_ids = i18n.t("groups.deletedGroupHint");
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
        const rawLimit = costLimit().trim();
        setBusy(true);
        try {
            await props.onSubmit({
                username: username().trim(),
                role: role(),
                group_ids: groupIds(),
                cost_limit_units: rawLimit
                    ? Math.round(Number(rawLimit) * 1_000_000)
                    : null,
                max_concurrency: maxConcurrency().trim()
                    ? Number(maxConcurrency())
                    : null,
                ...(isCreate() || password() ? { password: password() } : {}),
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
                <div class="grid gap-4 sm:grid-cols-2">
                    <TextField.Root
                        required
                        validationState={
                            fieldErrors().username ? "invalid" : "valid"
                        }
                    >
                        <TextField.Label>
                            {i18n.t("auth.username")}
                        </TextField.Label>
                        <TextField.Input
                            value={username()}
                            onInput={(event) => {
                                setUsername(event.currentTarget.value);
                                clearField("username");
                            }}
                            autocomplete="off"
                            disabled={busy()}
                        />
                        <Show when={fieldErrors().username}>
                            <TextField.ErrorMessage>
                                {fieldErrors().username}
                            </TextField.ErrorMessage>
                        </Show>
                    </TextField.Root>
                    <Select.Root
                        options={roleOptions.map((value) => ({
                            value,
                            label: i18n.t(`roles.${value}`),
                        }))}
                        optionValue="value"
                        optionTextValue="label"
                        value={
                            role() === "root"
                                ? null
                                : {
                                      value: role(),
                                      label: i18n.t(`roles.${role()}`),
                                  }
                        }
                        onChange={(value) => {
                            if (value) setRole(value.value as User["role"]);
                            clearField("role");
                        }}
                        disabled={busy() || role() === "root"}
                        itemComponent={(itemProps) => (
                            <Select.Item item={itemProps.item}>
                                {itemProps.item.rawValue.label}
                            </Select.Item>
                        )}
                    >
                        <Select.Label>{i18n.t("users.role")}</Select.Label>
                        <Select.Trigger aria-label={i18n.t("users.role")}>
                            <Select.Value>
                                {role() === "root"
                                    ? i18n.t("roles.root")
                                    : i18n.t(`roles.${role()}`)}
                            </Select.Value>
                        </Select.Trigger>
                        <Select.Content />
                    </Select.Root>
                </div>

                <TextField.Root
                    required={isCreate()}
                    validationState={
                        fieldErrors().password ? "invalid" : "valid"
                    }
                >
                    <TextField.Label>
                        {isCreate()
                            ? i18n.t("users.passwordCreate")
                            : i18n.t("users.passwordEdit")}
                    </TextField.Label>
                    <TextField.Input
                        type="password"
                        value={password()}
                        onInput={(event) => {
                            setPassword(event.currentTarget.value);
                            clearField("password");
                        }}
                        autocomplete={isCreate() ? "new-password" : "off"}
                        disabled={busy()}
                    />
                    <Show when={!isCreate()}>
                        <TextField.Description>
                            {i18n.t("common.notSet")}
                        </TextField.Description>
                    </Show>
                    <Show when={fieldErrors().password}>
                        <TextField.ErrorMessage>
                            {fieldErrors().password}
                        </TextField.ErrorMessage>
                    </Show>
                </TextField.Root>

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

                <Combobox.Root<GroupOption>
                    multiple
                    options={groupOptions()}
                    optionValue="id"
                    optionTextValue="name"
                    optionLabel="name"
                    allowsEmptyCollection
                    triggerMode="focus"
                    value={selectedGroups()}
                    onChange={(next) => {
                        setGroupIds(
                            next
                                .map((option) => option.id)
                                .sort((a, b) => a - b),
                        );
                        clearField("group_ids");
                    }}
                    onInputChange={setQuery}
                    disabled={busy()}
                    validationState={
                        fieldErrors().group_ids ? "invalid" : "valid"
                    }
                    itemComponent={(itemProps) => (
                        <Combobox.Item item={itemProps.item}>
                            <Combobox.ItemLabel>
                                {itemProps.item.rawValue.name}
                            </Combobox.ItemLabel>
                            <Show when={!itemProps.item.rawValue.enabled}>
                                <Combobox.ItemDescription>
                                    {itemProps.item.rawValue.missing
                                        ? i18n.t("groups.deletedGroupHint")
                                        : i18n.t("status.disabled")}
                                </Combobox.ItemDescription>
                            </Show>
                        </Combobox.Item>
                    )}
                >
                    <Combobox.Label>
                        {i18n.t("users.groupAccess")}
                    </Combobox.Label>
                    <Combobox.Control<GroupOption>>
                        {(state) => (
                            <>
                                <For each={state.selectedOptions()}>
                                    {(option) => (
                                        <Combobox.Chip
                                            tone={
                                                option.missing
                                                    ? "warning"
                                                    : "default"
                                            }
                                            removeLabel={i18n.t(
                                                "common.remove",
                                            )}
                                            onRemove={() =>
                                                state.remove(option)
                                            }
                                        >
                                            {option.name}
                                        </Combobox.Chip>
                                    )}
                                </For>
                                <Combobox.Input
                                    placeholder={
                                        state.selectedOptions().length === 0
                                            ? i18n.t("groups.assignPlaceholder")
                                            : undefined
                                    }
                                />
                                <Combobox.Trigger
                                    aria-label={i18n.t(
                                        "groups.assignPlaceholder",
                                    )}
                                />
                            </>
                        )}
                    </Combobox.Control>
                    <Combobox.Content>
                        <Show
                            when={matchCount() > 0}
                            fallback={
                                <Combobox.Empty>
                                    {groupOptions().length === 0
                                        ? i18n.t("groups.noGroups")
                                        : i18n.t("common.noResults")}
                                </Combobox.Empty>
                            }
                        >
                            <Combobox.Listbox<GroupOption> />
                        </Show>
                    </Combobox.Content>
                    <Show when={fieldErrors().group_ids}>
                        <Combobox.ErrorMessage>
                            {fieldErrors().group_ids}
                        </Combobox.ErrorMessage>
                    </Show>
                </Combobox.Root>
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
