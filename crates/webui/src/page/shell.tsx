import { A, useLocation } from "@solidjs/router";
import { createEffect, createSignal, type JSX, Show } from "solid-js";
import { Button } from "@/components/button";
import { useI18n } from "@/lib/i18n";
import { navigationForRole } from "@/lib/router";
import { useSession } from "@/lib/session/controller";
import { AppearanceMenu } from "./feature/appearance-menu";
import { LanguageMenu } from "./feature/language-menu";
import {
    DesktopNavigation,
    MobileNavigation,
    SidebarToggleButton,
} from "./feature/navigation";

const SIDEBAR_STORAGE_KEY = "kuroko.sidebar.collapsed";

function readSidebarCollapsed(): boolean {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
}

export function Shell(props: { children?: JSX.Element }) {
    const session = useSession();
    const i18n = useI18n();
    const [mobileOpen, setMobileOpen] = createSignal(false);
    const [sidebarCollapsed, setSidebarCollapsed] = createSignal(
        readSidebarCollapsed(),
    );
    const location = useLocation();
    const role = () => session.session()?.user.role ?? "user";
    const showNavigation = () =>
        session.status() === "authenticated" &&
        navigationForRole(role()).some(
            (item) => item.path === location.pathname,
        );

    createEffect(() => {
        window.localStorage.setItem(
            SIDEBAR_STORAGE_KEY,
            String(sidebarCollapsed()),
        );
    });

    return (
        <div
            class="flex min-h-screen min-w-0 flex-col bg-background"
            data-slot="app-shell"
        >
            <Show when={showNavigation()}>
                <MobileNavigation
                    role={role()}
                    open={mobileOpen()}
                    onOpenChange={setMobileOpen}
                />
            </Show>
            <header
                class="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 bg-background/95 px-4 backdrop-blur md:px-6"
                data-slot="topbar"
            >
                <div class="flex min-w-0 items-center gap-2">
                    <Show when={showNavigation()}>
                        <SidebarToggleButton
                            mobile
                            open={sidebarCollapsed()}
                            label={i18n.t("common.openNavigation")}
                            onClick={() => setMobileOpen(true)}
                        />
                        <SidebarToggleButton
                            open={sidebarCollapsed()}
                            label={i18n.t("common.toggleNavigation")}
                            onClick={() =>
                                setSidebarCollapsed((value) => !value)
                            }
                        />
                    </Show>
                    <A
                        href="/overview"
                        class="flex min-w-0 items-center gap-2 rounded-md text-sm font-semibold text-foreground"
                    >
                        <img
                            src="/kuroko.webp"
                            alt=""
                            class="size-7 rounded-md"
                        />
                        <span class="truncate">{i18n.t("common.appName")}</span>
                    </A>
                </div>
                <div class="flex items-center gap-1">
                    <LanguageMenu />
                    <AppearanceMenu />
                </div>
            </header>
            <Show
                when={showNavigation()}
                fallback={
                    <div class="min-h-[calc(100dvh-3.5rem)] min-w-0 flex-1">
                        {props.children}
                    </div>
                }
            >
                <div class="flex min-h-0 min-w-0 flex-1">
                    <DesktopNavigation
                        role={role()}
                        collapsed={sidebarCollapsed()}
                    />
                    <main class="min-w-0 flex-1 overflow-x-hidden">
                        <div class="mx-auto min-w-0 w-full max-w-[1440px] px-4 py-6 md:px-8 md:py-8">
                            {props.children}
                        </div>
                    </main>
                </div>
            </Show>
        </div>
    );
}

export function StartupError(props: { onRetry: () => void; message?: string }) {
    const i18n = useI18n();

    return (
        <main class="flex min-h-[calc(100dvh-3.5rem)] items-center justify-center px-4 py-10">
            <section class="w-full max-w-sm">
                <div class="mb-8 flex flex-col items-center text-center">
                    <img
                        src="/kuroko.webp"
                        alt=""
                        width="256"
                        height="256"
                        class="mb-2 size-40 object-contain"
                        decoding="async"
                    />
                    <h1 class="text-2xl font-semibold tracking-tight text-foreground">
                        {i18n.t("errors.startupTitle")}
                    </h1>
                    <p class="mt-2 text-sm leading-6 text-muted-foreground">
                        {i18n.t("errors.startupDescription")}
                    </p>
                    {props.message && (
                        <p class="mt-3 max-w-sm break-words text-xs leading-5 text-destructive">
                            {props.message}
                        </p>
                    )}
                </div>
                <div class="flex justify-center">
                    <Button variant="outline" onClick={props.onRetry}>
                        {i18n.t("common.retry")}
                    </Button>
                </div>
            </section>
        </main>
    );
}
