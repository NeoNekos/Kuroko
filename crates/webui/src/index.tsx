import "@/style/index.css";
import {
    Navigate,
    Route,
    Router,
    type RouteSectionProps,
} from "@solidjs/router";
import { Match, Switch } from "solid-js";
import { render } from "solid-js/web";
import { Spinner } from "@/components/spinner";
import * as Toast from "@/components/toast";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { RoleGuard } from "@/lib/router";
import { SessionProvider, useSession } from "@/lib/session/controller";
import { ThemeProvider } from "@/lib/theme/controller";
import { AccessKeysPage } from "@/page/access-keys";
import { AuthPage } from "@/page/auth";
import { ChannelsPage } from "@/page/channels";
import { ModelsPage } from "@/page/models";
import { NotFoundPage } from "@/page/notfound";
import { OverviewPage } from "@/page/overview";
import { RequestsPage } from "@/page/requests";
import { Shell, StartupError } from "@/page/shell";
import { UsersGroupsPage } from "@/page/users-groups";
import { ProxiesPage } from "./page/proxies";

function AppRoot(props: RouteSectionProps) {
    const session = useSession();
    const i18n = useI18n();

    return (
        <Shell>
            <Switch>
                <Match when={session.status() === "loading"}>
                    <div class="flex min-h-[calc(100dvh-3.5rem)] items-center justify-center text-sm text-muted-foreground">
                        <Spinner
                            class="size-5 text-primary"
                            aria-label={i18n.t("common.loading")}
                        />
                    </div>
                </Match>

                <Match when={session.status() === "setup-required"}>
                    <AuthPage setupRequired />
                </Match>

                <Match when={session.status() === "anonymous"}>
                    <AuthPage setupRequired={false} />
                </Match>

                <Match when={session.status() === "error"}>
                    <StartupError
                        message={session.error()?.message}
                        onRetry={() => void session.startup()}
                    />
                </Match>

                <Match when={session.status() === "authenticated"}>
                    {props.children}
                </Match>
            </Switch>
        </Shell>
    );
}

function Guarded(
    props: RouteSectionProps & {
        roles: ("root" | "admin" | "user")[];
        children: unknown;
    },
) {
    return (
        <RoleGuard {...props} roles={props.roles}>
            {props.children}
        </RoleGuard>
    );
}

/* ￣へ￣ */
/* DO NOT REMOVE */
console.debug(
    `
く__,.ヘヽ.        /  ,ー､ 〉
         ＼ ', !-─‐-i  /  /´
         ／｀ｰ'       L/／｀ヽ､
       /   ／,   /|   ,   ,       ',
     ｲ   / /-‐/  ｉ  L_ ﾊ ヽ!   i
      ﾚ ﾍ 7ｲ｀ﾄ   ﾚ'ｧ-ﾄ､!ハ|   |
        !,/7 '0'     ´0iソ|    |
        |.从"    _     ,,,, / |./    |
        ﾚ'| i＞.､,,__  _,.イ /   .i   |
          ﾚ'| | / k_７_/ﾚ'ヽ,  ﾊ.  |
            | |/i 〈|/   i  ,.ﾍ |  i  |
           .|/ /  ｉ：    ﾍ!    ＼  |
            kヽ>､ﾊ    _,.ﾍ､    /､!
            !'〈//｀Ｔ´', ＼ ｀'7'ｰr'
            ﾚ'ヽL__|___i,___,ンﾚ|ノ
                ﾄ-,/  |___./
                'ｰ'    !_,.:
%cHello from%cKuroko`,
    "padding:2px 6px;border-radius:3px 0 0 3px;color:#fff;background:#FF6699;font-weight: bold;",
    "padding:2px 6px;border-radius:0 3px 3px 0;color:#fff;background:#FF9999;font-weight: bold;",
);

function RenderRoot() {
    return (
        <ThemeProvider>
            <I18nProvider>
                <SessionProvider>
                    <Router root={AppRoot}>
                        <Route
                            path="/"
                            component={() => <Navigate href="/overview" />}
                        />
                        <Route
                            path="/overview"
                            component={() => <OverviewPage />}
                        />
                        <Route
                            path="/access-keys"
                            component={() => <AccessKeysPage />}
                        />
                        <Route
                            path="/requests"
                            component={() => <RequestsPage />}
                        />
                        <Route
                            path="/channels"
                            component={(props: RouteSectionProps) => (
                                <Guarded {...props} roles={["root", "admin"]}>
                                    <ChannelsPage />
                                </Guarded>
                            )}
                        />
                        <Route
                            path="/models"
                            component={(props: RouteSectionProps) => (
                                <Guarded {...props} roles={["root", "admin"]}>
                                    <ModelsPage />
                                </Guarded>
                            )}
                        />
                        <Route
                            path="/proxies"
                            component={(props: RouteSectionProps) => (
                                <Guarded {...props} roles={["root", "admin"]}>
                                    <ProxiesPage />
                                </Guarded>
                            )}
                        />
                        <Route
                            path="/users-groups"
                            component={(props: RouteSectionProps) => (
                                <Guarded {...props} roles={["root"]}>
                                    <UsersGroupsPage />
                                </Guarded>
                            )}
                        />
                        <Route path="*404" component={() => <NotFoundPage />} />
                    </Router>
                    <Toast.Region>
                        <Toast.List />
                    </Toast.Region>
                </SessionProvider>
            </I18nProvider>
        </ThemeProvider>
    );
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root element");

render(() => <RenderRoot />, root);
