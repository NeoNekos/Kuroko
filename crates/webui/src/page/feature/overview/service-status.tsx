import Timer from "lucide-solid/icons/timer";
import Zap from "lucide-solid/icons/zap";
import { For } from "solid-js";
import { Status } from "@/components/status";
import { useI18n } from "@/lib/i18n";
import type { OverviewService } from "./model";

export function ServiceStatus(props: { service: OverviewService }) {
    const i18n = useI18n();
    return (
        <section class="relative min-h-[124px] overflow-hidden rounded-lg border bg-card">
            <div class="pointer-events-none absolute inset-y-0 right-0 w-64 opacity-85 [mask-image:linear-gradient(to_right,transparent,white_75%)] dark:opacity-45 dark:[mask-image:linear-gradient(to_right,transparent,black_100%)]">
                <img
                    src="/pid72173511@29499782.webp"
                    alt=""
                    class="absolute -bottom-20 right-0 h-72 w-auto max-w-none object-contain"
                />
            </div>
            <div class="relative px-3.5 py-3">
                <h2 class="text-sm font-semibold tracking-tight">
                    {i18n.t("overview.serviceStatus")}
                </h2>
                <div class="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
                    <ServiceMetric
                        icon={Zap}
                        label={i18n.t("overview.tps")}
                        value={`${props.service.throughput.toFixed(1)} tok/s`}
                    />
                    <ServiceMetric
                        icon={Timer}
                        label={i18n.t("overview.latency")}
                        value={`${props.service.averageLatencyMs}ms`}
                    />
                </div>
                <div class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-2.5">
                    <span class="text-xs text-muted-foreground">
                        {i18n.t("overview.modelHealth")}
                    </span>
                    <For each={props.service.modelHealth}>
                        {(model) => {
                            const rate = model.requestCount
                                ? (model.successCount / model.requestCount) *
                                  100
                                : 0;
                            return (
                                <Status
                                    class="text-[11px]"
                                    variant="plain"
                                    tone={
                                        rate >= 95
                                            ? "success"
                                            : rate >= 80
                                              ? "warning"
                                              : "danger"
                                    }
                                >
                                    {model.modelId} {rate.toFixed(1)}%
                                </Status>
                            );
                        }}
                    </For>
                </div>
            </div>
        </section>
    );
}

function ServiceMetric(props: {
    icon: typeof Timer;
    label: string;
    value: string;
}) {
    const MetricIcon = props.icon;

    return (
        <div class="flex items-center gap-2">
            <MetricIcon
                class="size-3.5 stroke-[1.75] text-muted-foreground"
                aria-hidden="true"
            />
            <span class="text-xs text-muted-foreground">{props.label}</span>
            <span class="text-xs font-medium tabular-nums">{props.value}</span>
        </div>
    );
}
