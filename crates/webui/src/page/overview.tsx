import Activity from "lucide-solid/icons/activity";
import Gauge from "lucide-solid/icons/gauge";
import MemoryStick from "lucide-solid/icons/memory-stick";
import RefreshCw from "lucide-solid/icons/refresh-cw";
import Server from "lucide-solid/icons/server";
import { createMemo, createSignal, Show } from "solid-js";
import { Button } from "@/components/button";
import { PageHeader } from "@/components/page-header";
import { useI18n } from "@/lib/i18n";
import { formatCurrency, formatInteger } from "@/lib/i18n/format";
import { useSession } from "@/lib/session/controller";
import { ActivitySummary } from "@/page/feature/overview/activity-summary";
import { createOverviewFixture } from "@/page/feature/overview/fixture";
import { OverviewStat } from "@/page/feature/overview/overview-stat";
import { RecentRequests } from "@/page/feature/overview/recent-requests";
import { ServiceStatus } from "@/page/feature/overview/service-status";

export function OverviewPage() {
    const i18n = useI18n();
    const session = useSession();
    const [refreshKey, setRefreshKey] = createSignal(0);
    const data = createMemo(() =>
        createOverviewFixture("24h", Date.now() + refreshKey()),
    );
    const isPrivileged = () => session.session()?.user.role !== "user";
    const successRate = () => {
        const summary = data().summary;
        return summary.requestCount === 0
            ? 0
            : (summary.successCount / summary.requestCount) * 100;
    };

    return (
        <div class="flex flex-col gap-7">
            <PageHeader
                title={i18n.t("overview.title")}
                actions={
                    <div class="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={i18n.t("common.refresh")}
                            title={i18n.t("common.refresh")}
                            onClick={() => setRefreshKey((value) => value + 1)}
                        >
                            <RefreshCw aria-hidden="true" />
                        </Button>
                    </div>
                }
            />

            <section class="flex flex-col gap-3">
                <h2 class="text-base font-semibold tracking-tight">
                    {isPrivileged()
                        ? i18n.t("overview.systemSummary")
                        : i18n.t("overview.personalSummary")}
                </h2>
                <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <OverviewStat
                        label={i18n.t("overview.requests")}
                        value={formatInteger(
                            data().summary.requestCount,
                            i18n.locale(),
                        )}
                        detail={`${data().summary.requestsPerMinute.toFixed(2)} ${i18n.t("overview.averageRpm")}`}
                        icon={Activity}
                    />
                    <OverviewStat
                        label={i18n.t("overview.spend")}
                        value={formatCurrency(
                            data().summary.totalCost,
                            i18n.locale(),
                        )}
                        detail={
                            isPrivileged()
                                ? i18n.t("overview.allGroups")
                                : i18n.t("overview.currentPeriod")
                        }
                        icon={Gauge}
                    />
                    <OverviewStat
                        label={i18n.t("overview.tokens")}
                        value={formatInteger(
                            data().summary.totalTokens,
                            i18n.locale(),
                        )}
                        detail={`${data().summary.tokensPerMinute.toFixed(0)} ${i18n.t("overview.averageTpm")}`}
                        icon={MemoryStick}
                    />
                    <OverviewStat
                        label={i18n.t("overview.successRate")}
                        value={`${successRate().toFixed(2)}%`}
                        detail={`${formatInteger(data().summary.successCount, i18n.locale())} ${i18n.t("overview.completedCount")}`}
                        icon={Server}
                        tone={
                            successRate() >= 95
                                ? "success"
                                : successRate() >= 80
                                  ? "warning"
                                  : "danger"
                        }
                    />
                </div>
            </section>

            <Show when={isPrivileged()}>
                <ServiceStatus service={data().service} />
            </Show>
            <ActivitySummary activity={data().activity} />
            <RecentRequests requests={data().recentRequests} />
        </div>
    );
}
