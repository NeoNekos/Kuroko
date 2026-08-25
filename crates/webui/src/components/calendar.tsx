import ChevronLeft from "lucide-solid/icons/chevron-left";
import ChevronRight from "lucide-solid/icons/chevron-right";
import { createMemo, createSignal, For, Index } from "solid-js";
import { Button } from "@/components/button";
import { cx } from "@/lib/cx";

const WEEK_LENGTH = 7;
const VISIBLE_WEEKS = 6;

export type CalendarLabels = {
    previousMonth: string;
    nextMonth: string;
};

export function startOfDay(value: Date): Date {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return date;
}

function startOfMonth(value: Date): Date {
    const date = startOfDay(value);
    date.setDate(1);
    return date;
}

function addDays(value: Date, amount: number): Date {
    const date = new Date(value);
    date.setDate(date.getDate() + amount);
    return date;
}

function addMonths(value: Date, amount: number): Date {
    const date = startOfMonth(value);
    date.setMonth(date.getMonth() + amount);
    return date;
}

function addMonthsKeepingDay(value: Date, amount: number): Date {
    const target = addMonths(value, amount);
    const lastDay = addDays(addMonths(target, 1), -1).getDate();
    target.setDate(Math.min(value.getDate(), lastDay));
    return target;
}

function isSameDay(left: Date, right: Date): boolean {
    return (
        left.getFullYear() === right.getFullYear() &&
        left.getMonth() === right.getMonth() &&
        left.getDate() === right.getDate()
    );
}

function isSameMonth(left: Date, right: Date): boolean {
    return (
        left.getFullYear() === right.getFullYear() &&
        left.getMonth() === right.getMonth()
    );
}

