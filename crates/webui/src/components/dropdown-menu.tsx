import * as KMenu from "@kobalte/core/dropdown-menu";
import Check from "lucide-solid/icons/check";
import ChevronRight from "lucide-solid/icons/chevron-right";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KMenu.Root;
export const Trigger = KMenu.Trigger;
export const Portal = KMenu.Portal;
export const Group = KMenu.Group;
export const Separator = KMenu.Separator;

export function Content(props: ComponentProps<typeof KMenu.Content>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KMenu.Portal>
            <KMenu.Content
                {...rest}
                class={cx(
                    "z-50 min-w-40 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md",
                    local.class,
                )}
                data-slot="dropdown-content"
            />
        </KMenu.Portal>
    );
}

export function Item(props: ComponentProps<typeof KMenu.Item>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KMenu.Item
            {...rest}
            class={cx(
                "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
                local.class,
            )}
            data-slot="dropdown-item"
        />
    );
}

export function CheckboxItem(props: ComponentProps<typeof KMenu.CheckboxItem>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KMenu.CheckboxItem
            {...rest}
            class={cx(
                "relative flex cursor-default select-none items-center rounded-sm py-1.5 pr-2 pl-8 text-sm outline-none data-[highlighted]:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                local.class,
            )}
            data-slot="dropdown-checkbox-item"
        >
            <KMenu.ItemIndicator class="absolute left-2 flex size-4 items-center justify-center">
                <Check class="size-4" aria-hidden="true" />
            </KMenu.ItemIndicator>
            {local.children}
        </KMenu.CheckboxItem>
    );
}

export function SubTrigger(props: ComponentProps<typeof KMenu.SubTrigger>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KMenu.SubTrigger
            {...rest}
            class={cx(
                "flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm data-[highlighted]:bg-accent",
                local.class,
            )}
            data-slot="dropdown-sub-trigger"
        >
            {local.children}
            <ChevronRight class="ml-auto size-4" aria-hidden="true" />
        </KMenu.SubTrigger>
    );
}

export function Label(props: ComponentProps<typeof KMenu.GroupLabel>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KMenu.GroupLabel
            {...rest}
            class={cx(
                "px-2 py-1.5 text-xs font-semibold text-muted-foreground",
                local.class,
            )}
            data-slot="dropdown-label"
        />
    );
}
