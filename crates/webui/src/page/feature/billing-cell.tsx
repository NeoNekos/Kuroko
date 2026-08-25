import * as HoverCard from "@/components/hover-card";
import * as Progress from "@/components/progress";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/i18n/format";

/**
 * Cumulative spend against a cost limit, in the fixed-point units the API
 * returns. Shared by every resource that carries a quota.
 */
export function BillingCell(props: {
    usedUnits: number;
    limitUnits: number | null;
    class?: string;
}) {
    const i18n = useI18n();
    const used = () => props.usedUnits / 1_000_000;
    const limit = () =>
        props.limitUnits === null ? null : props.limitUnits / 1_000_000;
    const percentage = () => {
        const ceiling = limit();
        if (ceiling === null || ceiling === 0) return 0;
        return Math.min(100, (used() / ceiling) * 100);
    };
    const remaining = () => {
        const ceiling = limit();
        return ceiling === null ? null : Math.max(0, ceiling - used());
    };
    const currency = (value: number) => formatCurrency(value, i18n.locale());
    return (
        <HoverCard.Root openDelay={250} closeDelay={80}>
            <HoverCard.Trigger
                as="span"
                tabIndex={0}
                class={props.class ?? "block w-36 cursor-default"}
            >
                <div class="flex items-center justify-between gap-2 font-mono text-xs">
                    <span>{currency(used())}</span>
                    <span class="text-muted-foreground">
                        {limit() === null
                            ? i18n.t("common.unlimited")
                            : currency(limit() as number)}
                    </span>
                </div>
                <Progress.Root
                    value={percentage()}
                    aria-label={i18n.t("billing.usedPercentage")}
                    class="mt-1.5"
                >
                    <Progress.Track>
                        <Progress.Fill />
                    </Progress.Track>
                </Progress.Root>
            </HoverCard.Trigger>
            <HoverCard.Content>
                <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-xs">
                    <dt class="text-background/70">
                        {i18n.t("billing.usedPercentage")}
                    </dt>
                    <dd class="text-right font-medium tabular-nums">
                        {percentage().toFixed(2)}%
                    </dd>
                    <dt class="text-background/70">
                        {i18n.t("billing.currentUsage")}
                    </dt>
                    <dd class="text-right font-mono">{currency(used())}</dd>
                    <dt class="text-background/70">
                        {i18n.t("billing.remainingQuota")}
                    </dt>
                    <dd class="text-right font-mono">
                        {remaining() === null
                            ? i18n.t("common.unlimited")
                            : currency(remaining() as number)}
                    </dd>
                    <dt class="text-background/70">
                        {i18n.t("billing.limitQuota")}
                    </dt>
                    <dd class="text-right font-mono">
                        {limit() === null
                            ? i18n.t("common.unlimited")
                            : currency(limit() as number)}
                    </dd>
                </dl>
            </HoverCard.Content>
        </HoverCard.Root>
    );
}
