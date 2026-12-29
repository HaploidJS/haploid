import { simpleCancelIdleCallback, simpleRequestIdleCallback } from '../simpleRequestIdleCallback';

describe('simpleRequestIdleCallback', () => {
    it('schedules a callback', () => {
        const callback = jest.fn();

        simpleRequestIdleCallback(callback, { timeout: 0 });

        return new Promise<void>(resolve => {
            window.setTimeout(() => {
                expect(callback).toHaveBeenCalled();
                resolve();
            }, 10);
        });
    });

    it('cancels a scheduled callback', () => {
        const callback = jest.fn();

        const handle = simpleRequestIdleCallback(callback, { timeout: 0 });

        // The fallback cancel must not call the API that is missing.
        expect(() => simpleCancelIdleCallback(handle as number)).not.toThrow();
    });
});
