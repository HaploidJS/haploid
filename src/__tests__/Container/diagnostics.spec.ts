import { ManualContainer, RouterContainer } from '../../index';
import { delay } from '../../../spec/test-utils';

const apps = [
    {
        name: 'foo',
        activeWhen: '#/foo',
        lifecycle: {
            mount: async (): Promise<void> => {},
            unmount: async (): Promise<void> => {},
        },
    },
    {
        name: 'bar',
        activeWhen: '#/bar',
        lifecycle: {
            mount: async (): Promise<void> => {},
            unmount: async (): Promise<void> => {},
        },
    },
];

describe('container diagnostics', () => {
    let container: ManualContainer | RouterContainer;

    afterEach(() => container?.destroy());

    it('records an activation', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps(apps);

        await container.activateApp('foo');

        const { decisions } = container.diagnostics;

        expect(decisions[0]).toMatchObject({ app: 'foo', decision: 'activated' });
        expect(decisions[0].duration).toBeGreaterThanOrEqual(0);
    });

    it('records that no app matched', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps(apps);

        await container.activateApp(null);

        expect(container.diagnostics.decisions[0]).toMatchObject({ app: null, decision: 'no-app' });
    });

    it('records an app that does not exist', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps(apps);

        await expect(container.activateApp('nope')).rejects.toThrow(/cannot find app/);

        expect(container.diagnostics.decisions[0]).toMatchObject({
            app: 'nope',
            decision: 'no-app',
            error: expect.stringContaining('cannot find app'),
        });
    });

    it('records a failed mount', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps([
            {
                name: 'broken',
                activeWhen: '#/broken',
                lifecycle: {
                    mount: async (): Promise<void> => {
                        throw Error('mount failed');
                    },
                    unmount: async (): Promise<void> => {},
                },
            },
        ]);

        await expect(container.activateApp('broken')).rejects.toThrow('mount failed');

        expect(container.diagnostics.decisions[0]).toMatchObject({
            app: 'broken',
            decision: 'failed',
            error: 'mount failed',
        });
    });

    it('records a vetoed navigation', async () => {
        container = new RouterContainer({
            name: 'root',
            root: '#app',
            cancelActivateApp: (): boolean => true,
        });
        container.registerApps(apps);
        container.run();

        await delay(20);

        expect(container.diagnostics.decisions.some(decision => decision.decision === 'vetoed')).toBe(true);
    });

    it('exposes the state of every app', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps(apps);

        await container.activateApp('foo');

        const { apps: appsState } = container.diagnostics;

        expect(appsState).toHaveLength(2);
        expect(appsState.find(app => app.name === 'foo')).toMatchObject({ state: 'MOUNTED' });
        expect(appsState.find(app => app.name === 'bar')).toMatchObject({ state: 'NOT_LOADED' });
    });

    it('hands out a frozen snapshot', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps(apps);
        await container.activateApp('foo');

        const { decisions } = container.diagnostics;

        expect(Object.isFrozen(decisions)).toBe(true);
        expect(Object.isFrozen(decisions[0])).toBe(true);
        // A snapshot is not a live view.
        await container.activateApp('bar');
        expect(decisions.length).toBeLessThan(container.diagnostics.decisions.length);
    });
});
