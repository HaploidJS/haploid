import { AppDirective } from './AppDirective';

/**
 * The in-flight work of an app: one promise per directive.
 */
export type InFlightWork = {
    starting: Promise<void> | null;
    stopping: Promise<void> | null;
    updating: Promise<void> | null;
    unloading: Promise<void> | null;
};

/**
 * The order in which the in-flight work is waited for.
 *
 * The order is a table, not a coincidence: it is the only place that knows
 * which promise wins when several are in flight.
 *
 * `secondary` is waited for after the directive has looked at the state of
 * the app: stopping waits for starting only when the state says it must.
 */
const WAIT_ORDER: Record<AppDirective, { primary: Array<keyof InFlightWork>; secondary: Array<keyof InFlightWork> }> = {
    [AppDirective.IDLE]: { primary: [], secondary: [] },
    [AppDirective.START]: { primary: ['updating', 'starting', 'stopping'], secondary: [] },
    [AppDirective.STOP]: { primary: ['stopping', 'updating'], secondary: ['starting'] },
    [AppDirective.UPDATE]: { primary: ['updating', 'starting', 'stopping'], secondary: [] },
    [AppDirective.UNLOAD]: { primary: ['unloading', 'updating', 'starting', 'stopping'], secondary: [] },
};

function firstOf(slots: ReadonlyArray<keyof InFlightWork>, work: InFlightWork): Promise<void> | null {
    for (const slot of slots) {
        const promise = work[slot];

        if (promise) {
            return promise;
        }
    }

    return null;
}

/**
 * The in-flight work that the directive has to wait for before it looks at
 * the state of the app.
 *
 * Returns null when there is nothing to wait for, so the caller may go on
 * synchronously.
 */
export function firstInFlight(directive: AppDirective, work: InFlightWork): Promise<void> | null {
    return firstOf(WAIT_ORDER[directive].primary, work);
}

/**
 * The in-flight work that the directive has to wait for after it looked at
 * the state of the app.
 */
export function secondInFlight(directive: AppDirective, work: InFlightWork): Promise<void> | null {
    return firstOf(WAIT_ORDER[directive].secondary, work);
}

/**
 * The order in which the in-flight work of a directive is waited for.
 *
 * Exposed so that the order can be asserted in tests and read in one place.
 */
export function waitOrderFor(directive: AppDirective): { primary: string[]; secondary: string[] } {
    return {
        primary: [...WAIT_ORDER[directive].primary],
        secondary: [...WAIT_ORDER[directive].secondary],
    };
}
