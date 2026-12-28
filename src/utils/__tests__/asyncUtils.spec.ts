import { promiseIgnoreCatch } from '../promiseIgnoreCatch';
import { simplePromiseAllSettled } from '../simplePromiseAllSettled';
import { reasonableTime } from '../reasonableTime';
import { smellsLikeAPromise } from '../smellsLikeAPromise';
import { simpleRequestIdleCallback } from '../simpleRequestIdleCallback';

describe('async helpers', () => {
    it('simplePromiseAllSettled swallows rejections and waits for all', async () => {
        let settled = false;

        await simplePromiseAllSettled([
            Promise.reject(Error('boom')),
            new Promise(resolve =>
                setTimeout(() => {
                    settled = true;
                    resolve(undefined);
                }, 5)
            ),
            Promise.resolve(1),
            undefined,
        ]);

        expect(settled).toBe(true);
    });

    it('promiseIgnoreCatch resolves even when the input rejects', async () => {
        await expect(promiseIgnoreCatch(Promise.reject(Error('boom')))).resolves.toBeUndefined();
        await expect(promiseIgnoreCatch(Promise.resolve())).resolves.toBeUndefined();
    });

    it('reasonableTime passes through values and rejections', async () => {
        await expect(reasonableTime(Promise.resolve(7), 1000)).resolves.toBe(7);

        const failure = Error('inner');
        await expect(reasonableTime(Promise.reject(failure), 1000)).rejects.toBe(failure);
    });

    it('reasonableTime rejects after the timeout and formats the message', async () => {
        const never = new Promise<never>(() => {});

        await expect(reasonableTime(never, 10, '%dms exceeded')).rejects.toThrow('10ms exceeded');
    });

    it('smellsLikeAPromise checks then and catch', () => {
        expect(smellsLikeAPromise(Promise.resolve())).toBe(true);
        expect(smellsLikeAPromise({ then: () => {}, catch: () => {} })).toBe(true);
        expect(smellsLikeAPromise({ then: () => {} })).toBe(false);
        expect(smellsLikeAPromise(null as unknown as object)).toBeFalsy();
        expect(smellsLikeAPromise({})).toBe(false);
    });

    it('simpleRequestIdleCallback runs the callback', async () => {
        const callback = jest.fn();

        simpleRequestIdleCallback(callback);
        await new Promise(resolve => setTimeout(resolve, 5));

        expect(callback).toHaveBeenCalled();
    });
});
