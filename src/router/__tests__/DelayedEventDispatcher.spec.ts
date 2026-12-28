import { DelayedEventDispatcher } from '../DelayedEventDispatcher';

describe('DelayedEventDispatcher', () => {
    it('captures routing listeners and replays approved events in order', () => {
        const dispatcher = new DelayedEventDispatcher();
        dispatcher.install();

        const listener = jest.fn();
        window.addEventListener('popstate', listener);

        const first = new PopStateEvent('popstate', { state: { n: 1 } });
        const second = new PopStateEvent('popstate', { state: { n: 2 } });

        dispatcher.enqueue(first);
        dispatcher.enqueue(second);

        // Not approved yet: nothing fires.
        dispatcher.flushUntil(first);
        expect(listener).not.toHaveBeenCalled();

        dispatcher.approve(first);
        dispatcher.approve(second);
        dispatcher.flushUntil(second);

        expect(listener.mock.calls.map(call => call[0])).toEqual([first, second]);

        window.removeEventListener('popstate', listener);
    });

    it('discards cancelled events instead of firing them', () => {
        const dispatcher = new DelayedEventDispatcher();
        dispatcher.install();

        const listener = jest.fn();
        window.addEventListener('hashchange', listener);

        const cancelled = new HashChangeEvent('hashchange');
        const kept = new HashChangeEvent('hashchange');

        dispatcher.enqueue(cancelled);
        dispatcher.enqueue(kept);
        dispatcher.cancel(cancelled);
        dispatcher.discard(cancelled);
        dispatcher.approve(kept);
        dispatcher.flushUntil(kept);

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(kept);

        window.removeEventListener('hashchange', listener);
    });
});
