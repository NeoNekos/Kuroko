import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export function ResourceList(props: { children: JSX.Element; class?: string }) {
    return (
        <div
            class={cx("divide-y rounded-lg border bg-card", props.class)}
            data-slot="resource-list"
        >
            {props.children}
        </div>
    );
}

export function ResourceListItem(props: {
    children: JSX.Element;
    class?: string;
}) {
    return (
        <div
            class={cx(
                "flex items-start justify-between gap-3 p-4",
                props.class,
            )}
            data-slot="resource-list-item"
        >
            {props.children}
        </div>
    );
}
