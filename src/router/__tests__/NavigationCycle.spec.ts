import { NavigationCycle } from '../NavigationCycle';
import { DelayedEventDispatcher } from '../DelayedEventDispatcher';
import type { NavigationOutcome, RerouteConsumer } from '../RerouteConsumer';
import type { RouterNavigation } from '../types';

const baseNavigation: RouterNavigation = {
    newUrl: 'http://localhost/foo',
    newState: null,
    oldUrl: 'http://localhost/',
    oldState: null,
};

function createCycle(
    consumers: RerouteConsumer[],
    events: DelayedEventDispatcher = new DelayedEventDispatcher()
): { cycle: NavigationCycle; outcomes: NavigationOutcome[] } {
    const outcomes: NavigationOutcome[] = [];

    const cycle = new NavigationCycle({
        navigation: baseNavigation,
        consumers,
        events,
        onDecided: (outcome): void => {
            outcomes.push(outcome);
        },
    });

    return { cycle, outcomes };
}

describe('NavigationCycle', () => {
    it('is not vetoed when no consumer says anything', async () => {
        const consumer: RerouteConsumer = {
            async accept(): Promise<void> {
                // Says nothing.
            },
        };

        const { cycle, outcomes } = createCycle([consumer]);

        cycle.run();

        await Promise.resolve();
        await Promise.resolve();

        expect(outcomes).toHaveLength(1);
        expect(outcomes[0]).toMatchObject({ vetoed: false, redirectUrls: [] });
    });

    it('is vetoed when a consumer vetoes', async () => {
        const consumer: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ veto: true });
                context.domReady();
            },
        };

        const { cycle, outcomes } = createCycle([consumer]);

        await cycle.run();

        expect(outcomes[0]).toMatchObject({ vetoed: true, redirectUrls: [] });
    });

    it('reports the url a consumer wants to redirect to', async () => {
        const consumer: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ redirectUrl: '/other' });
                context.domReady();
            },
        };

        const { cycle, outcomes } = createCycle([consumer]);

        await cycle.run();

        expect(outcomes[0]).toMatchObject({ vetoed: false, redirectUrls: ['/other'] });
    });

    it('lets a veto win over a redirect', async () => {
        const vetoer: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ veto: true });
                context.domReady();
            },
        };

        const redirector: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ redirectUrl: '/other' });
                context.domReady();
            },
        };

        const { cycle, outcomes } = createCycle([vetoer, redirector]);

        await cycle.run();

        expect(outcomes[0].vetoed).toBe(true);
    });

    it('reports the conflicting redirects of the consumers', async () => {
        const first: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ redirectUrl: '/one' });
                context.domReady();
            },
        };

        const second: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ redirectUrl: '/two' });
                context.domReady();
            },
        };

        const { cycle, outcomes } = createCycle([first, second]);

        await cycle.run();

        expect(outcomes[0].redirectUrls).toStrictEqual(['/one', '/two']);
    });

    it('does not deadlock when a consumer waits for the outcome', async () => {
        const seen: NavigationOutcome[] = [];

        const consumer: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({});

                seen.push(await context.outcome);

                context.domReady();
            },
        };

        const { cycle, outcomes } = createCycle([consumer]);

        await cycle.run();

        expect(seen).toHaveLength(1);
        expect(seen[0].vetoed).toBe(false);
        expect(outcomes).toHaveLength(1);
    });

    it('lets a broken consumer neither veto nor hold the events back', async () => {
        const consumer: RerouteConsumer = {
            async accept(): Promise<void> {
                throw Error('mock error');
            },
        };

        const { cycle, outcomes } = createCycle([consumer]);

        // The cycle completes: the broken consumer reported the readiness.
        await cycle.run();

        expect(outcomes[0]).toMatchObject({ vetoed: false, redirectUrls: [] });
    });

    it('flushes the events of a navigation that asks for a redirect', async () => {
        const events = new DelayedEventDispatcher();
        events.install();

        const listener = jest.fn();
        window.addEventListener('popstate', listener);

        const event = new PopStateEvent('popstate');
        events.enqueue(event);

        const redirector: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                // Asks for a redirect and never reports the DOM is ready:
                // the navigation still has to flush.
                context.vote({ redirectUrl: '/other' });
            },
        };

        const cycle = new NavigationCycle({
            navigation: { ...baseNavigation, event },
            consumers: [redirector],
            events,
            onDecided: (): void => {},
        });

        await cycle.run();

        expect(listener).toHaveBeenCalledTimes(1);

        window.removeEventListener('popstate', listener);
        events.restore();
    });

    it('counts a report once even when the consumer and the cycle both report', async () => {
        const first: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ redirectUrl: '/other' });
                // The cycle already reported for the redirect.
                context.domReady();
                context.domReady();
            },
        };

        const second: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({});
                context.domReady();
            },
        };

        const { cycle, outcomes } = createCycle([first, second]);

        // A double report must not make the second consumer's report
        // unnecessary.
        await cycle.run();

        expect(outcomes).toHaveLength(1);
    });

    it('does not flush a vetoed navigation', async () => {
        const events = new DelayedEventDispatcher();
        events.install();

        const listener = jest.fn();
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        window.addEventListener('popstate', listener);

        const event = new PopStateEvent('popstate');
        events.enqueue(event);

        const vetoer: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({ veto: true });
            },
        };

        const cycle = new NavigationCycle({
            navigation: { ...baseNavigation, event },
            consumers: [vetoer],
            events,
            onDecided: (): void => {},
        });

        await cycle.run();

        expect(listener).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();

        window.removeEventListener('popstate', listener);
        events.restore();
        warn.mockRestore();
    });

    it('fires the delayed events when the DOM is ready', async () => {
        const events = new DelayedEventDispatcher();
        events.install();

        const listener = jest.fn();
        window.addEventListener('popstate', listener);

        const event = new PopStateEvent('popstate');
        events.enqueue(event);

        const consumer: RerouteConsumer = {
            async accept(nav, context): Promise<void> {
                context.vote({});
                context.domReady();
            },
        };

        const outcomes: NavigationOutcome[] = [];

        const cycle = new NavigationCycle({
            navigation: { ...baseNavigation, event },
            consumers: [consumer],
            events,
            onDecided: (outcome): void => {
                outcomes.push(outcome);
            },
        });

        await cycle.run();

        expect(listener).toHaveBeenCalledTimes(1);
        expect(outcomes).toHaveLength(1);

        window.removeEventListener('popstate', listener);
        events.restore();
    });
});
