import { For } from "solid-js";
import { useI18n } from "@/lib/i18n";
import type { OverviewActivityPoint } from "./model";

function ActivityBars(props: {
    data: OverviewActivityPoint[];
    value: (point: OverviewActivityPoint) => number;
    format: (value: number) => string;
}) {
    const max = () => Math.max(1, ...props.data.map(props.value));
    return (
        <div class="flex h-48 items-end gap-2 pt-4">
            <For each={props.data}>
                {(point) => {
                    const value = () => props.value(point);
                    return (
                        <div class="flex min-w-0 flex-1 flex-col items-center justify-end gap-2">
                            <div class="flex h-36 w-full items-end justify-center">
                                <div
                                    class="w-full max-w-9 rounded-sm bg-primary/75 transition-[height]"
                                    style={{
                                        height: `${Math.max(4, (value() / max()) * 100)}%`,
                                    }}
                                    title={props.format(value())}
                                />
                            </div>
                            <span class="truncate text-[11px] text-muted-foreground">
                                {point.label}
                            </span>
                        </div>
                    );
                }}
            </For>
        </div>
    );
}

export function ActivitySummary(props: { activity: OverviewActivityPoint[] }) {
    const i18n = useI18n();
    return (
        <section class="flex flex-col gap-3">
            <h2 class="text-base font-semibold tracking-tight">
                {i18n.t("overview.activity")}
            </h2>
            <div class="grid gap-4 xl:grid-cols-2">
                <div class="rounded-lg border bg-card p-4">
                    <div class="flex items-center justify-between gap-3">
                        <h3 class="text-sm font-medium">
                            {i18n.t("overview.requestVolume")}
                        </h3>
                        <span class="text-xs text-muted-foreground">
                            {i18n.t("overview.calls")}
                        </span>
                    </div>
                    <ActivityBars
                        data={props.activity}
                        value={(point) => point.requests}
                        format={(value) => String(value)}
                    />
                </div>
                <div class="rounded-lg border bg-card p-4">
                    <div class="flex items-center justify-between gap-3">
                        <h3 class="text-sm font-medium">
                            {i18n.t("overview.costDistribution")}
                        </h3>
                        <span class="text-xs text-muted-foreground">USD</span>
                    </div>
                    <ActivityBars
                        data={props.activity}
                        value={(point) => point.cost}
                        format={(value) => `$${value.toFixed(2)}`}
                    />
                </div>
            </div>
        </section>
    );
}
