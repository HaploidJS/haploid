/**
 * The generation counter behind the arbiters.
 *
 * A generation is a monotonically increasing token: the newest occupied one
 * wins, and comparing tokens (instead of app names) means that two
 * consecutive attempts at the *same* app also expire correctly.
 */
function createGenerations(): {
    reserve: () => number;
    occupy: (token: number) => void;
    isLatest: (token: number) => boolean;
} {
    let nextToken = 0;
    let latestToken = 0;

    return {
        reserve(): number {
            nextToken += 1;
            return nextToken;
        },
        occupy(token: number): void {
            if (token > latestToken) {
                latestToken = token;
            }
        },
        isLatest(token: number): boolean {
            return token >= latestToken;
        },
    };
}

/**
 * Decides whether an *activation* is still the newest one.
 *
 * Claiming occupies a generation immediately: entering an activation makes
 * it the newest right away.
 */
export function createClaimArbiter<TLabel = string>(): {
    /**
     * Occupy the next generation, optionally tagging it with a label used in
     * logs.
     */
    claim: (label?: TLabel) => number;
    /**
     * Whether the given token is still the newest occupied generation.
     */
    isLatest: (token: number) => boolean;
    /**
     * Label of the newest claim, if any.
     */
    readonly latestLabel: TLabel | undefined;
} {
    const generations = createGenerations();
    let latestLabel: TLabel | undefined = undefined;

    return {
        claim(label?: TLabel): number {
            const token = generations.reserve();
            generations.occupy(token);
            latestLabel = label;
            return token;
        },
        isLatest(token: number): boolean {
            return generations.isLatest(token);
        },
        get latestLabel(): TLabel | undefined {
            return latestLabel;
        },
    };
}

/**
 * Decides whether a *navigation* is still the newest one.
 *
 * A navigation reserves a generation and only occupies it after its own
 * checks, so that a vetoed navigation does not invalidate the previous one.
 */
export function createReserveArbiter(): {
    /**
     * Reserve a unique generation without occupying it; call `confirm` once
     * the attempt is allowed to proceed.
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
} {
    const generations = createGenerations();

    return {
        reserve(): number {
            return generations.reserve();
        },
        confirm(token: number): void {
            generations.occupy(token);
        },
        isLatest(token: number): boolean {
            return generations.isLatest(token);
        },
    };
}
