import * as KTooltip from "@kobalte/core/tooltip";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

type FloatingSide = "top" | "right" | "bottom" | "left";

type RootProps = Omit<
    ComponentProps<typeof KTooltip.Root>,
    "placement" | "flip"
> & {
    placement?: FloatingSide;
};

const floatingSides: FloatingSide[] = ["top", "right", "bottom", "left"];

export function Root(props: RootProps) {
    const [local, rest] = splitProps(props, ["placement"]);
    const placement = () => local.placement ?? "bottom";
    const fallbackPlacements = () =>
        floatingSides.filter((side) => side !== placement()).join(" ");

    return (
        <KTooltip.Root
            {...rest}
            placement={placement()}
            flip={fallbackPlacements()}
        />
    );
}

export const Trigger = KTooltip.Trigger;

export function Content(props: ComponentProps<typeof KTooltip.Content>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KTooltip.Portal>
            <KTooltip.Content
                {...rest}
                class={cx(
                    "z-50 w-fit max-w-xs rounded-md bg-foreground px-3 py-1.5 text-balance text-xs text-background shadow-md outline-none",
                    local.class,
                )}
                data-slot="tooltip-content"
            >
                {local.children}
                <KTooltip.Arrow size={20} data-slot="tooltip-arrow" />
            </KTooltip.Content>
        </KTooltip.Portal>
    );
}

export const Portal = KTooltip.Portal;
export const Arrow = KTooltip.Arrow;
