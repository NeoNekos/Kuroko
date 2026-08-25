import { type Accessor, createMemo } from "solid-js";

/**
 * Retains the last defined value so modal content still has data to render
 * while Kobalte plays its exit animation after the source becomes undefined.
 */
export function createSticky<T>(
    source: Accessor<T | undefined>,
): Accessor<T | undefined> {
    return createMemo<T | undefined>((previous) => {
        const value = source();
        return value === undefined ? previous : value;
    });
}
