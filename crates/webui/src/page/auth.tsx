import { useNavigate } from "@solidjs/router";
import { createSignal, Show } from "solid-js";
import { Button } from "@/components/button";
import * as TextField from "@/components/text-field";
import { ApiError } from "@/lib/api/errors";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session/controller";
import { byteLength } from "@/lib/text";
import { showErrorToast } from "@/page/feature/error-toast";

const MAX_USERNAME_BYTES = 64;
const MIN_PASSWORD_BYTES = 8;
const MAX_PASSWORD_BYTES = 1024;

// Server pointers are snake_case; keep the local keys identical so a field
// issue from the API lands on the control that produced it.
type FieldErrors = Record<string, string>;

export function AuthPage(props: { setupRequired: boolean }) {
    const i18n = useI18n();
    const session = useSession();
    const navigate = useNavigate();
    const [username, setUsername] = createSignal("");
    const [password, setPassword] = createSignal("");
    const [bootstrapToken, setBootstrapToken] = createSignal("");
    const [busy, setBusy] = createSignal(false);
    const [fieldErrors, setFieldErrors] = createSignal<FieldErrors>({});

    const validate = (): FieldErrors | undefined => {
        const errors: FieldErrors = {};
        const trimmed = username().trim();
        if (!trimmed) {
            errors.username = i18n.t("validation.required");
        } else if (byteLength(trimmed) > MAX_USERNAME_BYTES) {
            errors.username = i18n.t("validation.tooLong");
        }
        const passwordBytes = byteLength(password());
        if (passwordBytes < MIN_PASSWORD_BYTES) {
            errors.password = i18n.t("validation.tooShort");
        } else if (passwordBytes > MAX_PASSWORD_BYTES) {
            errors.password = i18n.t("validation.tooLong");
        }
        if (props.setupRequired && !bootstrapToken().trim()) {
            errors.bootstrap_token = i18n.t("validation.required");
        }
        return Object.keys(errors).length > 0 ? errors : undefined;
    };

    const clearField = (field: string) => {
        const current = fieldErrors();
        if (!(field in current)) return;
        const next = { ...current };
        delete next[field];
        setFieldErrors(next);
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
            await session.login({
                username: username().trim(),
                password: password(),
                ...(props.setupRequired
                    ? { bootstrap_token: bootstrapToken().trim() }
                    : {}),
            });
            navigate("/overview", { replace: true });
        } catch (error) {
            const fields: FieldErrors = {};
            if (error instanceof ApiError) {
                for (const [pointer, issue] of Object.entries(error.fields)) {
                    fields[pointer.replace(/^\//, "")] = issue.message;
                }
            }
            setFieldErrors(fields);
            // Field issues already point at the offending input; a toast is for
            // failures the entered credentials cannot explain.
            if (Object.keys(fields).length === 0) {
                showErrorToast(error, i18n);
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <main class="flex min-h-[calc(100dvh-8rem)] items-center justify-center px-4 py-10">
            <div class="w-full max-w-sm">
                <div class="mb-8 flex flex-col items-center text-center">
                    <img
                        src="/kuroko.webp"
                        alt=""
                        class="mb-2 size-32 object-contain"
                    />
                    <h1 class="text-2xl font-semibold tracking-tight">
                        {props.setupRequired
                            ? i18n.t("auth.setupRequired")
                            : i18n.t("auth.signIn")}
                    </h1>
                    <p class="mt-2 text-sm leading-6 text-muted-foreground">
                        {i18n.t("auth.signInDescription")}
                    </p>
                </div>
                <form class="flex flex-col gap-4" onSubmit={submit}>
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
                            autocomplete="username"
                        />
                        <Show when={fieldErrors().username}>
                            <TextField.ErrorMessage>
                                {fieldErrors().username}
                            </TextField.ErrorMessage>
                        </Show>
                    </TextField.Root>
                    <TextField.Root
                        required
                        validationState={
                            fieldErrors().password ? "invalid" : "valid"
                        }
                    >
                        <TextField.Label>
                            {i18n.t("auth.password")}
                        </TextField.Label>
                        <TextField.Input
                            type="password"
                            value={password()}
                            onInput={(event) => {
                                setPassword(event.currentTarget.value);
                                clearField("password");
                            }}
                            autocomplete={
                                props.setupRequired
                                    ? "new-password"
                                    : "current-password"
                            }
                        />
                        <Show when={fieldErrors().password}>
                            <TextField.ErrorMessage>
                                {fieldErrors().password}
                            </TextField.ErrorMessage>
                        </Show>
                    </TextField.Root>
                    <Show when={props.setupRequired}>
                        <TextField.Root
                            validationState={
                                fieldErrors().bootstrap_token
                                    ? "invalid"
                                    : "valid"
                            }
                        >
                            <TextField.Label>
                                {i18n.t("auth.bootstrapToken")}
                            </TextField.Label>
                            <TextField.Input
                                value={bootstrapToken()}
                                onInput={(event) => {
                                    setBootstrapToken(
                                        event.currentTarget.value,
                                    );
                                    clearField("bootstrap_token");
                                }}
                                autocomplete="off"
                                spellcheck={false}
                            />
                            <TextField.Description>
                                {i18n.t("auth.setupRequired")}
                            </TextField.Description>
                            <Show when={fieldErrors().bootstrap_token}>
                                <TextField.ErrorMessage>
                                    {fieldErrors().bootstrap_token}
                                </TextField.ErrorMessage>
                            </Show>
                        </TextField.Root>
                    </Show>
                    <Button type="submit" class="w-full" loading={busy()}>
                        {props.setupRequired
                            ? i18n.t("auth.bootstrap")
                            : i18n.t("auth.signIn")}
                    </Button>
                </form>
            </div>
        </main>
    );
}
