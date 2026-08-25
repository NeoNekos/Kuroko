import * as KTabs from "@kobalte/core/tabs";
import { type ComponentProps, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export function Root(props: ComponentProps<typeof KTabs.Root>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTabs.Root
            {...rest}
            class={cx("flex flex-col gap-2", local.class)}
            data-slot="tabs"
        />
    );
}

export function List(props: ComponentProps<typeof KTabs.List>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTabs.List
            {...rest}
            class={cx(
                "inline-flex h-9 w-fit items-center justify-center rounded-lg bg-muted p-[3px] text-muted-foreground",
                local.class,
            )}
            data-slot="tabs-list"
        />
    );
}

export function Trigger(props: ComponentProps<typeof KTabs.Trigger>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTabs.Trigger
            {...rest}
            class={cx(
                "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[selected]:bg-background data-[selected]:text-foreground data-[selected]:shadow-sm",
                local.class,
            )}
            data-slot="tabs-trigger"
        />
    );
}

export function Content(props: ComponentProps<typeof KTabs.Content>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KTabs.Content
            {...rest}
            class={cx("flex-1 outline-none", local.class)}
            data-slot="tabs-content"
        />
    );
}

export const Indicator = KTabs.Indicator;
