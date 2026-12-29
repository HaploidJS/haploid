import { createLifecycle } from './utils';
import { SKIP_DEFAULT_LIFECYCLE } from '../../Lifecycle';

/**
 * The lifecycle owns the answer to "has this app ever been mounted?" and
 * "does this app still hold an outstanding mount?". These are the two
 * judgements that the app and the keep-alive plugins used to answer for
 * themselves, in two different ways.
 */
describe('mount ledger', () => {
    let lifecycle: ReturnType<typeof createLifecycle>;

    beforeEach(() => {
        lifecycle = createLifecycle();
    });

    afterEach(() => lifecycle.clear());

    it(`reports nothing before the first mount`, () => {
        expect(lifecycle.hasEverMounted).toBe(false);
        expect(lifecycle.needsUnmount).toBe(false);
    });

    it(`reports an outstanding mount after mounting`, async () => {
        await lifecycle.mount();

        expect(lifecycle.hasEverMounted).toBe(true);
        expect(lifecycle.needsUnmount).toBe(true);
    });

    it(`reports no outstanding mount after unmounting`, async () => {
        await lifecycle.mount();
        await lifecycle.unmount();

        expect(lifecycle.hasEverMounted).toBe(true);
        expect(lifecycle.needsUnmount).toBe(false);
    });

    it(`keeps an outstanding mount when the unmount was taken over`, async () => {
        await lifecycle.mount();

        // A bail hook takes the unmount stage over: the default unmount never
        // runs, so the app is suspended but still mounted.
        lifecycle.hooks.unmount.tapPromise('test', async () => SKIP_DEFAULT_LIFECYCLE);

        await lifecycle.unmount();

        expect(lifecycle.hasEverMounted).toBe(true);
        expect(lifecycle.needsUnmount).toBe(true);
    });

    it(`counts a taken-over mount as mounted`, async () => {
        lifecycle.hooks.mount.tapPromise('test', async () => SKIP_DEFAULT_LIFECYCLE);

        await lifecycle.mount();

        expect(lifecycle.hasEverMounted).toBe(true);
        // The default mount fns never ran, so no mount was recorded.
        expect(lifecycle.needsUnmount).toBe(false);
    });

    it(`does not count a failed mount as mounted`, async () => {
        lifecycle.setFns({
            mount: async (): Promise<void> => {
                throw Error('fake');
            },
            unmount: async (): Promise<void> => undefined,
        });

        await expect(lifecycle.mount()).rejects.toThrow(/fake/);

        expect(lifecycle.hasEverMounted).toBe(false);
        // The mount was recorded, so it is still outstanding: unloading the
        // app must unmount once more to clean up the half-mounted DOM.
        expect(lifecycle.needsUnmount).toBe(true);
    });

    it(`does not leak the mutable history`, async () => {
        await lifecycle.mount();

        const history = lifecycle.api.history;
        history[0].status = 'failed';

        expect(lifecycle.api.history[0].status).toBe('success');
        expect(lifecycle.api.history).not.toBe(lifecycle.api.history);
    });
});
