import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export interface EmptyStateProps {
    title: JSX.Element;
    description?: JSX.Element;
    action?: JSX.Element;
    class?: string;
}

export function EmptyState(props: EmptyStateProps) {
    return (
        <div
            class={cx(
                "flex min-h-44 flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-10 text-center",
                props.class,
            )}
            data-slot="empty-state"
        >
            <div class="flex flex-col gap-1">
                <h3 class="text-sm font-medium">{props.title}</h3>
                {props.description && (
                    <p class="max-w-md text-sm text-muted-foreground">
                        {props.description}
                    </p>
                )}
            </div>
            {props.action}
        </div>
    );
}
