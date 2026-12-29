import { buildAssetNodes, filterIgnoredAssets } from '../assets';
import { fillAssetsMap } from '../../AssetsMap';

describe('buildAssetNodes', () => {
    it('makes the urls absolute against the given base', () => {
        const assetsMap = fillAssetsMap({
            module: 'global',
            initial: {
                js: ['./a.js'],
                css: ['./a.css'],
            },
            async: {},
        });

        const { scripts, styles } = buildAssetNodes(assetsMap, 'http://example.com/app/entry.json');

        expect(scripts[0].src).toBe('http://example.com/app/a.js');
        expect(styles[0].href).toBe('http://example.com/app/a.css');
    });

    it('makes the urls absolute against the host page without a base', () => {
        const assetsMap = fillAssetsMap({
            module: 'global',
            initial: {
                js: ['./a.js'],
                css: ['./a.css'],
            },
            async: {},
        });

        const { scripts, styles } = buildAssetNodes(assetsMap);

        expect(scripts[0].src).toBe(new URL('./a.js', location.href).href);
        expect(styles[0].href).toBe(new URL('./a.css', location.href).href);
    });

    it('keeps only the last script of an ESM assets map', () => {
        const assetsMap = fillAssetsMap({
            module: 'esm',
            initial: {
                js: ['./a.js', './b.js'],
                css: [],
            },
            async: {},
        });

        const { scripts } = buildAssetNodes(assetsMap, 'http://example.com/');

        expect(scripts).toHaveLength(1);
        expect(scripts[0].src).toBe('http://example.com/b.js');
        expect(scripts[0].type).toBe('module');
    });

    it('keeps every script of a classic assets map', () => {
        const assetsMap = fillAssetsMap({
            module: 'global',
            initial: {
                js: ['./a.js', './b.js'],
                css: [],
            },
            async: {},
        });

        const { scripts } = buildAssetNodes(assetsMap, 'http://example.com/');

        expect(scripts).toHaveLength(2);
        expect(scripts[0].type).toBeUndefined();
    });
});

describe('filterIgnoredAssets', () => {
    const nodes = {
        scripts: [{ src: 'http://example.com/a.js' } as never],
        styles: [{ href: 'http://example.com/a.css' } as never],
    };

    it('keeps everything without an ignore rule', () => {
        const filtered = filterIgnoredAssets(nodes);

        expect(filtered.scripts).toHaveLength(1);
        expect(filtered.styles).toHaveLength(1);
    });

    it('drops the assets that match the rule', () => {
        const filtered = filterIgnoredAssets(nodes, /a\.(js|css)$/);

        expect(filtered.scripts).toHaveLength(0);
        expect(filtered.styles).toHaveLength(0);
    });

    it('drops the assets that match a function', () => {
        const filtered = filterIgnoredAssets(nodes, (src: string): boolean => src.endsWith('.css'));

        expect(filtered.scripts).toHaveLength(1);
        expect(filtered.styles).toHaveLength(0);
    });
});
