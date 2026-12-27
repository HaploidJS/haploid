import { RouterContainer, navigateToUrl } from '../../index';
import { delay } from '../../../spec/test-utils';

describe(`same-app activation`, () => {
    let container: RouterContainer;

    beforeEach(() => {
        navigateToUrl('/');
        return delay(10);
    });

    afterEach(() => container?.destroy());

    it(`keeps a single mounted app when the same route is activated twice`, async () => {
        container = new RouterContainer({
            name: 'root',
            root: '#app',
            fallbackUrl: '/foo',
        });

        container.registerApps([
            {
                name: 'foo',
                activeWhen: '/foo',
                lifecycle: {
                    mount: jest.fn(),
                    unmount: jest.fn(),
                },
            },
            {
                name: 'bar',
                activeWhen: '/bar',
                lifecycle: {
                    mount: jest.fn(),
                    unmount: jest.fn(),
                },
            },
        ]);

        container.run();
        await delay(10);

        // Two consecutive claims for the same app; the stale one must yield.
        navigateToUrl('/bar');
        await delay(5);
        navigateToUrl('/bar');
        await delay(20);

        expect(location.pathname).toBe('/bar');
        expect(container.currentMountedApp?.name).toBe('bar');
    });
});
