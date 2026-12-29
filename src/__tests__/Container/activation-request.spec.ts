import { ManualContainer } from '../../index';
import type { ActivationRequest } from '../../Container';
import { AppState } from '../../App';

class RequestContainer extends ManualContainer {
    public activate(name: string | null, request: ActivationRequest): Promise<unknown> {
        return this.activateAppByName(name, request);
    }
}

describe('activation request', () => {
    let container: RequestContainer;

    beforeEach(() => {
        container = new RequestContainer({
            name: 'root',
            root: '#app',
        });
    });

    afterEach(() => container.destroy());

    it('tells the caller when the root is ready', async () => {
        const onRootReady = jest.fn();

        container.registerApps([
            {
                name: 'foo',
                lifecycle: {
                    mount: async (): Promise<void> => {},
                    unmount: async (): Promise<void> => {},
                },
            },
        ]);

        const activated = await container.activate('foo', {
            source: 'manual(foo)',
            onRootReady,
        });

        expect(onRootReady).toHaveBeenCalledTimes(1);
        expect(activated).not.toBeNull();
    });

    it('tells the caller before the app is mounted', async () => {
        let stateWhenRootReady: AppState | null = null;

        container.registerApps([
            {
                name: 'foo',
                lifecycle: {
                    mount: async (): Promise<void> => {},
                    unmount: async (): Promise<void> => {},
                },
            },
        ]);

        await container.activate('foo', {
            source: 'manual(foo)',
            onRootReady: (): void => {
                stateWhenRootReady = container.apps[0].state;
            },
        });

        expect(stateWhenRootReady).not.toBe(AppState.MOUNTED);
        expect(container.apps[0].state).toBe(AppState.MOUNTED);
    });

    it('passes the source to the afterrootready hook', async () => {
        const sources: unknown[] = [];

        container.registerApps([
            {
                name: 'foo',
                lifecycle: {
                    mount: async (): Promise<void> => {},
                    unmount: async (): Promise<void> => {},
                },
            },
        ]);

        container.hooks.afterrootready.tapPromise('test', async ({ source }) => {
            sources.push(source);
        });

        await container.activate('foo', { source: 'manual(foo)' });

        expect(sources).toStrictEqual(['manual(foo)']);
    });

    it('tells the caller when a tap of the hook throws', async () => {
        const onRootReady = jest.fn();

        container.registerApps([
            {
                name: 'foo',
                lifecycle: {
                    mount: async (): Promise<void> => {},
                    unmount: async (): Promise<void> => {},
                },
            },
        ]);

        // A host plugin may tap the hook and fail; the root is ready anyway.
        container.hooks.afterrootready.tapPromise('broken', async () => {
            throw Error('mock error');
        });

        await expect(container.activate('foo', { source: 'manual(foo)', onRootReady })).rejects.toThrow('mock error');

        expect(onRootReady).toHaveBeenCalledTimes(1);
    });

    it('works without an onRootReady callback', async () => {
        container.registerApps([
            {
                name: 'foo',
                lifecycle: {
                    mount: async (): Promise<void> => {},
                    unmount: async (): Promise<void> => {},
                },
            },
        ]);

        await expect(container.activate('foo', { source: 'manual(foo)' })).resolves.not.toBeNull();
    });
});
