import ArrowUpRight from "lucide-solid/icons/arrow-up-right";
import { For } from "solid-js";
import { Button } from "@/components/button";
import { Status } from "@/components/status";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableShell,
} from "@/components/table";
import { useI18n } from "@/lib/i18n";
import {
    formatCurrency,
    formatDateTime,
    formatInteger,
} from "@/lib/i18n/format";
import type { OverviewRequest } from "./model";

export function RecentRequests(props: { requests: OverviewRequest[] }) {
    const i18n = useI18n();
    return (
        <section class="flex flex-col gap-3">
            <div class="flex items-center justify-between gap-3">
                <h2 class="text-base font-semibold tracking-tight">
                    {i18n.t("overview.recentRequests")}
                </h2>
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => (window.location.href = "/requests")}
                >
                    {i18n.t("overview.viewLog")}
                    <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
            </div>
            <div class="hidden md:block">
                <TableShell>
                    <Table class="min-w-[44rem]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {i18n.t("overview.request")}
                                </TableHead>
                                <TableHead>
                                    {i18n.t("overview.model")}
                                </TableHead>
                                <TableHead>
                                    {i18n.t("overview.tokens")}
                                </TableHead>
                                <TableHead>{i18n.t("overview.cost")}</TableHead>
                                <TableHead>
                                    {i18n.t("overview.status")}
                                </TableHead>
                                <TableHead>{i18n.t("overview.time")}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            <For each={props.requests}>
                                {(request) => (
                                    <TableRow>
                                        <TableCell class="font-mono text-xs text-muted-foreground">
                                            {request.id}
                                        </TableCell>
                                        <TableCell class="font-medium">
                                            {request.modelId}
                                        </TableCell>
                                        <TableCell>
                                            {formatInteger(
                                                request.totalTokens,
                                                i18n.locale(),
                                            )}
                                        </TableCell>
                                        <TableCell class="font-mono text-xs">
                                            {formatCurrency(
                                                request.finalCost,
                                                i18n.locale(),
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Status
                                                variant="plain"
                                                tone={
                                                    request.status ===
                                                    "completed"
                                                        ? "success"
                                                        : "danger"
                                                }
                                            >
                                                {i18n.t(
                                                    `overview.${request.status}`,
                                                )}
                                            </Status>
                                        </TableCell>
                                        <TableCell class="text-muted-foreground">
                                            {formatDateTime(
                                                request.startedAtMs,
                                                i18n.locale(),
                                            )}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </For>
                        </TableBody>
                    </Table>
                </TableShell>
            </div>
            <div class="divide-y rounded-lg border bg-card md:hidden">
                <For each={props.requests}>
                    {(request) => (
                        <div class="flex items-start justify-between gap-3 p-3">
                            <div class="min-w-0">
                                <p class="truncate text-sm font-medium">
                                    {request.modelId}
                                </p>
                                <p class="font-mono text-xs text-muted-foreground">
                                    {request.id}
                                </p>
                                <p class="mt-1 text-xs text-muted-foreground">
                                    {formatInteger(
                                        request.totalTokens,
                                        i18n.locale(),
                                    )}{" "}
                                    ·{" "}
                                    {formatCurrency(
                                        request.finalCost,
                                        i18n.locale(),
                                    )}
                                </p>
                            </div>
                            <Status
                                variant="plain"
                                tone={
                                    request.status === "completed"
                                        ? "success"
                                        : "danger"
                                }
                            >
                                {i18n.t(`overview.${request.status}`)}
                            </Status>
                        </div>
                    )}
                </For>
            </div>
        </section>
    );
}
