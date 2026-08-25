import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export interface PageHeaderProps {
    title: JSX.Element;
    description?: JSX.Element;
    badge?: JSX.Element;
    actions?: JSX.Element;
    class?: string;
}

export function PageHeader(props: PageHeaderProps) {
    return (
        <header
            class={cx(
                "flex min-h-10 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
                props.class,
            )}
            data-slot="page-header"
        >
            <div class="min-w-0 flex flex-col gap-1">
                <div class="flex flex-wrap items-center gap-2">
                    <h1 class="text-xl font-semibold tracking-tight">
                        {props.title}
                    </h1>
                    {props.badge}
                </div>
                {props.description && (
                    <p class="text-sm text-muted-foreground">
                        {props.description}
                    </p>
                )}
            </div>
            {props.actions && (
                <div class="flex shrink-0 items-center gap-2">
                    {props.actions}
                </div>
            )}
        </header>
    );
}
