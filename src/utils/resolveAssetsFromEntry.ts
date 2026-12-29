import { AssetsMap, fillAssetsMap, FullAssetsMap } from '../AssetsMap';
import type { AppEntry, JSExportType } from '../Def';
import { baseDebugger as debug } from './Debugger';
import { ScriptNode } from '../node/';

import { fetchWithTimeoutAndRetry } from '../utils/fetchWithTimeoutAndRetry';
import { parseUri } from '../utils/navigateToUrl';
import { buildAssetNodes, buildDocumentAssetNodes, type ResolvedAssets } from './assets';

type Versionable<T, V> = T & { version: V };

const FETCH_ENTRY_TIMEOUT = 5000;

export async function resolveAssetsFromEntry(entry: AppEntry): Promise<ResolvedAssets> {
    debug('Call resolveAssetsFromEntry(%O).', entry);

    // The entry of the caller is not modified.
    const url = entry.url.trim();

    let entryPathname: string;
    let entryHref: string;

    try {
        // Based on location.href is not so reasonable, as it always changes.
        // The entry.url is expected to be absolute.
        const { pathname, href } = new URL(url, location.href);
        entryPathname = pathname.toLowerCase();
        entryHref = href;
    } catch (e) {
        console.warn('Parse entry as URL failed: ', e);

        const { pathname, href } = parseUri(url);
        entryPathname = pathname.toLowerCase();
        entryHref = href;
    }

    if ((!entry.type && entryPathname.endsWith('.js')) || entry.type === 'js') {
        debug('Treat %s as a non-module JS entry.', entry);
        return {
            format: 'js',
            styles: [],
            scripts: [
                new ScriptNode({
                    src: entryHref,
                }),
            ],
        };
    }

    if ((!entry.type && entryPathname.endsWith('.mjs')) || entry.type === 'mjs') {
        debug('Treat %s as a module JS entry.', entry);
        return {
            format: 'js',
            // Unnecessary to specify: jsExportType: 'esm',
            styles: [],
            scripts: [
                new ScriptNode({
                    src: entryHref,
                    type: 'module',
                }),
            ],
        };
    }

    const entryResponse = await fetchWithTimeoutAndRetry(
        url,
        entry.requestInit,
        entry.timeout ?? FETCH_ENTRY_TIMEOUT,
        entry.retries
    );

    const contentType = (entryResponse.headers.get('Content-Type') || '').toLowerCase();
    const lastModified = entryResponse.headers.get('Last-Modified') ?? undefined;

    switch (true) {
        // JSON entry
        case entry.type === 'json':
        case entryPathname.endsWith('.json'):
        case contentType.includes('application/json'): {
            const exports = (await entryResponse.json()) as
                Versionable<AssetsMap, 1> | Versionable<{ css: string[]; js: string[]; module?: JSExportType }, 2>;

            debug('Detected a JSON entry %s: %O.', entry, exports);

            let fullAssetsMap: FullAssetsMap;

            if (exports.version === 2) {
                fullAssetsMap = fillAssetsMap({
                    module: exports.module || 'umd',
                    initial: {
                        css: exports.css,
                        js: exports.js,
                    },
                    async: {},
                });
            } else {
                fullAssetsMap = fillAssetsMap({
                    module: exports.module,
                    initial: exports.initial,
                    async: exports.async,
                });
            }

            // The urls of the assets are relative to the entry.
            const { scripts, styles } = buildAssetNodes(fullAssetsMap, entryHref);

            return {
                format: 'json',
                lastModified,
                jsExportType: fullAssetsMap.module,
                scripts,
                styles,
            };
        }
        // HTML entry
        case entry.type === 'html':
        case contentType.includes('text/html'):
        case contentType.includes('application/xhtml+xml'):
        case /\.(htm|[sx]?html)$/.test(entryPathname): {
            const htmlStr = await entryResponse.text();
            debug('Detected a HTML entry %s: %s.', entry, htmlStr);

            const doc = document.implementation.createHTMLDocument();
            const documentElement = doc.documentElement;
            documentElement.innerHTML = htmlStr;

            if (debug.enabled) {
                console.debug('<script/> queried:', documentElement.querySelectorAll('script'));
                console.debug('<style/> and <link/> queried:', documentElement.querySelectorAll('link,style'));
            }

            // The nodes are built by assets.ts, like every other entry format.
            const { scripts, styles } = buildDocumentAssetNodes(documentElement, entryHref);

            return {
                format: 'html',
                lastModified,
                headHTML: doc.head.innerHTML,
                bodyHTML: doc.body.innerHTML,
                title: doc.title,
                scripts,
                styles,
            };
        }
        // JS entry
        case contentType.includes('text/javascript'):
        case contentType.includes('application/javascript'):
        case contentType.includes('application/ecmascript'): {
            try {
                // If it's ESM, create a function will throw a SyntaxError.
                Function(await entryResponse.text());
            } catch (err: unknown) {
                if (
                    err instanceof SyntaxError &&
                    [
                        // v8(Chrome, node.js)
                        /Unexpected token 'export'/,
                        /Cannot use import statement outside a module/,
                        /Cannot use 'import.meta' outside a module/,
                        // Safari
                        /Unexpected keyword 'export'/,
                        /Unexpected identifier .+ import call expects exactly one argument/,
                        /import.meta is only valid inside modules/,
                        // Firefox
                        /(import|export) declarations may only appear at top level of a module/,
                        /import.meta may only appear in a module/,
                    ].find(reg => reg.test((err as SyntaxError).message))
                ) {
                    debug('Detected a ESM JavaScript entry: %s.', entry);
                    return {
                        format: 'js',
                        styles: [],
                        scripts: [
                            new ScriptNode({
                                type: 'module',
                                src: entryHref,
                            }),
                        ],
                    };
                }
            }

            debug('Detected a non-ESM JavaScript entry: %s.', entry);
            return {
                format: 'js',
                lastModified,
                styles: [],
                scripts: [
                    new ScriptNode({
                        src: entryHref,
                    }),
                ],
            };
        }
        default:
            throw Error(`Unrecognized entry format: ${url}.`);
    }
}
