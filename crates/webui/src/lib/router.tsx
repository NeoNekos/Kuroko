import type { RouteSectionProps } from "@solidjs/router";
import { type JSX, Show } from "solid-js";
import { NotFoundPage } from "@/page/notfound";
import type { Role } from "./api/session";
import { useSession } from "./session/controller";

export type AppRole = Role;

export interface NavigationItem {
    path: string;
    labelKey: string;
    roles: AppRole[];
    section: "general" | "management";
}

export const NAVIGATION: NavigationItem[] = [
    {
        path: "/overview",
        labelKey: "nav.overview",
        roles: ["root", "admin", "user"],
        section: "general",
    },
    {
        path: "/access-keys",
        labelKey: "nav.accessKeys",
        roles: ["root", "admin", "user"],
        section: "general",
    },
    {
        path: "/requests",
        labelKey: "nav.requests",
        roles: ["root", "admin", "user"],
        section: "general",
    },
    {
        path: "/channels",
        labelKey: "nav.channels",
        roles: ["root", "admin"],
        section: "management",
    },
    {
        path: "/models",
        labelKey: "nav.models",
        roles: ["root", "admin"],
        section: "management",
    },
    {
        path: "/proxies",
        labelKey: "nav.proxies",
        roles: ["root", "admin"],
        section: "management",
    },
    {
        path: "/users-groups",
        labelKey: "nav.usersGroups",
        roles: ["root"],
        section: "management",
    },
];

export function roleCanAccess(
    role: Role | undefined,
    allowed: readonly Role[],
): boolean {
    return role !== undefined && allowed.includes(role);
}

export function navigationForRole(role: Role | undefined): NavigationItem[] {
    return NAVIGATION.filter((item) => roleCanAccess(role, item.roles));
}

export interface GuardProps extends RouteSectionProps {
    roles: readonly Role[];
    children?: JSX.Element;
}

export function RoleGuard(props: GuardProps) {
    const session = useSession();
    const role = () => session.session()?.user.role;
    return (
        <Show
            when={roleCanAccess(role(), props.roles)}
            fallback={<NotFoundPage />}
        >
            {props.children}
        </Show>
    );
}
