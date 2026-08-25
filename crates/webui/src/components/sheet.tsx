import * as KDialog from "@kobalte/core/dialog";
import X from "lucide-solid/icons/x";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export type SheetSide = "left" | "right";
export type SheetSize =
    | "navigation"
    | "compact"
    | "default"
    | "wide"
    | "channel";

export const Root = KDialog.Root;
export const Trigger = KDialog.Trigger;
export const Portal = KDialog.Portal;

export function Overlay(props: ComponentProps<typeof KDialog.Overlay>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KDialog.Overlay
            {...rest}
            class={cx("fixed inset-0 z-50 bg-black/50", local.class)}
            data-slot="sheet-overlay"
        />
    );
}

export interface ContentProps extends ComponentProps<typeof KDialog.Content> {
    side?: SheetSide;
    size?: SheetSize;
    closeLabel: string;
    showCloseButton?: boolean;
}

const sizes: Record<SheetSize, string> = {
    navigation: "w-56",
    compact: "sm:w-[24rem]",
    default: "sm:w-[32rem]",
    wide: "sm:w-[48rem]",
    channel: "sm:w-[64rem]",
};

export function Content(props: ContentProps) {
    const [local, rest] = splitProps(props, [
        "class",
        "children",
        "side",
        "size",
        "closeLabel",
        "showCloseButton",
    ]);
    const side = () => local.side ?? "right";
    const size = () => local.size ?? "default";
    return (
        <KDialog.Portal>
            <Overlay />
            <KDialog.Content
                {...rest}
                class={cx(
                    "fixed inset-y-0 z-50 flex h-full w-full max-w-[calc(100vw-1rem)] flex-col gap-0 border bg-background shadow-xl outline-none data-[side=left]:left-0 data-[side=right]:right-0",
                    side() === "left" ? "left-0 border-r" : "right-0 border-l",
                    size() === "navigation" && "border-0",
                    sizes[size()],
                    local.class,
                )}
                data-side={side()}
                data-size={size()}
                data-slot="sheet-content"
            >
                {local.children}
                {local.showCloseButton !== false && (
                    <KDialog.CloseButton
                        class="absolute top-3 right-3 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                        aria-label={local.closeLabel}
                        data-slot="sheet-close"
                    >
                        <X class="size-4" aria-hidden="true" />
                    </KDialog.CloseButton>
                )}
            </KDialog.Content>
        </KDialog.Portal>
    );
}

export function Header(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx("flex shrink-0 flex-col gap-2 p-4 pr-12", local.class)}
            data-slot="sheet-header"
        />
    );
}

export function Body(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx("min-h-0 flex-1 overflow-y-auto p-4", local.class)}
            data-slot="sheet-body"
        />
    );
}

export function Footer(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx("mt-auto flex shrink-0 flex-col gap-2 p-4", local.class)}
            data-slot="sheet-footer"
        />
    );
}

export function Title(props: ComponentProps<typeof KDialog.Title>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KDialog.Title
            {...rest}
            class={cx("text-lg leading-none font-semibold", local.class)}
            data-slot="sheet-title"
        />
    );
}

export function Description(props: ComponentProps<typeof KDialog.Description>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KDialog.Description
            {...rest}
            class={cx("text-sm text-muted-foreground", local.class)}
            data-slot="sheet-description"
        />
    );
}

export const Close = KDialog.CloseButton;
