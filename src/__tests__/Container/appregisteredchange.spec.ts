import { ManualContainer, RouterContainer } from '../../index';
import { delay } from '../../../spec/test-utils';

/**
 * The registered apps of a container are an observable fact: mutating the
 * collection must emit `appregisteredchange`, and the router container
 * re-runs its reroute because of it.
 */
describe('appregisteredchange', () => {
    let container: ManualContainer | RouterContainer;

    afterEach(() => container?.destroy());

    function createApps(count: number): Array<{
        name: string;
        activeWhen: string;
        lifecycle: { mount: () => Promise<void>; unmount: () => Promise<void> };
    }> {
        return Array.from({ length: count }, (_, index) => ({
            name: `app-${index}`,
            activeWhen: `#/app-${index}`,
            lifecycle: {
                mount: async (): Promise<void> => {},
                unmount: async (): Promise<void> => {},
            },
        }));
    }

    it('fires when apps are registered', () => {
        container = new ManualContainer({ name: 'root', root: '#app' });

        const onRegistered = jest.fn();
        container.on('appregisteredchange', onRegistered);

        container.registerApps(createApps(2));

        expect(onRegistered).toHaveBeenCalledTimes(1);
    });

    it('fires when an app is unregistered', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps(createApps(1));

        const onRegistered = jest.fn();
        container.on('appregisteredchange', onRegistered);

        await container.unregisterApp('app-0');

        expect(onRegistered).toHaveBeenCalledTimes(1);
        expect(container.apps).toHaveLength(0);
    });

    it('fires once when apps are registered in one batch', () => {
        container = new ManualContainer({ name: 'root', root: '#app' });

        const onRegistered = jest.fn();
        container.on('appregisteredchange', onRegistered);

        container.registerApps(createApps(3));

        expect(onRegistered).toHaveBeenCalledTimes(1);
    });

    it('makes the router container re-run its reroute', async () => {
        container = new RouterContainer({
            name: 'root',
            root: '#app',
        });

        const reroute = jest.spyOn(container, 'triggerReroute');
        container.run();

        await delay(0);
        reroute.mockClear();

        container.registerApps(createApps(1));

        expect(reroute).toHaveBeenCalledTimes(1);
    });
});
