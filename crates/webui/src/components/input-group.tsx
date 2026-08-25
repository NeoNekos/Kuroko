import Search from "lucide-solid/icons/search";
import type { JSX } from "solid-js";
import { splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export function Root(props: JSX.HTMLAttributes<HTMLDivElement>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <div
            {...rest}
            class={cx(
                "group/input-group relative flex min-h-8 w-full min-w-0 items-center rounded-md border border-input bg-transparent shadow-xs outline-none transition-[color,box-shadow] has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-[3px] has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50",
                local.class,
            )}
            data-slot="input-group"
        >
            {local.children}
        </div>
    );
}

export function Addon(
    props: JSX.HTMLAttributes<HTMLDivElement> & {
        align?: "inline-start" | "inline-end";
    },
) {
    const [local, rest] = splitProps(props, ["class", "align", "children"]);
    const align = () => local.align ?? "inline-start";
    return (
        <div
            {...rest}
            class={cx(
                "flex shrink-0 items-center justify-center gap-2 px-2.5 text-sm text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
                align() === "inline-end" && "order-last",
                local.class,
            )}
            data-align={align()}
            data-slot="input-group-addon"
        >
            {local.children}
        </div>
    );
}

export function Input(props: JSX.InputHTMLAttributes<HTMLInputElement>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <input
            {...rest}
            class={cx(
                "h-8 min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
                local.class,
            )}
            data-slot="input-group-control"
        />
    );
}

export function SearchInput(props: JSX.InputHTMLAttributes<HTMLInputElement>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <Root class={local.class}>
            <Addon>
                <Search aria-hidden="true" />
            </Addon>
            <Input {...rest} type="search" class="pl-0" />
        </Root>
    );
}
