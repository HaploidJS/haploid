import { ManualContainer } from '../../index';

/**
 * Synthetic scheduling benchmark: measures the wall-clock cost of activating N
 * applications serially vs. issuing all activations concurrently (which drives
 * the directive arbitration and stale-request cancellation paths).
 *
 * Run with: npm run benchmark
 */

const CONCURRENCY = Number(process.env.BENCHMARK_APPS ?? 20);

const describeBenchmark = process.env.RUN_BENCHMARK === '1' ? describe : describe.skip;

describeBenchmark('scheduling benchmark', () => {
    const registered = (container: ManualContainer, count: number): void => {
        container.registerApps(
            Array.from({ length: count }, (_, index) => ({
                name: `app-${index}`,
                lifecycle: {
                    async mount(): Promise<void> {},
                    async unmount(): Promise<void> {},
                },
            }))
        );
    };

    const measure = async (run: () => Promise<unknown>): Promise<number> => {
        const start = performance.now();
        await run();
        return performance.now() - start;
    };

    it('reports serial vs concurrent activation cost', async () => {
        const container = new ManualContainer({ name: 'benchmark-root', root: '#app' });
        registered(container, CONCURRENCY);

        const names = Array.from({ length: CONCURRENCY }, (_, index) => `app-${index}`);

        const serialCost = await measure(async () => {
            for (const name of names) {
                await container.activateApp(name);
            }
        });

        const concurrentCost = await measure(async () => {
            await Promise.all(names.map(name => container.activateApp(name).catch(() => {})));
        });

        const lastActivated = await container.activateApp(names[names.length - 1]);

        // The harness reports numbers; the only hard assertion is that a single
        // app ends up mounted after the storm.
        expect(lastActivated).not.toBeNull();

        console.log(
            JSON.stringify({
                concurrency: CONCURRENCY,
                serialMs: Math.round(serialCost),
                concurrentMs: Math.round(concurrentCost),
            })
        );
    });
});
