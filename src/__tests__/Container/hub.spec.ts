import { ManualContainer } from '../../index';
import { delay } from '../../../spec/test-utils';

const ENTRY = 'http://localhost:10810/hub/entry.js';

describe('container hub', () => {
    let container: ManualContainer;

    afterEach(() => {
        Reflect.deleteProperty(globalThis, '__HUB_FROM_APP__');
        container?.destroy();
    });

    it('gives the app a view of the hub', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps([
            {
                name: 'foo',
                entry: ENTRY,
            },
        ]);

        await container.activateApp('foo');

        expect(Reflect.get(globalThis, '__HUB_FROM_APP__')).toBe(container.hub.as('foo'));
    });

    it('releases the view when the app is unloaded', async () => {
        container = new ManualContainer({ name: 'root', root: '#app' });
        container.registerApps([
            {
                name: 'foo',
                entry: ENTRY,
            },
        ]);

        await container.activateApp('foo');

        const view = container.hub.as('foo');

        await container.unregisterApp('foo');
        await delay(0);

        // The app is gone: it has a new view, and the old one is not used.
        expect(container.hub.as('foo')).not.toBe(view);
    });
});
