import Languages from "lucide-solid/icons/languages";
import { Show } from "solid-js";
import * as Dropdown from "@/components/dropdown-menu";
import { useI18n } from "@/lib/i18n";
import type { SupportedLocale } from "@/lib/i18n/format";

export function LanguageMenu() {
    const i18n = useI18n();
    const options: Array<{ value: SupportedLocale; labelKey: string }> = [
        { value: "en-US", labelKey: "theme.languageEnglish" },
        { value: "zh-CN", labelKey: "theme.languageChinese" },
    ];

    return (
        <Dropdown.Root>
            <Dropdown.Trigger
                as="button"
                class="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                aria-label={i18n.t("nav.language")}
                title={i18n.t("nav.language")}
            >
                <Languages class="size-4" aria-hidden="true" />
            </Dropdown.Trigger>
            <Dropdown.Content class="w-40 p-1">
                <Dropdown.Group>
                    <Dropdown.Label>{i18n.t("nav.language")}</Dropdown.Label>
                    {options.map((option) => (
                        <Dropdown.Item
                            onSelect={() => i18n.setPreference(option.value)}
                            class="justify-between"
                        >
                            <span>{i18n.t(option.labelKey)}</span>
                            <Show when={i18n.locale() === option.value}>
                                <span aria-hidden="true">&#10003;</span>
                            </Show>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Group>
            </Dropdown.Content>
        </Dropdown.Root>
    );
}
