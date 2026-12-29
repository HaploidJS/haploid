import { createInterruptedError } from './AppError';
import { AppDirective } from './AppDirective';
import { AppState } from './AppState';

/**
 * What the caller should do after an in-flight promise has settled.
 * - `reenter`: the latest directive still allows this operation; walk the
 *   entry point again because the previously observed state may be stale.
 * - `cancel`: a stronger directive took over; the caller must reject.
 */
export type WaitDecision = 'reenter' | 'cancel';

interface DecisionParams {
    latestDirective: AppDirective;
    /**
     * Directives that still permit this operation to continue.
     */
    continueWith: readonly AppDirective[];
    /**
     * Human-readable operation label, e.g. `"app starting"`.
     */
    subject: string;
    debug: (message: string) => void;
}

interface InterruptionParams {
    latestDirective: AppDirective;
    /**
     * Directives that interrupt this stage.
     */
    interrupts: readonly AppDirective[];
    /**
     * Stage label used in the error message, e.g. `"mounting"`.
     */
    stage: string;
    subject: string;
}

/**
 * Decide whether to re-enter the current operation or cancel it once an
 * in-flight promise has finished.
 */
export function decideAfterWait({ latestDirective, continueWith, subject, debug }: DecisionParams): WaitDecision {
    if (continueWith.includes(latestDirective)) {
        return 'reenter';
    }

    debug(`${subject} cancelled by ${latestDirective}.`);

    return 'cancel';
}

/**
 * Throw an interrupted error when a stronger directive took over at a stage
 * boundary.
 */
export function assertNotInterrupted({ latestDirective, interrupts, stage, subject }: InterruptionParams): void {
    if (interrupts.includes(latestDirective)) {
        throw createInterruptedError(`${subject} interrupted by ${latestDirective}() before ${stage}.`);
    }
}

export type Admission =
    /**
     * The state forbids the directive.
     */
    | { readonly kind: 'reject'; readonly reason: string }
    /**
     * The state already satisfies the directive.
     */
    | { readonly kind: 'resolve' }
    /**
     * The directive may create its promise.
     */
    | { readonly kind: 'proceed' };

export type AdmissionOptions = {
    directive: AppDirective.START | AppDirective.STOP | AppDirective.UPDATE;
    state: AppState;
    /**
     * Only stopping consults it: a starting app can be stopped without
     * waiting, but not from every state.
     */
    startingInFlight: boolean;
    /**
     * Only stopping consults it: the app may ask to wait for loading or
     * bootstrapping before it stops.
     */
    waitWhenStop: boolean;
    /**
     * For the error messages, e.g. "app(foo)".
     */
    subject: string;
};

/**
 * What a directive does when it has nothing to wait for.
 *
 * The table replaces the three `switch (this.state)` blocks that declared
 * the impossible transitions inline (and excluded them from coverage): here
 * every branch is reachable and therefore testable.
 */
export function admit(options: AdmissionOptions): Admission {
    const { directive, state, startingInFlight, waitWhenStop, subject } = options;

    if (AppDirective.START === directive) {
        switch (state) {
            case AppState.MOUNTING:
            case AppState.LOADING_SOURCE_CODE:
            case AppState.BOOTSTRAPPING:
            case AppState.UNMOUNTING:
            case AppState.UNLOADING:
            case AppState.UPDATING:
                return { kind: 'reject', reason: `${subject} never hits ${state} in starting.` };
            case AppState.MOUNTED:
                return { kind: 'resolve' };
            case AppState.SKIP_BECAUSE_BROKEN:
                return { kind: 'reject', reason: `${subject} cannot start when broken.` };
            default:
                return { kind: 'proceed' };
        }
    }

    if (AppDirective.STOP === directive) {
        switch (state) {
            case AppState.UNLOADING:
            case AppState.UNMOUNTING:
            case AppState.UPDATING:
                return { kind: 'reject', reason: `${subject} never hits ${state} in stopping.` };
            case AppState.LOAD_ERROR:
            case AppState.SKIP_BECAUSE_BROKEN:
            case AppState.NOT_LOADED:
            case AppState.NOT_BOOTSTRAPPED:
            case AppState.NOT_MOUNTED:
                // Nothing to stop, unless a starting is still running.
                return startingInFlight ? { kind: 'proceed' } : { kind: 'resolve' };
            case AppState.LOADING_SOURCE_CODE:
            case AppState.BOOTSTRAPPING:
                // The app may ask to wait for the stage it is in.
                return waitWhenStop ? { kind: 'proceed' } : { kind: 'resolve' };
            default:
                return { kind: 'proceed' };
        }
    }

    // UPDATE
    switch (state) {
        case AppState.NOT_LOADED:
        case AppState.NOT_BOOTSTRAPPED:
        case AppState.NOT_MOUNTED:
        case AppState.LOAD_ERROR:
        case AppState.SKIP_BECAUSE_BROKEN:
            return { kind: 'reject', reason: `${subject} cannot update in ${state}.` };
        case AppState.BOOTSTRAPPING:
        case AppState.LOADING_SOURCE_CODE:
        case AppState.MOUNTING:
        case AppState.UNMOUNTING:
        case AppState.UNLOADING:
        case AppState.UPDATING:
            return { kind: 'reject', reason: `${subject} never hits ${state} in updating.` };
        default:
            return { kind: 'proceed' };
    }
}

export type FailurePlan =
    /**
     * The directive is interrupted: leave the state as it is.
     */
    | { readonly kind: 'keep' }
    /**
     * Unmount, then land in `state`.
     */
    | { readonly kind: 'unmount'; readonly state: AppState }
    /**
     * Land in `state`.
     */
    | { readonly kind: 'state'; readonly state: AppState }
    /**
     * A loading failure: the retry hook decides between LOAD_ERROR and
     * SKIP_BECAUSE_BROKEN.
     */
    | { readonly kind: 'load-failure' };

/**
 * Where a failed directive leaves the app (ADR-0010).
 *
 * The plan is the decision; applying it (unmount, set the state, fire the
 * error hook) stays with the app. `SKIP_BECAUSE_BROKEN` is terminal, and the
 * only way out is unload and register again.
 */
export function planFailure(options: {
    directive: AppDirective.START | AppDirective.STOP | AppDirective.UPDATE;
    state: AppState;
    interrupted: boolean;
}): FailurePlan {
    const { directive, state, interrupted } = options;

    if (AppDirective.START === directive) {
        if (interrupted) {
            // An interrupted mounting is followed by a stop or an unload.
            return state === AppState.MOUNTING ? { kind: 'unmount', state: AppState.NOT_MOUNTED } : { kind: 'keep' };
        }

        if (state === AppState.MOUNTING) {
            return { kind: 'unmount', state: AppState.SKIP_BECAUSE_BROKEN };
        }

        if (state === AppState.LOADING_SOURCE_CODE) {
            return { kind: 'load-failure' };
        }

        return { kind: 'state', state: AppState.SKIP_BECAUSE_BROKEN };
    }

    if (AppDirective.STOP === directive) {
        return interrupted ? { kind: 'keep' } : { kind: 'state', state: AppState.SKIP_BECAUSE_BROKEN };
    }

    // UPDATE: an interrupted update still leaves a mounted app behind.
    return { kind: 'state', state: interrupted ? AppState.MOUNTED : AppState.SKIP_BECAUSE_BROKEN };
}
