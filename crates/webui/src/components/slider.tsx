import * as KSlider from "@kobalte/core/slider";
import { type ComponentProps, For, splitProps } from "solid-js";
import { cx } from "@/lib/cx";

export const Root = KSlider.Root;
export const Input = KSlider.Input;

export function Label(props: ComponentProps<typeof KSlider.Label>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSlider.Label
            {...rest}
            class={cx("text-sm font-medium", local.class)}
            data-slot="slider-label"
        />
    );
}

export function ValueLabel(props: ComponentProps<typeof KSlider.ValueLabel>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSlider.ValueLabel
            {...rest}
            class={cx(
                "font-mono text-xs tabular-nums text-muted-foreground",
                local.class,
            )}
            data-slot="slider-value-label"
        />
    );
}

export function Description(props: ComponentProps<typeof KSlider.Description>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSlider.Description
            {...rest}
            class={cx("text-xs text-muted-foreground", local.class)}
            data-slot="slider-description"
        />
    );
}

export function ErrorMessage(
    props: ComponentProps<typeof KSlider.ErrorMessage>,
) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSlider.ErrorMessage
            {...rest}
            class={cx("text-xs text-destructive", local.class)}
            data-slot="slider-error"
        />
    );
}

export function Track(props: ComponentProps<typeof KSlider.Track>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KSlider.Track
            {...rest}
            class={cx(
                "relative h-1.5 w-full grow cursor-pointer rounded-full bg-muted data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5 data-[disabled]:cursor-not-allowed",
                local.class,
            )}
            data-slot="slider-track"
        >
            {local.children}
        </KSlider.Track>
    );
}

export function Fill(props: ComponentProps<typeof KSlider.Fill>) {
    const [local, rest] = splitProps(props, ["class"]);
    return (
        <KSlider.Fill
            {...rest}
            class={cx(
                "absolute h-full rounded-full bg-primary data-[orientation=vertical]:w-full",
                local.class,
            )}
            data-slot="slider-fill"
        />
    );
}

export function Thumb(props: ComponentProps<typeof KSlider.Thumb>) {
    const [local, rest] = splitProps(props, ["class", "children"]);
    return (
        <KSlider.Thumb
            {...rest}
            // Kobalte positions the thumb with an inline `left` plus
            // `translateX(-50%)`, so vertical centring has to come from the box
            // model rather than another transform.
            class={cx(
                "top-0 bottom-0 my-auto block size-4 shrink-0 rounded-full border border-primary bg-background shadow-sm ring-ring/50 outline-none transition-[box-shadow] hover:ring-4 focus-visible:ring-4 data-[disabled]:pointer-events-none",
                local.class,
            )}
            data-slot="slider-thumb"
        >
            {local.children ?? <KSlider.Input />}
        </KSlider.Thumb>
    );
}

/**
 * Single-thumb slider with the usual anatomy already wired. Reach for the
 * compound parts directly when a range or a custom track is needed.
 */
export function Slider(
    props: ComponentProps<typeof KSlider.Root> & {
        label?: string;
        showValue?: boolean;
        trackClass?: string;
        fillClass?: string;
        thumbClass?: string;
    },
) {
    const [local, rest] = splitProps(props, [
        "class",
        "label",
        "showValue",
        "trackClass",
        "fillClass",
        "thumbClass",
    ]);
    const thumbCount = () => {
        const value = rest.value ?? rest.defaultValue;
        return Array.isArray(value) ? Math.max(1, value.length) : 1;
    };
    return (
        <KSlider.Root
            {...rest}
            class={cx(
                "relative flex w-full touch-none flex-col gap-2 select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:w-auto",
                local.class,
            )}
            data-slot="slider"
        >
            {(local.label || local.showValue) && (
                <div class="flex items-center justify-between gap-2">
                    {local.label ? <Label>{local.label}</Label> : <span />}
                    {local.showValue && <ValueLabel />}
                </div>
            )}
            <div class="flex items-center data-[orientation=vertical]:h-full">
                <Track class={local.trackClass}>
                    <Fill class={local.fillClass} />
                    <For each={Array.from({ length: thumbCount() })}>
                        {() => <Thumb class={local.thumbClass} />}
                    </For>
                </Track>
            </div>
        </KSlider.Root>
    );
}
