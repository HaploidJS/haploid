import { createLoadFromAssetsMapPlugin } from '../../plugins/LoadFromAssetsMapPlugin';
import { createLoadFromEntryPlugin } from '../../plugins/LoadFromEntryPlugin';
import { App } from '../../App';
import { baseDebugger } from '../../utils/Debugger';

const debug = baseDebugger.extend('test:assets-parity');

const ENTRY_URL = 'http://localhost:10810/resolveAssetsFromEntry/entry-version2.json';
const INITIAL_JS = 'http://localhost:10810/resolveAssetsFromEntry/initial.js';
const INITIAL_CSS = 'http://localhost:10810/resolveAssetsFromEntry/initial.css';

/**
 * The same assets must be loaded the same way, no matter whether they come
 * from the `assetsMap` option or from a JSON entry.
 */
describe('assets parity', () => {
    it('the assetsMap option and a JSON entry produce the same assets', async () => {
        const fromMap = new App<unknown, unknown>({
            name: 'from-map',
            assetsMap: {
                module: 'esm',
                initial: {
                    js: [INITIAL_JS],
                    css: [INITIAL_CSS],
                },
            },
        });

        createLoadFromAssetsMapPlugin()({
            app: fromMap.api,
            debug,
        });

        const mapAssets = await fromMap.hooks.resolveAssets.promise();

        const fromEntry = new App<unknown, unknown>({
            name: 'from-entry',
            entry: ENTRY_URL,
        });

        createLoadFromEntryPlugin()({
            app: fromEntry.api,
            debug,
        });

        const entryAssets = await fromEntry.hooks.resolveAssets.promise();

        expect(mapAssets?.scripts.map(script => script.src)).toStrictEqual(
            entryAssets?.scripts.map(script => script.src)
        );
        expect(mapAssets?.styles.map(style => style.href)).toStrictEqual(entryAssets?.styles.map(style => style.href));
        expect(mapAssets?.scripts.map(script => script.src)).toStrictEqual([INITIAL_JS]);
        expect(mapAssets?.styles.map(style => style.href)).toStrictEqual([INITIAL_CSS]);
    });

    it('ignores the same assets on both paths', async () => {
        const ignoreAsset = (src: string): boolean => src.endsWith('.css');

        const fromMap = new App<unknown, unknown>({
            name: 'from-map',
            ignoreAsset,
            assetsMap: {
                module: 'esm',
                initial: {
                    js: [INITIAL_JS],
                    css: [INITIAL_CSS],
                },
            },
        });

        createLoadFromAssetsMapPlugin()({
            app: fromMap.api,
            debug,
        });

        const mapAssets = await fromMap.hooks.resolveAssets.promise();

        const fromEntry = new App<unknown, unknown>({
            name: 'from-entry',
            ignoreAsset,
            entry: ENTRY_URL,
        });

        createLoadFromEntryPlugin()({
            app: fromEntry.api,
            debug,
        });

        const entryAssets = await fromEntry.hooks.resolveAssets.promise();

        expect(mapAssets?.styles).toHaveLength(0);
        expect(entryAssets?.styles).toHaveLength(0);
        expect(mapAssets?.scripts).toHaveLength(1);
        expect(entryAssets?.scripts).toHaveLength(1);
    });

    it('lets the assetsMap option win over an entry', async () => {
        // The order of the built-in plugins is a contract: the first plugin
        // that answers a bail hook wins.
        const app = new App<unknown, unknown>({
            name: 'both',
            entry: ENTRY_URL,
            assetsMap: {
                module: 'esm',
                initial: {
                    js: [INITIAL_JS],
                    css: [INITIAL_CSS],
                },
            },
        });

        createLoadFromAssetsMapPlugin()({
            app: app.api,
            debug,
        });
        createLoadFromEntryPlugin()({
            app: app.api,
            debug,
        });

        const assets = await app.hooks.resolveAssets.promise();

        // The assets map path does not resolve an entry, so there is no format.
        expect(assets).not.toHaveProperty('format');
        expect(assets?.scripts.map(script => script.src)).toStrictEqual([INITIAL_JS]);
    });

    it('does not modify the entry of the caller', async () => {
        const entry = { url: '  http://localhost:10810/resolveAssetsFromEntry/entry-version2.json  ' };

        const app = new App<unknown, unknown>({
            name: 'from-entry',
            entry,
        });

        createLoadFromEntryPlugin()({
            app: app.api,
            debug,
        });

        await app.hooks.resolveAssets.promise();

        expect(entry.url).toBe('  http://localhost:10810/resolveAssetsFromEntry/entry-version2.json  ');
    });
});
