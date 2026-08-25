/**
 * Byte length under UTF-8, matching how the server measures string limits.
 * `String.length` counts UTF-16 code units, so it disagrees with the server
 * for any non-ASCII input.
 */
export function byteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}
