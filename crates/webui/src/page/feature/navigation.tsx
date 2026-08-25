import { A } from "@solidjs/router";
import Box from "lucide-solid/icons/box";
import FileText from "lucide-solid/icons/file-text";
import KeyRound from "lucide-solid/icons/key-round";
import LayoutDashboard from "lucide-solid/icons/layout-dashboard";
import PanelLeftClose from "lucide-solid/icons/panel-left-close";
import PanelLeftOpen from "lucide-solid/icons/panel-left-open";
import Radio from "lucide-solid/icons/radio";
import UsersRound from "lucide-solid/icons/users-round";
import Waypoints from "lucide-solid/icons/waypoints";
import { For, type JSX, Show } from "solid-js";
import { Button } from "@/components/button";
import * as Sheet from "@/components/sheet";
import type { Role } from "@/lib/api/session";
import { cx } from "@/lib/cx";
import { useI18n } from "@/lib/i18n";
import { type NavigationItem, navigationForRole } from "@/lib/router";
import { AccountMenu } from "./account-menu";

const icons: Record<
    NavigationItem["path"],
    (props: { class?: string }) => JSX.Element
> = {
    "/overview": LayoutDashboard,
    "/access-keys": KeyRound,
    "/requests": FileText,
    "/channels": Radio,
    "/models": Box,
    "/proxies": Waypoints,
    "/users-groups": UsersRound,
};

function NavigationLinks(props: { role: Role; onNavigate?: () => void }) {
    const i18n = useI18n();
    const sections: NavigationItem["section"][] = ["general", "management"];

    return (
        <nav
            class="flex flex-1 flex-col overflow-y-auto px-3 py-4"
            aria-label={i18n.t("nav.primary")}
        >
            <For each={sections}>
                {(section) => {
                    const items = () =>
                        navigationForRole(props.role).filter(
                            (item) => item.section === section,
                        );

                    return (
                        <Show when={items().length > 0}>
                            <div class="mb-4 flex flex-col gap-1 last:mb-0">
                                <p class="mb-1 flex h-8 items-center px-3 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
                                    {i18n.t(`nav.${section}`) ===
                                    `nav.${section}`
                                        ? section
                                        : i18n.t(`nav.${section}`)}
                                </p>
                                <For each={items()}>
                                    {(item) => {
                                        const Icon = icons[item.path];
                                        return (
                                            <A
                                                href={item.path}
                                                end
                                                activeClass="bg-sidebar-accent text-sidebar-accent-foreground"
                                                class="group flex h-8 items-center gap-3 rounded-md px-3 text-left text-sm text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                                                onClick={props.onNavigate}
                                            >
                                                <Icon
                                                    class="size-4 shrink-0"
                                                    aria-hidden="true"
                                                />
                                                <span>
                                                    {i18n.t(item.labelKey)}
                                                </span>
                                            </A>
                                        );
                                    }}
                                </For>
                            </div>
                        </Show>
                    );
                }}
            </For>
        </nav>
    );
}

export function DesktopNavigation(props: { role: Role; collapsed: boolean }) {
    return (
        <aside
            class="app-sidebar-slot hidden shrink-0 overflow-hidden bg-transparent text-foreground md:flex"
            data-collapsed={props.collapsed || undefined}
            data-slot="desktop-sidebar"
        >
            <div class="app-sidebar flex min-h-0 min-w-56 flex-col">
                <NavigationLinks role={props.role} />
                <div class="shrink-0 px-2 pb-3">
                    <AccountMenu />
                </div>
            </div>
        </aside>
    );
}

export function MobileNavigation(props: {
    role: Role;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const i18n = useI18n();

    return (
        <Sheet.Root open={props.open} onOpenChange={props.onOpenChange}>
            <Sheet.Content
                side="left"
                size="navigation"
                class="p-0"
                closeLabel={i18n.t("common.close")}
                showCloseButton={false}
                aria-label={i18n.t("nav.primary")}
            >
                <Sheet.Title class="sr-only">
                    {i18n.t("nav.primary")}
                </Sheet.Title>
                <NavigationLinks
                    role={props.role}
                    onNavigate={() => props.onOpenChange(false)}
                />
                <div class="shrink-0 p-3">
                    <AccountMenu />
                </div>
            </Sheet.Content>
        </Sheet.Root>
    );
}

export function SidebarToggleButton(props: {
    mobile?: boolean;
    open: boolean;
    label: string;
    onClick: () => void;
}) {
    return (
        <Button
            variant="ghost"
            size="icon"
            class={cx(
                "size-7",
                props.mobile ? "md:hidden" : "hidden md:inline-flex",
            )}
            aria-label={props.label}
            onClick={props.onClick}
        >
            {props.open ? (
                <PanelLeftOpen aria-hidden="true" />
            ) : (
                <PanelLeftClose aria-hidden="true" />
            )}
        </Button>
    );
}
