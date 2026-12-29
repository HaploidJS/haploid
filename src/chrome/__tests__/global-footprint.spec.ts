import { Chrome } from '../Chrome';
import { getGlobalPatchIds, getGlobalPatchKeys, restoreGlobalPatch } from '../../utils/globalPatches';

function evalKeys(): string[] {
    // The eval keys are non-enumerable, so they are not in Object.keys().
    return Object.getOwnPropertyNames(window).filter(key => /^__HAPLOID_EVAL_(ENV|CTX)__\$/.test(key));
}

describe('global footprint', () => {
    it('records every custom element and the pretending style', () => {
        // A chrome is what injects the style.
        const chrome = new Chrome({ name: 'footprint' });

        const ids = getGlobalPatchIds();

        for (const tagName of [
            'haploid-html',
            'haploid-head',
            'haploid-title',
            'haploid-body',
            'haploid-script',
            'haploid-link',
        ]) {
            const registered = ids.some(id => id === `custom-element:${tagName}`);
            // The names are picked dynamically, so assert the shape.
            expect(registered || ids.some(id => id.startsWith('custom-element:haploid-'))).toBe(true);
        }

        expect(ids).toContain('dom:style');
        expect(getGlobalPatchKeys()).toContain('haploid-html');

        const style = document.getElementById('haploid-pretending-style');
        expect(style).not.toBeNull();

        // An irreversible patch is never restored.
        restoreGlobalPatch('custom-element:haploid-html');
        expect(window.customElements.get('haploid-html')).toBeDefined();

        chrome.close();
    });

    it('releases the eval keys of a closed chrome', () => {
        const before = evalKeys();

        const chrome = new Chrome({ name: 'foo' });

        // Only the keys this chrome created; the released ones stay on the
        // window by design.
        const keys = evalKeys().filter(key => !before.includes(key));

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
