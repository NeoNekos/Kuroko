import type { JSX } from "solid-js";
import { cx } from "@/lib/cx";

export interface FormMessageProps {
    children?: JSX.Element;
    class?: string;
}

export function FormMessage(props: FormMessageProps) {
    return (
        <p
            class={cx("text-sm text-destructive", props.class)}
            data-slot="form-message"
            role="alert"
        >
            {props.children}
        </p>
    );
}
