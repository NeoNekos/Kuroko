import Palette from "lucide-solid/icons/palette";
import RotateCcw from "lucide-solid/icons/rotate-ccw";
import Type from "lucide-solid/icons/type";
import { createMemo, Show } from "solid-js";
import { Button } from "@/components/button";
import * as Checkbox from "@/components/checkbox";
import * as Dropdown from "@/components/dropdown-menu";
import * as Select from "@/components/select";
import * as Slider from "@/components/slider";
import * as TextField from "@/components/text-field";
import { cx } from "@/lib/cx";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme/controller";
import { hueSpectrum, hueSwatch } from "@/lib/theme/gamut";
import { type Appearance, DEFAULT_THEME } from "@/lib/theme/types";

const FALLBACK_HUE = 250;
const APPEARANCES: Appearance[] = ["system", "light", "dark"];

export function AppearanceMenu() {
    const i18n = useI18n();
    const theme = useTheme();
    const spectrum = hueSpectrum();

    const appearanceOption = (value: Appearance) => ({
        value,
        label: i18n.t(`theme.${value}`),
    });
    const appearanceOptions = createMemo(() =>
        APPEARANCES.map(appearanceOption),
    );

    const hueEnabled = () => theme.preference().hue !== null;
    const hue = () => theme.preference().hue ?? FALLBACK_HUE;
    const isDefault = createMemo(() => {
        const current = theme.preference();
        return (
            current.appearance === DEFAULT_THEME.appearance &&
            current.hue === DEFAULT_THEME.hue &&
            current.radius === DEFAULT_THEME.radius &&
            current.font === DEFAULT_THEME.font
        );
    });

    return (
        <Dropdown.Root>
            <Dropdown.Trigger
                as="button"
                class="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                aria-label={i18n.t("theme.appearance")}
            >
                <Palette class="size-4" aria-hidden="true" />
            </Dropdown.Trigger>
            <Dropdown.Content class="w-80 p-4">
                <div class="flex flex-col gap-4">
                    <div class="flex items-center justify-between gap-2">
                        <span class="relative pl-3 text-sm font-semibold before:absolute before:top-1 before:left-0 before:h-4 before:w-1 before:rounded-full before:bg-primary">
                            {i18n.t("theme.appearance")}
                        </span>
                        <Button
                            variant="ghost"
                            size="sm"
                            class={cx(
                                isDefault() && "pointer-events-none opacity-0",
                            )}
                            aria-hidden={isDefault() ? "true" : undefined}
                            tabIndex={isDefault() ? -1 : undefined}
                            aria-label={i18n.t("theme.reset")}
                            title={i18n.t("theme.reset")}
                            onClick={theme.reset}
                        >
                            <RotateCcw class="size-3.5" aria-hidden="true" />
                            {i18n.t("theme.reset")}
                        </Button>
                    </div>

                    <Select.Root<{ value: Appearance; label: string }>
                        options={appearanceOptions()}
                        optionValue="value"
                        optionTextValue="label"
                        value={appearanceOption(theme.preference().appearance)}
                        onChange={(option) => {
                            if (option) theme.setAppearance(option.value);
                        }}
                        itemComponent={(itemProps) => (
                            <Select.Item item={itemProps.item}>
                                {itemProps.item.rawValue.label}
                            </Select.Item>
                        )}
                    >
                        <Select.Label>
                            {i18n.t("theme.appearance")}
                        </Select.Label>
                        <Select.Trigger
                            aria-label={i18n.t("theme.appearance")}
                            class="h-8"
                        >
                            <Select.Value>
                                {i18n.t(
                                    `theme.${theme.preference().appearance}`,
                                )}
                            </Select.Value>
                        </Select.Trigger>
                        <Select.Content />
                    </Select.Root>

                    <div class="flex flex-col gap-2">
                        <Checkbox.Root
                            checked={hueEnabled()}
                            onChange={(checked) =>
                                theme.setHue(checked ? hue() : null)
                            }
                        >
                            <Checkbox.Control />
                            <Checkbox.Label>
                                {i18n.t("theme.customHue")}
                            </Checkbox.Label>
                        </Checkbox.Root>

                        <Slider.Root
                            value={[hue()]}
                            minValue={0}
                            maxValue={359}
                            step={1}
                            disabled={!hueEnabled()}
                            getValueLabel={(params) => `${params.values[0]}°`}
                            onChange={(values) => theme.setHue(values[0])}
                            class="flex flex-col gap-2 data-[disabled]:opacity-50"
                        >
                            <div class="flex items-center justify-between gap-2">
                                <Slider.Label class="text-xs text-muted-foreground">
                                    {i18n.t("theme.hue")}
                                </Slider.Label>
                                <span class="flex items-center gap-1.5">
                                    <Show
                                        when={hueEnabled()}
                                        fallback={
                                            <span class="text-xs text-muted-foreground">
                                                {i18n.t("theme.neutral")}
                                            </span>
                                        }
                                    >
                                        <span
                                            class="size-3.5 rounded-full border border-border bg-primary"
                                            aria-hidden="true"
                                        />
                                        <Slider.ValueLabel />
                                    </Show>
                                </span>
                            </div>
                            <Slider.Track
                                class="h-6 rounded-md"
                                style={{ "background-image": spectrum }}
                            >
                                <Slider.Thumb
                                    class="size-5 rounded-sm border-2 border-background shadow-md ring-0 hover:ring-2 focus-visible:ring-2"
                                    style={{ background: hueSwatch(hue()) }}
                                />
                            </Slider.Track>
                        </Slider.Root>
                    </div>

                    <Slider.Slider
                        label={i18n.t("theme.radius")}
                        showValue
                        value={[theme.preference().radius]}
                        minValue={0}
                        maxValue={16}
                        step={1}
                        getValueLabel={(params) => `${params.values[0]}px`}
                        onChange={(values) => theme.setRadius(values[0])}
                    />

                    <TextField.Root
                        value={theme.preference().font}
                        onChange={(value) => theme.setFont(value)}
                    >
                        <TextField.Label class="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Type class="size-3.5" aria-hidden="true" />
                            {i18n.t("theme.font")}
                        </TextField.Label>
                        <TextField.Input
                            class="h-8"
                            placeholder={i18n.t("theme.fontPlaceholder")}
                            spellcheck={false}
                            autocomplete="off"
                        />
                        <TextField.Description>
                            {i18n.t("theme.fontDefault")}
                        </TextField.Description>
                    </TextField.Root>
                </div>
            </Dropdown.Content>
        </Dropdown.Root>
    );
}
