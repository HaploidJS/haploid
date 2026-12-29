import { createInterruptedError } from './AppError';
import type { AppDirective } from './AppDirective';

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
