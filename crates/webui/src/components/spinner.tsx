import LoaderCircle from "lucide-solid/icons/loader-circle";
import { type JSX, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export interface SpinnerProps extends JSX.SvgSVGAttributes<SVGSVGElement> {
    class?: string;
}

export function Spinner(props: SpinnerProps) {
    const [local, rest] = splitProps(props, ["class"]);
    const hidden =
        rest["aria-hidden"] === true || rest["aria-hidden"] === "true";

    return (
        <LoaderCircle
            {...rest}
            role={rest.role ?? (hidden ? "presentation" : "status")}
            aria-label={rest["aria-label"] ?? (hidden ? undefined : "Loading")}
            class={cx("size-4 animate-spin", local.class)}
            data-slot="spinner"
        />
    );
}
