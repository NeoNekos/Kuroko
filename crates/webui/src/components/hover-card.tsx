import * as KHoverCard from "@kobalte/core/hover-card";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

type FloatingSide = "top" | "right" | "bottom" | "left";

type RootProps = Omit<
    ComponentProps<typeof KHoverCard.Root>,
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
        <KHoverCard.Root
            {...rest}
            placement={placement()}
            flip={fallbackPlacements()}
        />
    );
}

export const Trigger = KHoverCard.Trigger;

export function Content(props: ComponentProps<typeof KHoverCard.Content>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KHoverCard.Portal>
            <KHoverCard.Content
                {...rest}
                class={cx(
                    "z-50 w-64 rounded-md bg-foreground p-4 text-background shadow-md outline-none",
                    local.class,
                )}
                data-slot="hover-card-content"
            >
                {local.children}
                <KHoverCard.Arrow size={20} data-slot="hover-card-arrow" />
            </KHoverCard.Content>
        </KHoverCard.Portal>
    );
}
