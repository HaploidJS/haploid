import { isEsmModule, selectEntryScripts } from '../entryScripts';

describe('entry script selection', () => {
    it('treats esm/module as module mode', () => {
        expect(isEsmModule('esm')).toBe(true);
        expect(isEsmModule('module')).toBe(true);
        expect(isEsmModule('umd')).toBe(false);
        expect(isEsmModule(undefined)).toBe(false);
    });

    it('keeps every script for classic modules', () => {
        const scripts = ['a.js', 'b.js', 'c.js'];

        expect(selectEntryScripts(scripts, 'umd')).toEqual(['a.js', 'b.js', 'c.js']);
        expect(selectEntryScripts(scripts, undefined)).toEqual(['a.js', 'b.js', 'c.js']);
    });

    it('keeps only the last script for module entries without mutating the input', () => {
        const scripts = ['a.js', 'b.js', 'c.js'];

        expect(selectEntryScripts(scripts, 'esm')).toEqual(['c.js']);
        expect(scripts).toEqual(['a.js', 'b.js', 'c.js']);
    });
});
