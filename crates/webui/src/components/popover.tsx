import * as KPopover from "@kobalte/core/popover";
import X from "lucide-solid/icons/x";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KPopover.Root;
export const Trigger = KPopover.Trigger;
export const Anchor = KPopover.Anchor;
export const Portal = KPopover.Portal;

export function Content(
    props: ComponentProps<typeof KPopover.Content> & { arrow?: boolean },
) {
    const [local, rest] = splitProps(props, ["class", "children", "arrow"]);
    return (
        <KPopover.Portal>
            <KPopover.Content
                {...rest}
                class={cx(
                    "z-50 max-w-[min(24rem,calc(100vw-2rem))] rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-none",
                    local.class,
                )}
                data-slot="popover-content"
            >
                {local.children}
                {local.arrow !== false && (
                    <KPopover.Arrow size={16} data-slot="popover-arrow" />
                )}
            </KPopover.Content>
        </KPopover.Portal>
    );
}

export function Title(props: ComponentProps<typeof KPopover.Title>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KPopover.Title
            {...rest}
            class={cx("text-sm font-medium", local.class)}
            data-slot="popover-title"
        />
    );
}

export function Description(
    props: ComponentProps<typeof KPopover.Description>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KPopover.Description
            {...rest}
            class={cx("text-xs text-muted-foreground", local.class)}
            data-slot="popover-description"
        />
    );
}

export function CloseButton(
    props: ComponentProps<typeof KPopover.CloseButton> & { label: string },
) {
    const [local, rest] = splitProps(props, ["class", "label"]);
    return (
        <KPopover.CloseButton
            {...rest}
            class={cx(
                "absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                local.class,
            )}
            aria-label={local.label}
            data-slot="popover-close"
        >
            <X class="size-4" aria-hidden="true" />
        </KPopover.CloseButton>
    );
}
