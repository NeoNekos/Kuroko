import ChevronsUpDown from "lucide-solid/icons/chevrons-up-down";
import LogOut from "lucide-solid/icons/log-out";
import * as Dropdown from "@/components/dropdown-menu";
import { cx } from "@/lib/cx";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session/controller";

export function AccountMenu(
    props: { collapsed?: boolean; class?: string } = {},
) {
    const i18n = useI18n();
    const session = useSession();
    const user = () => session.session()?.user;

    return (
        <div class="flex w-full items-center gap-1">
            <Dropdown.Root>
                <Dropdown.Trigger
                    as="button"
                    class={cx(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-foreground hover:bg-accent hover:text-accent-foreground",
                        props.collapsed && "justify-center px-1",
                        props.class,
                    )}
                    aria-label={i18n.t("nav.account")}
                >
                    <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                        {user()?.username.slice(0, 1).toUpperCase()}
                    </span>
                    <span
                        class={props.collapsed ? "sr-only" : "min-w-0 flex-1"}
                    >
                        <span class="block truncate text-sm font-medium">
                            {user()?.username}
                        </span>
                        <span class="block truncate text-xs text-muted-foreground">
                            {user()?.role
                                ? i18n.t(`roles.${user()?.role}`)
                                : ""}
                        </span>
                    </span>
                    <ChevronsUpDown
                        class={cx(
                            "size-4 shrink-0 text-muted-foreground",
                            props.collapsed && "sr-only",
                        )}
                        aria-hidden="true"
                    />
                </Dropdown.Trigger>
                <Dropdown.Content class="w-56 p-1">
                    <div class="px-2 py-2">
                        <p class="truncate text-sm font-medium">
                            {user()?.username}
                        </p>
                        <p class="text-xs text-muted-foreground">
                            {user()?.role
                                ? i18n.t(`roles.${user()?.role}`)
                                : ""}
                        </p>
                    </div>
                    <Dropdown.Separator class="my-1 h-px bg-border" />
                    <Dropdown.Item
                        onSelect={() => void session.logout()}
                        class="gap-2 text-destructive"
                    >
                        <LogOut class="size-4" aria-hidden="true" />
                        {i18n.t("nav.logout")}
                    </Dropdown.Item>
                </Dropdown.Content>
            </Dropdown.Root>
        </div>
    );
}
