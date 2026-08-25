import * as KDialog from "@kobalte/core/dialog";
import X from "lucide-solid/icons/x";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KDialog.Root;
export const Trigger = KDialog.Trigger;
export const Portal = KDialog.Portal;

export function Overlay(props: ComponentProps<typeof KDialog.Overlay>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KDialog.Overlay
            {...rest}
            class={cx(
                "fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]",
                local.class,
            )}
            data-slot="dialog-overlay"
        />
    );
}

export interface ContentProps extends ComponentProps<typeof KDialog.Content> {
    closeLabel: string;
}

export function Content(props: ContentProps) {
    const [local, rest] = splitProps(props, [
        "class",
        "children",
        "closeLabel",
    ]);
    return (
        <KDialog.Portal>
            <Overlay />
            <KDialog.Content
                {...rest}
                class={cx(
                    "fixed inset-0 z-50 m-auto grid h-fit w-[calc(100%-2rem)] max-w-lg gap-4 rounded-lg border bg-background p-6 shadow-xl",
                    local.class,
                )}
                data-slot="dialog-content"
            >
                {local.children}
                <KDialog.CloseButton
                    class="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label={local.closeLabel}
                    data-slot="dialog-close"
                >
                    <X class="size-4" aria-hidden="true" />
                </KDialog.CloseButton>
            </KDialog.Content>
        </KDialog.Portal>
    );
}

export function Header(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx("flex flex-col gap-1.5", local.class)}
            data-slot="dialog-header"
        />
    );
}

export function Body(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx("min-w-0", local.class)}
            data-slot="dialog-body"
        />
    );
}

export function Footer(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx(
                "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
                local.class,
            )}
            data-slot="dialog-footer"
        />
    );
}

export function Title(props: ComponentProps<typeof KDialog.Title>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KDialog.Title
            {...rest}
            class={cx("text-lg font-semibold tracking-tight", local.class)}
            data-slot="dialog-title"
        />
    );
}

export function Description(props: ComponentProps<typeof KDialog.Description>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KDialog.Description
            {...rest}
            class={cx("text-sm text-muted-foreground", local.class)}
            data-slot="dialog-description"
        />
    );
}

export const Close = KDialog.CloseButton;
