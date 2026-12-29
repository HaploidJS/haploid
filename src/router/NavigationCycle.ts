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
 * Waits for a number of reports.
 *
 * The navigation is ready when every consumer has reported that the DOM is
 * ready for the new app.
 */
class Readiness {
    readonly #expected: number;
    readonly #promise: Promise<void>;

    #reported = 0;
    #resolve: (() => void) | null = null;

    constructor(expected: number) {
        this.#expected = expected;
        this.#promise = new Promise<void>(resolve => {
            this.#resolve = resolve;
        });

        if (expected <= 0) {
            // Nobody has to report: the navigation is ready right away.
            this.#resolve?.();
            this.#resolve = null;
        }
    }

    public report(): void {
        this.#reported += 1;

        if (this.#reported >= this.#expected) {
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
        for (const consumer of this.#consumers) {
            this.#askConsumer(consumer);
        }

        const outcome = await this.#outcome;

        if (this.#navigation.event) {
            if (outcome.vetoed) {
                this.#events.discard(this.#navigation.event);
            } else {
                this.#events.approve(this.#navigation.event);
            }
        }

        this.#onDecided(outcome);

        // The delayed events wait for the DOM to be ready.
        await this.#readiness.allReported;

        if (this.#navigation.event) {
            this.#events.flushUntil(this.#navigation.event);
        }
    }

    async #askConsumer(consumer: RerouteConsumer): Promise<void> {
        let voted = false;

        const context: RerouteContext = {
            vote: (decision: RerouteDecision): void => {
                if (voted) {
                    // The first decision of a consumer is the one that counts.
                    return;
                }

                voted = true;
                this.#vote(decision);
            },
            outcome: this.#outcome,
            domReady: (): void => {
                this.#readiness.report();
            },
        };

        try {
            await consumer.accept(this.#navigation, context);
        } catch (err) {
            this.debug('Encounter consumer error %O.', err);

            // A broken consumer neither vetoes the navigation nor holds its
            // events back.
            this.#readiness.report();
        }

        if (!voted) {
            // A consumer that says nothing lets the navigation go on.
            this.#vote({});
        }
    }

    #vote(decision: RerouteDecision): void {
        this.#votes.push(decision);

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
