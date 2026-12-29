import { createFetchResourceOptions } from '../utils';

describe('createFetchResourceOptions', () => {
    it('does not touch the options of the caller', () => {
        const options = { retries: 2 };

        const first = createFetchResourceOptions('a.js', options);
        const second = createFetchResourceOptions('b.js', options);

        expect(first).toStrictEqual({ retries: 2, timeout: 5000 });
        expect(second).toStrictEqual({ retries: 2, timeout: 5000 });
        // The caller's object is unchanged by either call.
        expect(options).toStrictEqual({ retries: 2 });
    });

    it('does not stamp the defaults onto a memoised result', () => {
        // An options function may hand out the same object every time.
        const memoised = { timeout: 100 };
        const options = (): typeof memoised => memoised;

        createFetchResourceOptions('a.js', options);
        const later = createFetchResourceOptions('b.js', options);

        // The copy still gets the defaults...
        expect(later).toStrictEqual({ timeout: 100, retries: 0 });
        // ...but the memoised object itself stays as it was.
        expect(memoised).toStrictEqual({ timeout: 100 });
    });

    it('keeps the defaults out of an options function that returns nothing', () => {
        expect(createFetchResourceOptions('a.js', () => ({}))).toStrictEqual({ timeout: 5000, retries: 0 });
    });
});
