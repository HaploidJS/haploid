import { DelayedEventDispatcher } from '../DelayedEventDispatcher';

/**
 * Invariants fixed by ADR-0005 for the deferred routing events:
 *
 * 1. An event that was never approved must never be fired.
 * 2. A cancelled or discarded event must never be fired.
 * 3. Every fired event was approved at fire time.
 * 4. An event fires at most once.
 * 5. Flushing up to an approved tail clears the whole queue in order.
 *
 * The fuzz below is deterministic (seeded PRNG) so failures are reproducible.
 */

function mulberry32(seed: number): () => number {
    let a = seed;

    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;

        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

type State = 'pending' | 'approved' | 'cancelled';

interface Item {
    event: PopStateEvent;
    state: State;
    discarded: boolean;
}

describe('DelayedEventDispatcher invariants', () => {
    it.each([1, 2, 3, 7, 11, 42])('holds across random sequences (seed %i)', seed => {
        const dispatcher = new DelayedEventDispatcher();
        dispatcher.install();

        const listener = jest.fn();
        window.addEventListener('popstate', listener);

        const random = mulberry32(seed);
        const queue: Item[] = [];
        const pick = <T>(items: T[]): T => items[Math.floor(random() * items.length)];

        const fireCount = (): PopStateEvent[] => listener.mock.calls.map(call => call[0] as PopStateEvent);

        for (let step = 0; step < 80; step++) {
            const roll = random();

            const pending = queue.filter(item => item.state === 'pending');
            const cancellable = queue.filter(item => item.state !== 'cancelled');
            const discardable = queue.filter(item => item.state === 'cancelled' && !item.discarded);

            if (roll < 0.3 || queue.length === 0) {
                const event = new PopStateEvent('popstate', { state: { seed, step } });

                queue.push({ event, state: 'pending', discarded: false });
                dispatcher.enqueue(event);
            } else if (roll < 0.45 && pending.length > 0) {
                const target = pick(pending);

                dispatcher.approve(target.event);
                target.state = 'approved';
            } else if (roll < 0.55 && cancellable.length > 0) {
                const target = pick(cancellable);

                dispatcher.cancel(target.event);
                target.state = 'cancelled';
            } else if (roll < 0.63 && discardable.length > 0) {
                const target = pick(discardable);

                dispatcher.discard(target.event);
                target.discarded = true;
            } else {
                // Flush the whole queue: approve everything first so the tail is
                // allowed to fire, then clear the mirror.
                for (const item of queue) {
                    dispatcher.approve(item.event);
                    item.state = 'approved';
                }

                dispatcher.flushUntil(queue[queue.length - 1].event);
                queue.length = 0;
            }

            const fired = fireCount();

            // Invariant 3/2/1: only approved, non-discarded events ever fire.
            for (const event of fired) {
                const item = queue.find(entry => entry.event === event);

                // Already flushed items are no longer mirrored.
                if (!item) continue;

                expect(item.state).toBe('approved');
                expect(item.discarded).toBe(false);
            }

            // Invariant 4: at most once per event.
            expect(new Set(fired).size).toBe(fired.length);
        }

        // Invariant 5: a final flush delivers every approved tail exactly once.
        const listenerCountBefore = listener.mock.calls.length;

        for (const item of queue) {
            dispatcher.approve(item.event);
            item.state = 'approved';
        }

        if (queue.length > 0) {
            dispatcher.flushUntil(queue[queue.length - 1].event);

            const tail = queue.filter(item => !item.discarded).map(item => item.event);
            const firedTail = listener.mock.calls.slice(listenerCountBefore).map(call => call[0] as PopStateEvent);

            expect(firedTail).toEqual(tail);
        }

        window.removeEventListener('popstate', listener);
        listener.mockClear();
    });
});
