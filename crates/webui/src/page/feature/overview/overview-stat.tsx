import type { JSX } from "solid-js";
import { Dynamic } from "solid-js/web";

export function OverviewStat(props: {
    label: string;
    value: string;
    detail: string;
    icon: (props: JSX.SvgSVGAttributes<SVGSVGElement>) => JSX.Element;
    tone?: "default" | "success" | "warning" | "danger";
}) {
    return (
        <div class="rounded-lg border bg-card px-3.5 py-3">
            <div class="flex items-center justify-between gap-3">
                <p class="text-xs font-medium uppercase tracking-[0.08em] text-muted-foreground">
                    {props.label}
                </p>
                <span
                    class="flex size-6 items-center justify-center rounded-md bg-muted text-muted-foreground [&_svg]:size-3 [&_svg]:stroke-[1.75]"
                    classList={{
                        "bg-success/10 text-success": props.tone === "success",
                        "bg-warning/10 text-warning": props.tone === "warning",
                        "bg-destructive/10 text-destructive":
                            props.tone === "danger",
                    }}
                >
                    <Dynamic component={props.icon} aria-hidden="true" />
                </span>
            </div>
            <p
                class="mt-1 text-xl font-semibold tracking-tight tabular-nums"
                classList={{
                    "text-success": props.tone === "success",
                    "text-warning": props.tone === "warning",
                    "text-destructive": props.tone === "danger",
                }}
            >
                {props.value}
            </p>
            <p class="text-xs text-muted-foreground">{props.detail}</p>
        </div>
    );
}
