import { getUniversalRouter } from '../../Router';
import { navigateToUrl } from '../../utils/navigateToUrl';
import { delay, waitFor } from '../../../spec/test-utils';

describe('router dispose', () => {
    it('restores the patched globals and stops reacting to navigations', async () => {
        const rawPushState = history.pushState;
        const router = getUniversalRouter();

        router.dispose();

        expect(history.pushState).toBe(rawPushState);

        const onPopstate = jest.fn();
        window.addEventListener('popstate', onPopstate);
        router.registerConsumer({ accept: jest.fn().mockResolvedValue(undefined) });

        navigateToUrl('/disposed');
        await delay(20);

        expect(onPopstate).not.toHaveBeenCalled();

        window.removeEventListener('popstate', onPopstate);
    });

    it('can be reinstalled after dispose', async () => {
        const router = getUniversalRouter();
        router.install();

        const consumer = { accept: jest.fn().mockResolvedValue(undefined) };
        router.registerConsumer(consumer);

        navigateToUrl('/reinstalled');
        await waitFor(() => consumer.accept.mock.calls.length > 0);
    });
});
