import * as KToast from "@kobalte/core/toast";
import CircleCheck from "lucide-solid/icons/circle-check";
import Info from "lucide-solid/icons/info";
import OctagonX from "lucide-solid/icons/octagon-x";
import TriangleAlert from "lucide-solid/icons/triangle-alert";
import X from "lucide-solid/icons/x";
import {
    type Component,
    type ComponentProps,
    type JSX,
    Show,
    splitProps,
} from "solid-js";
import { Spinner } from "@/components/spinner";
import { cx } from "@/lib/cx";

export const toaster = KToast.toaster;
export const Root = KToast.Root;
export const Title = KToast.Title;
export const Description = KToast.Description;
export const Close = KToast.CloseButton;

export type ToastTone =
    | "default"
    | "success"
    | "error"
    | "warning"
    | "info"
    | "loading";

export function Region(props: ComponentProps<typeof KToast.Region>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KToast.Region
            {...rest}
            class={cx(
                "fixed right-4 bottom-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 outline-none",
                local.class,
            )}
            data-slot="toast-region"
        />
    );
}

export function List(props: ComponentProps<typeof KToast.List>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KToast.List
            {...rest}
            class={cx("flex flex-col gap-2", local.class)}
            data-slot="toast-list"
        />
    );
}

export function ProgressTrack(
    props: ComponentProps<typeof KToast.ProgressTrack>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KToast.ProgressTrack
            {...rest}
            class={cx(
                "mt-2 h-1 w-full overflow-hidden rounded-full bg-muted",
                local.class,
            )}
            data-slot="toast-progress-track"
        />
    );
}

export function ProgressFill(
    props: ComponentProps<typeof KToast.ProgressFill>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KToast.ProgressFill
            {...rest}
            class={cx(
                "h-full w-[var(--kb-toast-progress-fill-width)] bg-primary transition-[width]",
                local.class,
            )}
            data-slot="toast-progress-fill"
        />
    );
}

export function ToastIcon(props: { tone: ToastTone }) {
    const iconClass = "size-4 shrink-0";
    return (
        <Show when={props.tone !== "default"}>
            <span
                class="flex size-4 shrink-0 items-center justify-center pt-0.5"
                data-slot="toast-icon"
            >
                <Show when={props.tone === "success"}>
                    <CircleCheck
                        class={cx(iconClass, "text-success")}
                        aria-hidden="true"
                    />
                </Show>
                <Show when={props.tone === "error"}>
                    <OctagonX
                        class={cx(iconClass, "text-destructive")}
                        aria-hidden="true"
                    />
                </Show>
                <Show when={props.tone === "warning"}>
                    <TriangleAlert
                        class={cx(iconClass, "text-warning")}
                        aria-hidden="true"
                    />
                </Show>
                <Show when={props.tone === "info"}>
                    <Info
                        class={cx(iconClass, "text-muted-foreground")}
                        aria-hidden="true"
                    />
                </Show>
                <Show when={props.tone === "loading"}>
                    <Spinner class={iconClass} aria-hidden="true" />
                </Show>
            </span>
        </Show>
    );
}

export interface ToastOptions {
    title: string;
    description?: string;
    tone?: ToastTone;
    closeLabel: string;
    /** Rendered between the text and the close button. */
    action?: JSX.Element;
    /** Milliseconds before auto-dismiss. Ignored when `persistent` is true. */
    duration?: number;
    /** Keeps the toast until it is dismissed explicitly. */
    persistent?: boolean;
}

export function showToast(options: ToastOptions): number {
    const tone = options.tone ?? "default";
    const ToastComponent: Component<{ toastId: number }> = (props) => (
        <KToast.Root
            toastId={props.toastId}
            duration={options.duration}
            persistent={options.persistent}
            class={cx(
                "relative flex items-start gap-3 rounded-lg border bg-background p-4 pr-10 text-foreground shadow-lg",
                tone === "success" && "border-success/30",
                tone === "error" && "border-destructive/30",
                tone === "warning" && "border-warning/30",
            )}
            data-slot="toast"
            data-tone={tone}
        >
            <ToastIcon tone={tone} />
            <div class="flex min-w-0 flex-1 flex-col gap-1">
                <KToast.Title
                    class="text-sm font-semibold"
                    data-slot="toast-title"
                >
                    {options.title}
                </KToast.Title>
                <Show when={options.description}>
                    <KToast.Description
                        class="text-sm break-words text-muted-foreground"
                        data-slot="toast-description"
                    >
                        {options.description}
                    </KToast.Description>
                </Show>
            </div>
            <Show when={options.action}>
                <div class="shrink-0" data-slot="toast-action">
                    {options.action}
                </div>
            </Show>
            <KToast.CloseButton
                class="absolute top-3 right-3 inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
                aria-label={options.closeLabel}
                data-slot="toast-close"
            >
                <X class="size-4" aria-hidden="true" />
            </KToast.CloseButton>
        </KToast.Root>
    );
    return toaster.show(ToastComponent);
}
