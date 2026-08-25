import {
    type ButtonRootProps,
    Button as KobalteButton,
} from "@kobalte/core/button";
import { type JSX, splitProps } from "solid-js";
import { Spinner } from "@/components/spinner";
import { cx } from "@/lib/cx";

export type ButtonVariant =
    | "default"
    | "primary"
    | "secondary"
    | "outline"
    | "ghost"
    | "destructive"
    | "link";

export type ButtonSize =
    | "xs"
    | "sm"
    | "default"
    | "md"
    | "lg"
    | "icon-xs"
    | "icon-sm"
    | "icon"
    | "icon-lg";

export type ButtonProps = ButtonRootProps &
    JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
        variant?: ButtonVariant;
        size?: ButtonSize;
        loading?: boolean;
        class?: string;
        children?: JSX.Element;
    };

const variantClasses: Record<ButtonVariant, string> = {
    default: "bg-primary text-primary-foreground hover:bg-primary/90",
    primary: "bg-primary text-primary-foreground hover:bg-primary/90",
    secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
    outline:
        "border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
    ghost: "hover:bg-accent hover:text-accent-foreground",
    destructive:
        "bg-destructive text-destructive-foreground hover:bg-destructive/90",
    link: "text-link underline-offset-4 hover:underline",
};

const sizeClasses: Record<ButtonSize, string> = {
    xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5",
    sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5",
    default: "h-9 px-4 py-2 has-[>svg]:px-3",
    md: "h-9 px-4 py-2 has-[>svg]:px-3",
    lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
    "icon-xs": "size-6 rounded-md px-0 [&_svg:not([class*='size-'])]:size-3",
    "icon-sm": "size-8 rounded-md px-0",
    icon: "size-9 rounded-md px-0",
    "icon-lg": "size-10 rounded-md px-0",
};

export function Button(props: ButtonProps) {
    const [local, rest] = splitProps(props, [
        "class",
        "variant",
        "size",
        "loading",
        "children",
    ]);
    const variant = () => local.variant ?? "default";
    const size = () => local.size ?? "default";

    return (
        <KobalteButton
            {...rest}
            disabled={local.loading || rest.disabled}
            class={cx(
                "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
                variantClasses[variant()],
                sizeClasses[size()],
                local.class,
            )}
            aria-busy={local.loading || undefined}
            data-slot="button"
            data-variant={variant()}
            data-size={size()}
        >
            {local.loading ? <Spinner aria-hidden="true" /> : local.children}
        </KobalteButton>
    );
}
