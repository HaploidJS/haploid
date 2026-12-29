import { Chrome } from '../Chrome';
import { getGlobalPatchIds } from '../../utils/globalPatches';

function evalKeys(): string[] {
    // The eval keys are non-enumerable, so they are not in Object.keys().
    return Object.getOwnPropertyNames(window).filter(key => /^__HAPLOID_EVAL_(ENV|CTX)__\$/.test(key));
}

describe('global footprint', () => {
    it('releases the eval keys of a closed chrome', () => {
        const chrome = new Chrome({ name: 'foo' });

        const keys = evalKeys();

        expect(keys.length).toBeGreaterThan(0);

        for (const key of keys) {
            expect(getGlobalPatchIds()).toContain(key);
        }

        chrome.close();

        for (const key of keys) {
            // The key stays on the window, but it no longer holds on to the
            // env and the shadow window of the closed app.
            expect(Reflect.get(window, key)).toBeUndefined();
            expect(getGlobalPatchIds()).not.toContain(key);
        }
    });

    it('keeps the eval keys of other chromes untouched', () => {
        const first = new Chrome({ name: 'first' });
        const keysOfFirst = evalKeys();

        const second = new Chrome({ name: 'second' });
        const keysOfSecond = evalKeys().filter(key => !keysOfFirst.includes(key));

        expect(keysOfSecond.length).toBeGreaterThan(0);

        first.close();

        for (const key of keysOfSecond) {
            expect(Reflect.get(window, key)).toBeDefined();
            expect(getGlobalPatchIds()).toContain(key);
        }

        second.close();
    });
});
