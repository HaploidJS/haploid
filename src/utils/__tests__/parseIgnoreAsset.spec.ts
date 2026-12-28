import { parseIgnoreAsset } from '../parseIgnoreAsset';

describe('parseIgnoreAsset', () => {
    it('never ignores when no rule is given', () => {
        const ignore = parseIgnoreAsset(undefined);

        expect(ignore('a.js')).toBe(false);
        expect(ignore('/b/c.css')).toBe(false);
    });

    it('accepts a single regexp or predicate', () => {
        expect(parseIgnoreAsset(/skip/)('skip-me.js')).toBe(true);
        expect(parseIgnoreAsset((src: string) => src.endsWith('.css'))('/x/y.css')).toBe(true);
        expect(parseIgnoreAsset((src: string) => src.endsWith('.css'))('/x/y.js')).toBe(false);
    });

    it('accepts an array of rules', () => {
        const ignore = parseIgnoreAsset([/one/, (src: string): boolean => src.includes('two')]);

        expect(ignore('one.js')).toBe(true);
        expect(ignore('two.js')).toBe(true);
        expect(ignore('three.js')).toBe(false);
    });

    it('skips falsy entries in arrays', () => {
        const ignore = parseIgnoreAsset([null, undefined, /keep/] as unknown as RegExp[]);

        expect(ignore('keep.js')).toBe(true);
        expect(ignore('drop.js')).toBe(false);
    });
});
