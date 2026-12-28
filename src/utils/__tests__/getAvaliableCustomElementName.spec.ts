import { getAvaliableCustomElementName } from '../getAvaliableCustomElementName';

describe('getAvaliableCustomElementName', () => {
    it('returns the prefix itself when free', () => {
        expect(getAvaliableCustomElementName('haploid-app-test')).toBe('haploid-app-test');
    });

    it('appends an index until the name is free', () => {
        window.customElements.define('dup-element', class extends HTMLElement {});

        expect(getAvaliableCustomElementName('dup-element')).toBe('dup-element1');

        window.customElements.define('dup-element1', class extends HTMLElement {});

        expect(getAvaliableCustomElementName('dup-element')).toBe('dup-element2');
    });
});
