import {
    Separator as KobalteSeparator,
    type SeparatorRootProps,
} from "@kobalte/core/separator";
import { splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export interface SeparatorProps extends SeparatorRootProps {
    class?: string;
}

export function Separator(props: SeparatorProps) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KobalteSeparator
            {...rest}
            class={cx(
                "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px",
                local.class,
            )}
            data-slot="separator"
        />
    );
}
