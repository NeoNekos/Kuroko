import * as KCheckbox from "@kobalte/core/checkbox";
import Check from "lucide-solid/icons/check";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export function Root(props: ComponentProps<typeof KCheckbox.Root>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCheckbox.Root
            {...rest}
            class={cx("group flex items-start gap-2.5", local.class)}
            data-slot="checkbox"
        />
    );
}

export function Control(props: ComponentProps<typeof KCheckbox.Control>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KCheckbox.Control
            {...rest}
            class={cx(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-xs border border-input bg-background text-primary-foreground shadow-sm transition-colors data-[checked]:border-primary data-[checked]:bg-primary data-[disabled]:opacity-50",
                local.class,
            )}
            data-slot="checkbox-control"
        >
            <KCheckbox.Indicator>
                {local.children ?? <Check class="size-3" aria-hidden="true" />}
            </KCheckbox.Indicator>
        </KCheckbox.Control>
    );
}

export function Label(props: ComponentProps<typeof KCheckbox.Label>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCheckbox.Label
            {...rest}
            class={cx("text-sm font-medium leading-5", local.class)}
            data-slot="checkbox-label"
        />
    );
}

export function Description(
    props: ComponentProps<typeof KCheckbox.Description>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCheckbox.Description
            {...rest}
            class={cx("text-xs text-muted-foreground", local.class)}
            data-slot="checkbox-description"
        />
    );
}

export function ErrorMessage(
    props: ComponentProps<typeof KCheckbox.ErrorMessage>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCheckbox.ErrorMessage
            {...rest}
            class={cx("text-xs text-destructive", local.class)}
            data-slot="checkbox-error"
        />
    );
}

export const Input = KCheckbox.Input;
