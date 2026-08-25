import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export interface SkeletonProps extends JSX.HTMLAttributes<HTMLDivElement> {
    class?: string;
}

export function Skeleton(props: SkeletonProps) {
    return (
        <div
            {...props}
            aria-hidden={props["aria-hidden"] ?? "true"}
            class={cx("rounded-md", props.class)}
            data-slot="skeleton"
        />
    );
}
