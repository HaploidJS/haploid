import { parseKeepAlive } from '../parseKeepAlive';
import type { KeepAlive } from '../../Def';

describe('parseKeepAlive', () => {
    it('enables keep-alive with defaults for true', () => {
        expect(parseKeepAlive(true)).toEqual({});
    });

    it('disables keep-alive for false and absent values', () => {
        expect(parseKeepAlive(false)).toBeUndefined();
        expect(parseKeepAlive(undefined)).toBeUndefined();
    });

    it('keeps the provided settings', () => {
        expect(parseKeepAlive({ detachDOM: true, useHiddenAttribute: true })).toEqual({
            detachDOM: true,
            useHiddenAttribute: true,
            useHiddenClass: '',
        });
    });

    it('escapes a string hidden class when CSS.escape exists', () => {
        (globalThis as unknown as { CSS: unknown }).CSS = {
            escape: (value: string): string => `escaped(${value})`,
        };

        try {
            const result = parseKeepAlive({ useHiddenClass: 'hidden-class' }) as Record<string, unknown>;

            expect(result.useHiddenClass).toBe('escaped(hidden-class)');
        } finally {
            delete (globalThis as unknown as { CSS: unknown }).CSS;
        }
    });

    it('falls back to the trimmed class when CSS.escape is unavailable', () => {
        // jsdom does not provide CSS.escape.
        const result = parseKeepAlive({ useHiddenClass: '  hidden-class  ' }) as Record<string, unknown>;

        expect(result.useHiddenClass).toBe('hidden-class');
    });

    it('normalises invalid field types to safe defaults', () => {
        const result = parseKeepAlive({
            useHiddenAttribute: 'yes',
            detachDOM: 1,
        } as unknown as KeepAlive) as Record<string, unknown>;

        expect(result.useHiddenAttribute).toBe(false);
        expect(result.detachDOM).toBe(false);
    });
});
