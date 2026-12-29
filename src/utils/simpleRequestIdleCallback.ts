export const simpleRequestIdleCallback = window.requestIdleCallback || ricd;
export const simpleCancelIdleCallback = window.cancelIdleCallback || cricd;

function ricd(...args: Parameters<typeof window.requestIdleCallback>): ReturnType<typeof window.requestIdleCallback> {
    return window.setTimeout(
        () =>
            args[0]({
                didTimeout: true,
                timeRemaining: () => 0,
            }),
        args[1]?.timeout
    );
}

/**
 * The fallback cancel.
 *
 * `ricd` hands out a timeout id, so cancelling it is clearing that timeout.
 * It used to call `window.cancelIdleCallback` - the very API that is missing
 * when this fallback is in use.
 */
function cricd(handle: number): void {
    window.clearTimeout(handle);
}
