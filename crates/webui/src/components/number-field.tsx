import * as KNumberField from "@kobalte/core/number-field";
import Minus from "lucide-solid/icons/minus";
import Plus from "lucide-solid/icons/plus";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export function Root(props: ComponentProps<typeof KNumberField.Root>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KNumberField.Root
            {...rest}
            class={cx("flex flex-col gap-1.5", local.class)}
            data-slot="number-field"
        />
    );
}

export function Label(props: ComponentProps<typeof KNumberField.Label>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KNumberField.Label
            {...rest}
            class={cx("text-sm font-medium", local.class)}
            data-slot="number-field-label"
        />
    );
}

export function Control(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx(
                "flex h-9 overflow-hidden rounded-md border border-input bg-transparent shadow-xs",
                local.class,
            )}
            data-slot="number-field-control"
        />
    );
}

export function Input(props: ComponentProps<typeof KNumberField.Input>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KNumberField.Input
            {...rest}
            class={cx(
                "min-w-0 flex-1 bg-transparent px-3 text-sm outline-none disabled:opacity-50",
                local.class,
            )}
            data-slot="number-field-input"
        />
    );
}

export function Decrement(
    props: ComponentProps<typeof KNumberField.DecrementTrigger>,
) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KNumberField.DecrementTrigger
            {...rest}
            class={cx(
                "flex w-8 items-center justify-center border-r text-muted-foreground hover:bg-accent disabled:opacity-40",
                local.class,
            )}
            data-slot="number-field-decrement"
        >
            {local.children ?? <Minus class="size-3.5" aria-hidden="true" />}
        </KNumberField.DecrementTrigger>
    );
}

export function Increment(
    props: ComponentProps<typeof KNumberField.IncrementTrigger>,
) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KNumberField.IncrementTrigger
            {...rest}
            class={cx(
                "flex w-8 items-center justify-center border-l text-muted-foreground hover:bg-accent disabled:opacity-40",
                local.class,
            )}
            data-slot="number-field-increment"
        >
            {local.children ?? <Plus class="size-3.5" aria-hidden="true" />}
        </KNumberField.IncrementTrigger>
    );
}

export function Description(
    props: ComponentProps<typeof KNumberField.Description>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KNumberField.Description
            {...rest}
            class={cx("text-xs text-muted-foreground", local.class)}
            data-slot="number-field-description"
        />
    );
}

export function ErrorMessage(
    props: ComponentProps<typeof KNumberField.ErrorMessage>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KNumberField.ErrorMessage
            {...rest}
            class={cx("text-xs text-destructive", local.class)}
            data-slot="number-field-error"
        />
    );
}

export const HiddenInput = KNumberField.HiddenInput;