function dayKey(value: Date): string {
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${value.getFullYear()}-${month}-${day}`;
}

/** `0` is Sunday, matching `Date.prototype.getDay`. */
function firstDayOfWeek(locale: string): number {
    type WeekInfo = { firstDay: number };
    type LocaleWithWeekInfo = Intl.Locale & {
        getWeekInfo?: () => WeekInfo;
        weekInfo?: WeekInfo;
    };
    try {
        const resolved = new Intl.Locale(locale) as LocaleWithWeekInfo;
        
        const firstDay =
            resolved.getWeekInfo?.().firstDay ?? resolved.weekInfo?.firstDay;
        if (firstDay) return firstDay % WEEK_LENGTH;
    } catch {
        // An unsupported locale tag falls through to the Sunday default.
    }
    return 0;
}

function weekdayLabels(locale: string, firstDay: number): string[] {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
    // 2024-01-07 is a Sunday, so adding the offset lands on each weekday.
    const sunday = new Date(2024, 0, 7);
    return Array.from({ length: WEEK_LENGTH }, (_, index) =>
        formatter.format(addDays(sunday, (firstDay + index) % WEEK_LENGTH)),
    );
}

function monthGrid(month: Date, firstDay: number): Date[][] {
    const first = startOfMonth(month);
    const lead = (first.getDay() - firstDay + WEEK_LENGTH) % WEEK_LENGTH;
    const start = addDays(first, -lead);
    return Array.from({ length: VISIBLE_WEEKS }, (_, week) =>
        Array.from({ length: WEEK_LENGTH }, (_, day) =>
            addDays(start, week * WEEK_LENGTH + day),
        ),
    );
}

export function Calendar(props: {
    value?: Date;
    minValue?: Date;
    maxValue?: Date;
    locale: string;
    labels: CalendarLabels;
    onChange: (value: Date) => void;
    class?: string;
}) {
    const today = startOfDay(new Date());
    const [monthOverride, setMonthOverride] = createSignal<Date>();
    const [focused, setFocused] = createSignal<Date>();
    let grid: HTMLTableElement | undefined;

    const anchor = () => props.value ?? today;
    const month = createMemo(() => monthOverride() ?? startOfMonth(anchor()));
    const focusedDay = createMemo(() => {
        const current = focused();
        if (current) return current;
        const preferred = props.value ?? today;
        return isSameMonth(preferred, month()) ? preferred : month();
    });

    const firstDay = createMemo(() => firstDayOfWeek(props.locale));
    const weekdays = createMemo(() => weekdayLabels(props.locale, firstDay()));
    const weeks = createMemo(() => monthGrid(month(), firstDay()));
    const caption = createMemo(() =>
        new Intl.DateTimeFormat(props.locale, {
            year: "numeric",
            month: "long",
        }).format(month()),
    );
    const dayNumber = createMemo(
        () => new Intl.NumberFormat(props.locale).format,
    );

    const disabled = (day: Date) => {
        if (props.minValue && day < startOfDay(props.minValue)) return true;
        return props.maxValue ? day > startOfDay(props.maxValue) : false;
    };

    const moveFocus = (next: Date) => {
        setFocused(next);
        if (!isSameMonth(next, month())) setMonthOverride(startOfMonth(next));
        grid?.querySelector<HTMLElement>(
            `[data-day="${dayKey(next)}"]`,
        )?.focus();
    };

    const goToMonth = (amount: number) => {
        const next = addMonths(month(), amount);
        setMonthOverride(next);
        setFocused(undefined);
    };

    const handleKeyDown = (event: KeyboardEvent, day: Date) => {
        const steps: Record<string, number> = {
            ArrowLeft: -1,
            ArrowRight: 1,
            ArrowUp: -WEEK_LENGTH,
            ArrowDown: WEEK_LENGTH,
        };
        const step = steps[event.key];
        if (step !== undefined) {
            event.preventDefault();
            moveFocus(addDays(day, step));
            return;
        }
        if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            const offset =
                (day.getDay() - firstDay() + WEEK_LENGTH) % WEEK_LENGTH;
            moveFocus(
                addDays(
                    day,
                    event.key === "Home" ? -offset : WEEK_LENGTH - 1 - offset,
                ),
            );
            return;
        }
        if (event.key === "PageUp" || event.key === "PageDown") {
            event.preventDefault();
            moveFocus(
                addMonthsKeepingDay(day, event.key === "PageUp" ? -1 : 1),
            );
        }
    };

    return (
        <div
            class={cx("w-fit p-3 [--cell-size:2rem]", props.class)}
            data-slot="calendar"
        >
            <div class="flex items-center justify-between gap-1">
                <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    aria-label={props.labels.previousMonth}
                    onClick={() => goToMonth(-1)}
                >
                    <ChevronLeft aria-hidden="true" />
                </Button>
                <div
                    aria-live="polite"
                    class="text-sm font-medium select-none"
                    data-slot="calendar-caption"
                >
                    {caption()}
                </div>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    aria-label={props.labels.nextMonth}
                    onClick={() => goToMonth(1)}
                >
                    <ChevronRight aria-hidden="true" />
                </Button>
            </div>
            <table
                ref={(element) => {
                    grid = element;
                }}
                aria-label={caption()}
                class="mt-3 w-full border-collapse"
                data-slot="calendar-grid"
            >
                <thead>
                    <tr class="flex">
                        <Index each={weekdays()}>
                            {(label) => (
                                <th
                                    scope="col"
                                    abbr={label()}
                                    class="w-(--cell-size) flex-1 text-center text-[0.8rem] font-normal text-muted-foreground select-none"
                                >
                                    {label()}
                                </th>
                            )}
                        </Index>
                    </tr>
                </thead>
                <tbody>
                    <For each={weeks()}>
                        {(week) => (
                            <tr class="mt-1 flex w-full">
                                <For each={week}>
                                    {(day) => (
                                        <CalendarDay
                                            day={day}
                                            label={dayNumber()(day.getDate())}
                                            outside={!isSameMonth(day, month())}
                                            selected={
                                                props.value !== undefined &&
                                                isSameDay(day, props.value)
                                            }
                                            today={isSameDay(day, today)}
                                            disabled={disabled(day)}
                                            tabbable={isSameDay(
                                                day,
                                                focusedDay(),
                                            )}
                                            onSelect={() => {
                                                setFocused(day);
                                                props.onChange(day);
                                            }}
                                            onKeyDown={(event) =>
                                                handleKeyDown(event, day)
                                            }
                                        />
                                    )}
                                </For>
                            </tr>
                        )}
                    </For>
                </tbody>
            </table>
        </div>
    );
}

function CalendarDay(props: {
    day: Date;
    label: string;
    outside: boolean;
    selected: boolean;
    today: boolean;
    disabled: boolean;
    tabbable: boolean;
    onSelect: () => void;
    onKeyDown: (event: KeyboardEvent) => void;
}) {
    return (
        <td class="aspect-square w-(--cell-size) flex-1 p-0 text-center">
            <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                tabIndex={props.tabbable ? 0 : -1}
                disabled={props.disabled}
                aria-pressed={props.selected}
                aria-current={props.today ? "date" : undefined}
                data-day={dayKey(props.day)}
                data-outside={props.outside || undefined}
                data-today={props.today || undefined}
                data-selected={props.selected || undefined}
                class={cx(
                    "size-full font-normal",
                    props.outside && "text-muted-foreground",
                    props.today && !props.selected && "bg-accent",
                    props.selected &&
                        "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
                )}
                onClick={props.onSelect}
                onKeyDown={props.onKeyDown}
            >
                {props.label}
            </Button>
        </td>
    );
}
