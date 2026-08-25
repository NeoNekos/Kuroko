import type { Group } from "@/lib/api/groups";
import type { User } from "@/lib/api/users";

export type UserDraft = {
    username: string;
    password: string;
    role: User["role"];
    enabled: boolean;
    group_ids: number[];
    cost_limit_units: number | null;
};

export type GroupDraft = {
    name: string;
    description: string;
    enabled: boolean;
    multiplier: number;
};

export function filterUsers(users: User[], query: string): User[] {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return users;
    return users.filter(
        (user) =>
            user.username.toLocaleLowerCase().includes(normalized) ||
            user.role.includes(normalized),
    );
}

export function filterGroups(groups: Group[], query: string): Group[] {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return groups;
    return groups.filter(
        (group) =>
            group.name.toLocaleLowerCase().includes(normalized) ||
            group.description.toLocaleLowerCase().includes(normalized),
    );
}

export function groupName(groups: Group[], id: number): string {
    return groups.find((group) => group.id === id)?.name ?? `#${id}`;
}
