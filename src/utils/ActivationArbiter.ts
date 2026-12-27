/**
 * Decides whether an activation attempt is still the newest one.
 *
 * Both Container and RouterContainer need the same guarantee: after awaiting
 * something, a stale attempt must yield to a newer one. A monotonic token is
 * used instead of comparing app names so that two consecutive activations of
 * the *same* app also expire correctly.
 *
 * Two claim styles share one arbiter:
 * - `claim()` reserves and occupies a generation immediately (Container:
 *   entering an activation makes it the newest right away).
 * - `reserve()` + `confirm()` let the caller finish its own checks first and
 *   only then occupy the generation (RouterContainer: a navigation that ends
 *   up vetoed must not invalidate the previous one). Every call gets a unique
 *   token, so concurrent reservations never alias each other.
 */
export function createActivationArbiter<TLabel = string>(): {
    /**
     * Reserve the next generation immediately, optionally tagging it with a
     * label used in logs.
     */
    claim: (label?: TLabel) => number;
    /**
     * Reserve a unique generation without occupying it; call `confirm` once the
     * attempt is allowed to proceed.
     */
    reserve: () => number;
    /**
     * Occupy a previously reserved generation.
     */
    confirm: (token: number) => void;
    /**
     * Whether the given token is still the newest occupied generation.
     */
    isLatest: (token: number) => boolean;
    /**
     * Label of the newest claim, if any.
     */
    readonly latestLabel: TLabel | undefined;
} {
    let nextToken = 0;
    let latestToken = 0;
    let latestLabel: TLabel | undefined = undefined;

    const reserve = (): number => {
        nextToken += 1;
        return nextToken;
    };

    const confirm = (token: number): void => {
        if (token > latestToken) {
            latestToken = token;
        }
    };

    return {
        claim(label?: TLabel): number {
            const token = reserve();
            latestToken = token;
            latestLabel = label;
            return token;
        },
        reserve,
        confirm,
        isLatest(token: number): boolean {
            return token >= latestToken;
        },
        get latestLabel(): TLabel | undefined {
            return latestLabel;
        },
    };
}
