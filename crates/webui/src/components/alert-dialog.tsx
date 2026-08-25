import * as KAlert from "@kobalte/core/alert-dialog";
import X from "lucide-solid/icons/x";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KAlert.Root;
export const Trigger = KAlert.Trigger;

export interface ContentProps extends ComponentProps<typeof KAlert.Content> {
    closeLabel: string;
}

export function Content(props: ContentProps) {
    const [local, rest] = splitProps(props, [
        "class",
        "children",
        "closeLabel",
    ]);
    return (
        <KAlert.Portal>
            <KAlert.Overlay
                class="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]"
                data-slot="alert-dialog-overlay"
            />
            <KAlert.Content
                {...rest}
                class={cx(
                    "fixed inset-0 z-50 m-auto grid h-fit w-[calc(100%-2rem)] max-w-md gap-4 rounded-lg border bg-background p-6 shadow-xl",
                    local.class,
                )}
                data-slot="alert-dialog-content"
            >
                {local.children}
                <KAlert.CloseButton
                    class="absolute top-4 right-4 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label={local.closeLabel}
                    data-slot="alert-dialog-close"
                >
                    <X class="size-4" aria-hidden="true" />
                </KAlert.CloseButton>
            </KAlert.Content>
        </KAlert.Portal>
    );
}

export function Header(props: ComponentProps<"div">) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <div
            {...rest}
            class={cx("flex flex-col gap-1.5", local.class)}
            data-slot="alert-dialog-header"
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
            data-slot="alert-dialog-footer"
        />
    );
}

export function Title(props: ComponentProps<typeof KAlert.Title>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KAlert.Title
            {...rest}
            class={cx("text-lg font-semibold", local.class)}
            data-slot="alert-dialog-title"
        />
    );
}

export function Description(props: ComponentProps<typeof KAlert.Description>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KAlert.Description
            {...rest}
            class={cx("text-sm text-muted-foreground", local.class)}
            data-slot="alert-dialog-description"
        />
    );
}

export const Cancel = KAlert.CloseButton;
export const Action = KAlert.CloseButton;
