import * as KProgress from "@kobalte/core/progress";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export function Root(props: ComponentProps<typeof KProgress.Root>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KProgress.Root
            {...rest}
            class={cx("relative w-full", local.class)}
            data-slot="progress"
        />
    );
}

export function Track(props: ComponentProps<typeof KProgress.Track>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KProgress.Track
            {...rest}
            class={cx(
                "relative h-1.5 w-full overflow-hidden rounded-full bg-primary/20",
                local.class,
            )}
            data-slot="progress-track"
        />
    );
}

export function Fill(props: ComponentProps<typeof KProgress.Fill>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KProgress.Fill
            {...rest}
            class={cx(
                "h-full bg-primary transition-[width] duration-200 ease-out [width:var(--kb-progress-fill-width)]",
                local.class,
            )}
            data-slot="progress-fill"
        />
    );
}

export const Label = KProgress.Label;
export const ValueLabel = KProgress.ValueLabel;
