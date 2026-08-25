import { Show } from "solid-js";
import * as Tooltip from "@/components/tooltip";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/i18n/format";

/** Compact in the cell, full precision in the tooltip. */
export function DateTimeCell(props: { value: number | null; empty?: string }) {
    const i18n = useI18n();
    const compact = () =>
        props.value == null
            ? (props.empty ?? i18n.t("common.notAvailable"))
            : formatDateTime(props.value, i18n.locale());
    const precise = () =>
        props.value == null
            ? ""
            : new Intl.DateTimeFormat(i18n.locale(), {
                  dateStyle: "full",
                  timeStyle: "medium",
              }).format(props.value);
    return (
        <div class="max-w-40 min-w-0">
            <Tooltip.Root openDelay={250} closeDelay={50}>
                <Tooltip.Trigger
                    as="span"
                    tabIndex={0}
                    class="inline-block max-w-full truncate align-middle text-xs tabular-nums text-muted-foreground"
                >
                    {compact()}
                </Tooltip.Trigger>
                <Show when={props.value != null}>
                    <Tooltip.Content>{precise()}</Tooltip.Content>
                </Show>
            </Tooltip.Root>
        </div>
    );
}
