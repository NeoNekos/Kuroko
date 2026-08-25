import * as KSelect from "@kobalte/core/select";
import Check from "lucide-solid/icons/check";
import ChevronDown from "lucide-solid/icons/chevron-down";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KSelect.Root;
export const HiddenSelect = KSelect.HiddenSelect;
export const Section = KSelect.Section;

export function Label(props: ComponentProps<typeof KSelect.Label>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSelect.Label
            {...rest}
            class={cx("text-sm font-medium", local.class)}
            data-slot="select-label"
        />
    );
}

export function Trigger(props: ComponentProps<typeof KSelect.Trigger>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KSelect.Trigger
            {...rest}
            class={cx(
                "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
                local.class,
            )}
            data-slot="select-trigger"
        >
            {local.children}
            <KSelect.Icon class="shrink-0 text-muted-foreground">
                <ChevronDown class="size-4" aria-hidden="true" />
            </KSelect.Icon>
        </KSelect.Trigger>
    );
}

export function Value(props: ComponentProps<typeof KSelect.Value>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSelect.Value
            {...rest}
            class={cx("min-w-0 truncate", local.class)}
            data-slot="select-value"
        />
    );
}

export function Content(props: ComponentProps<typeof KSelect.Content>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSelect.Portal>
            <KSelect.Content
                {...rest}
                class={cx(
                    "z-50 min-w-[var(--kb-popper-anchor-width)] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg",
                    local.class,
                )}
                data-slot="select-content"
            >
                <KSelect.Listbox class="max-h-72 overflow-y-auto outline-none" />
            </KSelect.Content>
        </KSelect.Portal>
    );
}

export function Item(props: ComponentProps<typeof KSelect.Item>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KSelect.Item
            {...rest}
            class={cx(
                "relative flex min-h-8 cursor-default select-none items-center rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50",
                local.class,
            )}
            data-slot="select-item"
        >
            <KSelect.ItemLabel>{local.children}</KSelect.ItemLabel>
            <KSelect.ItemIndicator class="absolute right-2 flex size-4 items-center justify-center">
                <Check class="size-4" aria-hidden="true" />
            </KSelect.ItemIndicator>
        </KSelect.Item>
    );
}

export function Description(props: ComponentProps<typeof KSelect.Description>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSelect.Description
            {...rest}
            class={cx("mt-1.5 text-xs text-muted-foreground", local.class)}
            data-slot="select-description"
        />
    );
}

export function ErrorMessage(
    props: ComponentProps<typeof KSelect.ErrorMessage>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSelect.ErrorMessage
            {...rest}
            class={cx("mt-1.5 text-xs text-destructive", local.class)}
            data-slot="select-error"
        />
    );
}
