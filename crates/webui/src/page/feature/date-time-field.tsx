import CalendarIcon from "lucide-solid/icons/calendar";
import { createMemo, createSignal, Show } from "solid-js";
import { Button } from "@/components/button";
import { Calendar, startOfDay } from "@/components/calendar";
import * as Popover from "@/components/popover";
import * as TextField from "@/components/text-field";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/i18n/format";

const FALLBACK_TIME = "00:00";

function toTimeValue(value: Date): string {
    const hours = String(value.getHours()).padStart(2, "0");
    const minutes = String(value.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
}

function parseTimeValue(value: string): { hours: number; minutes: number } {
    const [hours, minutes] = value.split(":");
    return { hours: Number(hours) || 0, minutes: Number(minutes) || 0 };
}

/**
 * Epoch milliseconds picked as a calendar day plus a time of day, both in the
 * viewer's own timezone. `null` means "not set", which every caller so far reads
 * as "no limit".
 */
export function DateTimeField(props: {
    label: string;
    value: number | null;
    onChange: (value: number | null) => void;
    description?: string;
    error?: string;
    disabled?: boolean;
    minValue?: Date;
    /** Time of day applied when a day is picked and no time was set yet. */
    defaultTime?: string;
}) {
    const i18n = useI18n();
    const [open, setOpen] = createSignal(false);
    const [time, setTime] = createSignal(
        props.value === null
            ? (props.defaultTime ?? FALLBACK_TIME)
            : toTimeValue(new Date(props.value)),
    );

    const selected = createMemo(() =>
        props.value === null ? undefined : new Date(props.value),
    );
    const formatted = createMemo(() =>
        props.value === null
            ? undefined
            : formatDateTime(props.value, i18n.locale()),
    );

    const commit = (day: Date, timeValue: string) => {
        const { hours, minutes } = parseTimeValue(timeValue);
        const next = startOfDay(day);
        next.setHours(hours, minutes, 0, 0);
        props.onChange(next.getTime());
    };

    return (
        <div class="flex flex-col gap-1.5" data-slot="date-time-field">
            <span class="text-sm font-medium">{props.label}</span>
            <Popover.Root open={open()} onOpenChange={setOpen}>
                <Popover.Trigger
                    as={Button}
                    variant="outline"
                    type="button"
                    disabled={props.disabled}
                    aria-invalid={props.error ? true : undefined}
                    class="w-full justify-between px-3 font-normal aria-invalid:border-destructive"
                >
                    <span
                        class={
                            formatted() ? undefined : "text-muted-foreground"
                        }
                    >
                        {formatted() ?? i18n.t("calendar.selectDate")}
                    </span>
                    <CalendarIcon
                        class="text-muted-foreground"
                        aria-hidden="true"
                    />
                </Popover.Trigger>
                <Popover.Content arrow={false} class="w-auto p-0">
                    <Calendar
                        value={selected()}
                        minValue={props.minValue}
                        locale={i18n.locale()}
                        labels={{
                            previousMonth: i18n.t("calendar.previousMonth"),
                            nextMonth: i18n.t("calendar.nextMonth"),
                        }}
                        onChange={(day) => commit(day, time())}
                    />
                    <div class="flex items-end gap-2 border-t p-3">
                        <TextField.Root class="flex-1">
                            <TextField.Label class="text-xs text-muted-foreground">
                                {i18n.t("calendar.time")}
                            </TextField.Label>
                            <TextField.Input
                                type="time"
                                value={time()}
                                onInput={(event) => {
                                    const next = event.currentTarget.value;
                                    setTime(next || FALLBACK_TIME);
                                    const current = selected();
                                    if (current) commit(current, next);
                                }}
                            />
                        </TextField.Root>
                        <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            onClick={() => {
                                props.onChange(null);
                                setOpen(false);
                            }}
                        >
                            {i18n.t("common.clear")}
                        </Button>
                    </div>
                </Popover.Content>
            </Popover.Root>
            <Show
                when={props.error}
                fallback={
                    <Show when={props.description}>
                        <p class="text-xs text-muted-foreground">
                            {props.description}
                        </p>
                    </Show>
                }
            >
                <p class="text-xs text-destructive">{props.error}</p>
            </Show>
        </div>
    );
}
