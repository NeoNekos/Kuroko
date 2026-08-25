import * as KTextField from "@kobalte/core/text-field";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export function Root(props: ComponentProps<typeof KTextField.Root>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTextField.Root
            {...rest}
            class={cx("flex flex-col gap-1.5", local.class)}
            data-slot="text-field"
        />
    );
}

export function Label(props: ComponentProps<typeof KTextField.Label>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTextField.Label
            {...rest}
            class={cx("text-sm font-medium", local.class)}
            data-slot="text-field-label"
        />
    );
}

export function Input(props: ComponentProps<typeof KTextField.Input>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTextField.Input
            {...rest}
            class={cx(
                "flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
                local.class,
            )}
            data-slot="text-field-input"
        />
    );
}

export function TextArea(props: ComponentProps<typeof KTextField.TextArea>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTextField.TextArea
            {...rest}
            class={cx(
                "flex field-sizing-content min-h-16 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
                local.class,
            )}
            data-slot="text-field-textarea"
        />
    );
}

export function Description(
    props: ComponentProps<typeof KTextField.Description>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTextField.Description
            {...rest}
            class={cx("text-xs text-muted-foreground", local.class)}
            data-slot="text-field-description"
        />
    );
}

export function ErrorMessage(
    props: ComponentProps<typeof KTextField.ErrorMessage>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTextField.ErrorMessage
            {...rest}
            class={cx("text-xs text-destructive", local.class)}
            data-slot="text-field-error"
        />
    );
}
