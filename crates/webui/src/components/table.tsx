import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export function TableShell(
    props: JSX.HTMLAttributes<HTMLDivElement> & { children: JSX.Element },
) {
    const { children, class: className, ...rest } = props;
    return (
        <div
            {...rest}
            class={cx(
                "min-w-0 max-w-full overflow-hidden rounded-lg border bg-card",
                className,
            )}
            data-slot="table-shell"
        >
            {children}
        </div>
    );
}

export function Table(props: JSX.HTMLAttributes<HTMLTableElement>) {
    return (
        <div
            class="relative w-full overflow-x-auto overscroll-x-contain"
            data-slot="table-container"
        >
            <table
                {...props}
                class={cx("w-full caption-bottom text-sm", props.class)}
                data-slot="table"
            />
        </div>
    );
}

export function TableHeader(
    props: JSX.HTMLAttributes<HTMLTableSectionElement>,
) {
    return (
        <thead
            {...props}
            class={cx("[&_tr]:border-b", props.class)}
            data-slot="table-header"
        />
    );
}

export function TableBody(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
    return (
        <tbody
            {...props}
            class={cx("[&_tr:last-child]:border-0", props.class)}
            data-slot="table-body"
        />
    );
}

export function TableRow(props: JSX.HTMLAttributes<HTMLTableRowElement>) {
    return (
        <tr
            {...props}
            class={cx(
                "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
                props.class,
            )}
            data-slot="table-row"
        />
    );
}

export function TableHead(props: JSX.ThHTMLAttributes<HTMLTableCellElement>) {
    return (
        <th
            {...props}
            scope={props.scope ?? "col"}
            class={cx(
                "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
                props.class,
            )}
            data-slot="table-head"
        />
    );
}

export function TableCell(props: JSX.TdHTMLAttributes<HTMLTableCellElement>) {
    return (
        <td
            {...props}
            class={cx(
                "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
                props.class,
            )}
            data-slot="table-cell"
        />
    );
}
