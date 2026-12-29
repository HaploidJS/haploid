import type { RouterNavigation } from './types';

/**
 * What a consumer decides about a navigation.
 */
export type RerouteDecision = {
    /**
     * The navigation must not go on.
     */
    veto?: boolean;
    /**
     * The navigation must go to this url instead.
     */
    redirectUrl?: string;
};

/**
 * How a navigation ended.
 */
export type NavigationOutcome = {
    /**
     * One of the consumers vetoed the navigation.
     */
    vetoed: boolean;
    /**
     * The urls the consumers want to redirect to. More than one means the
     * consumers disagree.
     */
    redirectUrls: string[];
};

/**
 * What the router tells a consumer while it is asking about a navigation.
 */
export type RerouteContext = {
    /**
     * Say what the consumer decides about the navigation.
     *
     * A consumer that says nothing lets the navigation go on.
     */
    vote(decision: RerouteDecision): void;
    /**
     * The outcome of the navigation, once every consumer has voted.
     *
     * A consumer that waits for it before acting on the navigation makes
     * sure that a vetoed navigation never reaches its side effects.
     */
    readonly outcome: Promise<NavigationOutcome>;
    /**
     * Tell the router that the DOM is ready for the new app.
     *
     * The delayed events of the navigation are fired once every consumer
     * that lets the navigation go on has reported it. A consumer that asks
     * for a redirect is reported for; one that lets the navigation go on
     * and never reports holds its events back.
     */
    domReady(): void;
};

/**
 * A consumer of the router.
 *
 * The consumer is asked about every navigation, decides whether the
 * navigation may go on, and acts on it. It does not have to know how the
 * router collects the decisions, nor how the delayed events are fired.
 */
export type RerouteConsumer = {
    accept(navigation: RouterNavigation, context: RerouteContext): Promise<void>;
};
