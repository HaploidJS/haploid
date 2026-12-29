import { pathToActiveWhen, sanitizeActiveWhen } from '../sanitizeActiveWhen';
import type { AppLocation } from '../../Def';

const location = (href: string): AppLocation => new URL(href) as unknown as AppLocation;

describe('pathToActiveWhen', () => {
    it('matches a static path', () => {
        const active = pathToActiveWhen('/foo');

        expect(active(location('http://localhost/foo'))).toBe(true);
        expect(active(location('http://localhost/bar'))).toBe(false);
    });

    it('matches a dynamic path', () => {
        const active = pathToActiveWhen('/foo/:id');

        expect(active(location('http://localhost/foo/1'))).toBe(true);
        expect(active(location('http://localhost/foo/1/detail'))).toBe(true);
        expect(active(location('http://localhost/foo'))).toBe(false);
    });

    it('matches a hash path against the hash only', () => {
        const active = pathToActiveWhen('#/foo');

        expect(active(location('http://localhost/anything#/foo'))).toBe(true);
        expect(active(location('http://localhost/foo#/bar'))).toBe(false);
    });

    it('requires an exact match when asked', () => {
        const active = pathToActiveWhen('/foo/:id', true);

        expect(active(location('http://localhost/foo/1'))).toBe(true);
        expect(active(location('http://localhost/foo/1/detail'))).toBe(false);
    });

    it('ignores the query string', () => {
        const active = pathToActiveWhen('/foo');

        expect(active(location('http://localhost/foo?a=1'))).toBe(true);
    });
});

describe('sanitizeActiveWhen', () => {
    it('accepts a single path', () => {
        const active = sanitizeActiveWhen('/foo');

        expect(active(location('http://localhost/foo'))).toBe(true);
    });

    it('accepts an array of paths', () => {
        const active = sanitizeActiveWhen(['/foo', '/bar']);

        expect(active(location('http://localhost/foo'))).toBe(true);
        expect(active(location('http://localhost/bar'))).toBe(true);
        expect(active(location('http://localhost/baz'))).toBe(false);
    });

    it('accepts a function', () => {
        const active = sanitizeActiveWhen((loc: { href: string }): boolean => loc.href.includes('foo'));

        expect(active(location('http://localhost/foo'))).toBe(true);
        expect(active(location('http://localhost/bar'))).toBe(false);
    });
});
