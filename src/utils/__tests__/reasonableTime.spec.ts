import { reasonableTime } from '../reasonableTime';

describe('reasonableTime', () => {
    it('resolves with the value of the promise', async () => {
        await expect(reasonableTime(Promise.resolve('ok'), 100)).resolves.toBe('ok');
    });

    it('rejects when the promise takes too long', async () => {
        const never = new Promise<void>(() => {
            // never settles
        });

        await expect(reasonableTime(never, 10, 'timeout %dms')).rejects.toThrow('timeout 10ms');
    });

    it('has a default timeout message', async () => {
        const never = new Promise<void>(() => {
            // never settles
        });

        await expect(reasonableTime(never, 10)).rejects.toThrow('Promise timeout of 10ms.');
    });

    it('warns about a timeout that is not valid', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

        await expect(reasonableTime(Promise.resolve('ok'), 0)).resolves.toBe('ok');
        expect(warn).toHaveBeenCalled();

        warn.mockRestore();
    });

    it('propagates the rejection of the promise', async () => {
        await expect(reasonableTime(Promise.reject(Error('mock error')), 100)).rejects.toThrow('mock error');
    });
});
