import * as KCombobox from "@kobalte/core/combobox";
import Check from "lucide-solid/icons/check";
import ChevronDown from "lucide-solid/icons/chevron-down";
import X from "lucide-solid/icons/x";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KCombobox.Root;
export const Portal = KCombobox.Portal;
export const HiddenSelect = KCombobox.HiddenSelect;
export const Section = KCombobox.Section;
export const Arrow = KCombobox.Arrow;

export function Label(props: ComponentProps<typeof KCombobox.Label>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.Label
            {...rest}
            class={cx("text-sm font-medium", local.class)}
            data-slot="combobox-label"
        />
    );
}

export function Control<Option>(
    props: KCombobox.ComboboxControlProps<Option, "div"> & { class?: string },
) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KCombobox.Control<Option>
            {...rest}
            class={cx(
                "flex w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[invalid]:border-destructive data-[invalid]:ring-destructive/20",
                local.class,
            )}
            data-slot="combobox-control"
        >
            {local.children}
        </KCombobox.Control>
    );
}

export function Input(props: ComponentProps<typeof KCombobox.Input>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.Input
            {...rest}
            class={cx(
                "min-w-24 flex-1 bg-transparent px-1 py-0.5 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed",
                local.class,
            )}
            data-slot="combobox-input"
        />
    );
}

export function Trigger(props: ComponentProps<typeof KCombobox.Trigger>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KCombobox.Trigger
            {...rest}
            class={cx(
                "inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                local.class,
            )}
            data-slot="combobox-trigger"
        >
            {local.children ?? (
                <KCombobox.Icon>
                    <ChevronDown class="size-4" aria-hidden="true" />
                </KCombobox.Icon>
            )}
        </KCombobox.Trigger>
    );
}

export function Icon(props: ComponentProps<typeof KCombobox.Icon>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.Icon
            {...rest}
            class={cx("shrink-0", local.class)}
            data-slot="combobox-icon"
        />
    );
}

export function Content(props: ComponentProps<typeof KCombobox.Content>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.Portal>
            <KCombobox.Content
                {...rest}
                class={cx(
                    "z-50 min-w-[var(--kb-popper-anchor-width)] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg",
                    local.class,
                )}
                data-slot="combobox-content"
            />
        </KCombobox.Portal>
    );
}

export function Listbox<Option, OptGroup = never>(
    props: KCombobox.ComboboxListboxProps<Option, OptGroup, "ul"> & {
        class?: string;
    },
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.Listbox<Option, OptGroup>
            {...rest}
            class={cx("max-h-72 overflow-y-auto outline-none", local.class)}
            data-slot="combobox-listbox"
        />
    );
}

export function Item(props: ComponentProps<typeof KCombobox.Item>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KCombobox.Item
            {...rest}
            class={cx(
                "relative flex min-h-8 cursor-default select-none flex-col justify-center rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none data-[disabled]:pointer-events-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:opacity-50",
                local.class,
            )}
            data-slot="combobox-item"
        >
            {local.children}
            <KCombobox.ItemIndicator class="absolute right-2 flex size-4 items-center justify-center">
                <Check class="size-4" aria-hidden="true" />
            </KCombobox.ItemIndicator>
        </KCombobox.Item>
    );
}

export function ItemLabel(props: ComponentProps<typeof KCombobox.ItemLabel>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.ItemLabel
            {...rest}
            class={cx("truncate", local.class)}
            data-slot="combobox-item-label"
        />
    );
}

export function ItemDescription(
    props: ComponentProps<typeof KCombobox.ItemDescription>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.ItemDescription
            {...rest}
            class={cx("text-xs text-muted-foreground", local.class)}
            data-slot="combobox-item-description"
        />
    );
}

export function ItemIndicator(
    props: ComponentProps<typeof KCombobox.ItemIndicator>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.ItemIndicator
            {...rest}
            class={cx("flex size-4 items-center justify-center", local.class)}
            data-slot="combobox-item-indicator"
        />
    );
}

export function Description(
    props: ComponentProps<typeof KCombobox.Description>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.Description
            {...rest}
            class={cx("mt-1.5 text-xs text-muted-foreground", local.class)}
            data-slot="combobox-description"
        />
    );
}

export function ErrorMessage(
    props: ComponentProps<typeof KCombobox.ErrorMessage>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KCombobox.ErrorMessage
            {...rest}
            class={cx("mt-1.5 text-xs text-destructive", local.class)}
            data-slot="combobox-error"
        />
    );
}

/**
 * Displays one selected option inside `Control` when `selectionMode` is
 * "multiple". Selection-driven, so an option that is no longer in the
 * collection still renders and stays removable.
 */
export function Chip(
    props: ComponentProps<"span"> & {
        onRemove: () => void;
        removeLabel: string;
        tone?: "default" | "warning";
    },
) {
    const [local, rest] = splitProps(props, [
        "class",
        "children",
        "onRemove",
        "removeLabel",
        "tone",
    ]);
    return (
        <span
            {...rest}
            class={cx(
                "inline-flex max-w-full items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs",
                local.tone === "warning"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-transparent bg-secondary text-secondary-foreground",
                local.class,
            )}
            data-slot="combobox-chip"
            data-tone={local.tone ?? "default"}
        >
            <span class="truncate">{local.children}</span>
            <button
                type="button"
                class="inline-flex size-3.5 shrink-0 items-center justify-center rounded-xs opacity-70 outline-none transition-opacity hover:opacity-100 focus-visible:ring-[2px] focus-visible:ring-ring/50"
                aria-label={local.removeLabel}
                title={local.removeLabel}
                onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    local.onRemove();
                }}
                data-slot="combobox-chip-remove"
            >
                <X class="size-3" aria-hidden="true" />
            </button>
        </span>
    );
}

/** Rendered inside `Content` when the filtered collection is empty. */
export function Empty(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx(
                "px-2 py-6 text-center text-sm text-muted-foreground",
                local.class,
            )}
            data-slot="combobox-empty"
        />
    );
}
