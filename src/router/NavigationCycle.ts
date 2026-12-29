import { Debugger } from '../utils/Debugger';
import { DelayedEventDispatcher } from './DelayedEventDispatcher';
import type { RerouteConsumer, RerouteContext, RerouteDecision } from './RerouteConsumer';
import type { NavigationOutcome } from './RerouteConsumer';
import type { RouterNavigation } from './types';

export type { NavigationOutcome } from './RerouteConsumer';

export type NavigationCycleOptions = {
    /**
     * The navigation this cycle is about.
     */
    navigation: RouterNavigation;
    /**
     * The consumers that are asked about the navigation.
     */
    consumers: RerouteConsumer[];
    /**
     * The queue of the delayed events.
     */
    events: DelayedEventDispatcher;
    /**
     * Called when the consumers have decided about the navigation.
     */
    onDecided: (outcome: NavigationOutcome) => void;
};

/**
 * Waits for one report per consumer.
 *
 * A report is idempotent - the first one for a consumer counts - so a
 * consumer and the cycle itself may both report for it. That is what makes
 * the guarantee hold: an approved navigation is flushed once every consumer
 * has either acted or made it clear that it will not.
 */
class Readiness {
    readonly #reported: boolean[];
    readonly #promise: Promise<void>;

    #count = 0;
    #resolve: (() => void) | null = null;

    constructor(expected: number) {
        this.#reported = new Array<boolean>(expected).fill(false);
        this.#promise = new Promise<void>(resolve => {
            this.#resolve = resolve;
        });

        if (expected <= 0) {
            // Nobody has to report: the navigation is ready right away.
            this.#resolve?.();
            this.#resolve = null;
        }
    }

    public report(index: number): void {
        if (this.#reported[index]) {
            return;
        }

        this.#reported[index] = true;
        this.#count += 1;

        if (this.#count >= this.#reported.length) {
            this.#resolve?.();
            this.#resolve = null;
        }
    }

    public get allReported(): Promise<void> {
        return this.#promise;
    }
}

/**
 * One navigation, from the moment it is proposed to the moment its events
 * are fired.
 *
 * The cycle owns the protocol: the consumers are asked, their decisions are
 * collected, and the delayed events of the navigation are fired once the
 * DOM is ready. The consumers only see a navigation and a context to talk
 * to the router with - they never touch the veto bookkeeping, nor the event
 * queue.
 */
export class NavigationCycle extends Debugger {
    readonly #navigation: RouterNavigation;
    readonly #consumers: RerouteConsumer[];
    readonly #events: DelayedEventDispatcher;
    readonly #readiness: Readiness;
    readonly #onDecided: (outcome: NavigationOutcome) => void;

    readonly #outcome: Promise<NavigationOutcome>;
    #resolveOutcome: ((outcome: NavigationOutcome) => void) | null = null;
    #votes: RerouteDecision[] = [];

    constructor(options: NavigationCycleOptions) {
        super();

        this.#navigation = options.navigation;
        this.#consumers = options.consumers;
        this.#events = options.events;
        this.#readiness = new Readiness(options.consumers.length);
        this.#onDecided = options.onDecided;

        this.#outcome = new Promise<NavigationOutcome>(resolve => {
            this.#resolveOutcome = resolve;
        });

        if (options.consumers.length === 0) {
            this.#resolveOutcome?.(this.#computeOutcome());
            this.#resolveOutcome = null;
        }
    }

    protected override get debugName(): string {
        return 'router:navigation-cycle';
    }

    /**
     * Run the cycle: ask the consumers, let the navigation go on (or not),
     * and fire the delayed events once the DOM is ready.
     */
    public async run(): Promise<void> {
        // The consumers are asked concurrently. They vote, and the ones that
        // care wait for the outcome before they act.
        this.#consumers.forEach((consumer, index) => {
            this.#askConsumer(consumer, index);
        });

        const outcome = await this.#outcome;

        if (this.#navigation.event) {
            if (outcome.vetoed) {
                this.#events.discard(this.#navigation.event);
            } else {
                this.#events.approve(this.#navigation.event);
            }
        }

        this.#onDecided(outcome);

        if (outcome.vetoed) {
            // The event was discarded: there is nothing to fire.
            return;
        }

        // The delayed events wait for the DOM to be ready.
        await this.#readiness.allReported;

        if (this.#navigation.event) {
            this.#events.flushUntil(this.#navigation.event);
        }
    }

    async #askConsumer(consumer: RerouteConsumer, index: number): Promise<void> {
        let voted = false;

        const context: RerouteContext = {
            vote: (decision: RerouteDecision): void => {
                if (voted) {
                    // The first decision of a consumer is the one that counts.
                    return;
                }

                voted = true;
                this.#vote(decision, index);
            },
            outcome: this.#outcome,
            domReady: (): void => {
                this.#readiness.report(index);
            },
        };

        try {
            await consumer.accept(this.#navigation, context);
        } catch (err) {
            this.debug('Encounter consumer error %O.', err);

            // A broken consumer neither vetoes the navigation nor holds its
            // events back.
            this.#readiness.report(index);
        }

        if (!voted) {
            // A consumer that says nothing lets the navigation go on.
            this.#vote({}, index);
        }
    }

    #vote(decision: RerouteDecision, index: number): void {
        this.#votes.push(decision);

        if (decision.redirectUrl) {
            // A consumer that asks for a redirect does not act on the
            // navigation, so there is nothing to wait for from it.
            this.#readiness.report(index);
        }

        if (this.#votes.length >= this.#consumers.length) {
            this.#resolveOutcome?.(this.#computeOutcome());
            this.#resolveOutcome = null;
        }
    }

    #computeOutcome(): NavigationOutcome {
        const vetoed = this.#votes.some(vote => vote.veto);

        const redirectUrls = Array.from(
            new Set(this.#votes.map(vote => vote.redirectUrl).filter((url): url is string => !!url))
        );

        return { vetoed, redirectUrls };
    }
}
