import { onCleanup } from "solid-js";

const DEFAULT_DELAY_MS = 400;
const MOVE_TOLERANCE_PX = 8;

/**
 * Press-and-hold gesture. Moving past a small tolerance cancels it, so a scroll
 * or a drag never counts as a hold. Spread `handlers` onto the element and pair
 * the gesture with a keyboard path, because a hold is not reachable by keyboard.
 *
 * `fired()` stays true until the next press, which lets a click handler on the
 * same element tell a tap apart from the release of a hold.
 */
export function createLongPress(options: {
    onTrigger: () => void;
    delayMs?: number;
}) {
    let timer: number | undefined;
    let origin: { x: number; y: number } | undefined;
    let coarsePointer = false;
    let fired = false;

    const cancel = () => {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
        origin = undefined;
    };

    onCleanup(cancel);

    return {
        fired: () => fired,
        handlers: {
            onPointerDown: (event: PointerEvent) => {
                if (event.pointerType === "mouse" && event.button !== 0) return;
                coarsePointer = event.pointerType !== "mouse";
                fired = false;
                origin = { x: event.clientX, y: event.clientY };
                timer = window.setTimeout(() => {
                    timer = undefined;
                    fired = true;
                    options.onTrigger();
                }, options.delayMs ?? DEFAULT_DELAY_MS);
            },
            onPointerMove: (event: PointerEvent) => {
                if (!origin) return;
                const distance = Math.hypot(
                    event.clientX - origin.x,
                    event.clientY - origin.y,
                );
                if (distance > MOVE_TOLERANCE_PX) cancel();
            },
            onPointerUp: cancel,
            onPointerCancel: cancel,
            onPointerLeave: cancel,
            onContextMenu: (event: MouseEvent) => {
                // Touch and pen raise the selection callout on hold, which
                // would cover whatever the hold just opened. A mouse
                // right-click is left alone.
                if (coarsePointer) event.preventDefault();
            },
        },
    };
}
