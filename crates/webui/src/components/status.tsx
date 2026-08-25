import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export type StatusTone = "success" | "warning" | "danger" | "neutral";
export type StatusVariant = "badge" | "plain";

export interface StatusProps {
    tone?: StatusTone;
    variant?: StatusVariant;
    children: JSX.Element;
    class?: string;
}

export function Status(props: StatusProps) {
    const tone = () => props.tone ?? "neutral";
    const variant = () => props.variant ?? "badge";
    return (
        <span
            class={cx(
                "inline-flex items-center gap-1.5 text-xs font-medium",
                variant() === "badge" && "rounded-md px-2 py-0.5",
                tone() === "success" &&
                    (variant() === "badge"
                        ? "bg-success/10 text-success"
                        : "text-success"),
                tone() === "warning" &&
                    (variant() === "badge"
                        ? "bg-warning/10 text-warning"
                        : "text-warning"),
                tone() === "danger" &&
                    (variant() === "badge"
                        ? "bg-destructive/10 text-destructive"
                        : "text-destructive"),
                tone() === "neutral" &&
                    (variant() === "badge"
                        ? "bg-muted text-muted-foreground"
                        : "text-muted-foreground"),
                props.class,
            )}
            data-slot="status"
        >
            <span class="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {props.children}
        </span>
    );
}
