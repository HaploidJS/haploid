import { isAutoPreload, parsePreloadAttribute } from '../preload';

describe('preload option helpers', () => {
    it('treats true/false as explicit settings', () => {
        expect(isAutoPreload(true)).toBe(false);
        expect(isAutoPreload(false)).toBe(false);
    });

    it('treats auto and configuration objects as automatic preloading', () => {
        expect(isAutoPreload('auto')).toBe(true);
        expect(isAutoPreload({})).toBe(true);
        expect(isAutoPreload({ max: 2 })).toBe(true);
        expect(isAutoPreload(undefined)).toBe(false);
    });

    it('parses the custom element attribute', () => {
        expect(parsePreloadAttribute('true')).toBe(true);
        expect(parsePreloadAttribute('false')).toBe(false);
        expect(parsePreloadAttribute('auto')).toBe('auto');
        expect(parsePreloadAttribute(null)).toBeUndefined();
        expect(parsePreloadAttribute('nonsense')).toBeUndefined();
    });
});
