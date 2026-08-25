import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export interface FieldsetProps
    extends JSX.FieldsetHTMLAttributes<HTMLFieldSetElement> {
    class?: string;
    legend?: JSX.Element;
}

export function Fieldset(props: FieldsetProps) {
    return (
        <fieldset
            {...props}
            class={cx("flex flex-col gap-4", props.class)}
            data-slot="fieldset"
        >
            {props.legend && (
                <legend class="mb-1 text-sm font-semibold">
                    {props.legend}
                </legend>
            )}
            {props.children}
        </fieldset>
    );
}
