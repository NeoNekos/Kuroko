import type { AccessKey } from "@/lib/api/access-keys";
import type { Group } from "@/lib/api/groups";

export function filterAccessKeys(
    keys: AccessKey[],
    query: string,
): AccessKey[] {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return keys;
    return keys.filter(
        (key) =>
            key.name.toLocaleLowerCase().includes(normalized) ||
            key.allowed_models.some((model) =>
                model.toLocaleLowerCase().includes(normalized),
            ),
    );
}

export function groupLabel(groups: Group[], id: number): string {
    return groups.find((group) => group.id === id)?.name ?? `#${id}`;
}

export function isExpired(key: AccessKey, now: number): boolean {
    return key.expires_at_ms !== null && key.expires_at_ms <= now;
}

export function parseModelList(value: string): string[] {
    return value
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
}

const SECRET_PREVIEW_LENGTH = 20;

/**
 * Always cuts at the same offset, so every row shows the same amount and the
 * column width never depends on the value.
 */
export function maskSecret(secret: string): string {
    return secret.length <= SECRET_PREVIEW_LENGTH
        ? secret
        : `${secret.slice(0, SECRET_PREVIEW_LENGTH)}…`;
}
