import { Transformable, normalizeTransformable } from '../utils/Transformable';
import { parseIgnoreAsset } from '../utils/parseIgnoreAsset';
import { toAbsolutePath } from '../utils/url';
import { isEsmModule, selectEntryScripts } from '../utils/entryScripts';

import { AssetsMap, fillAssetsMap } from '../AssetsMap';
import { ScriptNode, StyleNode } from '../node/';
import type { AppPlugin } from '../Plugin';
import type { JSExportType } from '../Def';

declare module '../Def' {
    interface AppPluginOptions {
        /** Assets of CSS and JS. */
        assetsMap?: Transformable<AssetsMap>;
        /** Ignore &lt;script&gt; or &lt;link&gt; mactched from entry. */
        ignoreAsset?: IgnoreAsset;
    }
}

const PLUGIN_NAME = 'LoadFromAssetsMapPlugin';

export function createLoadFromAssetsMapPlugin<AdditionalOptions, CustomProps>(): AppPlugin<
    AdditionalOptions,
    CustomProps
> {
    return ({ app, debug }) => {
        const { options } = app;

        if (!('assetsMap' in options)) {
            // Not consumed by this plugin.
            return;
        }

        debug('From assetsMap: %O.', options.assetsMap);

        async function loadFromAssetsMap(): Promise<{
            scripts: ScriptNode[];
            styles: StyleNode[];
            jsExportType?: JSExportType;
        }> {
            if (!options.assetsMap) {
                throw Error(`"assetsMap" cannot be ${String(options.assetsMap)}.`);
            }

            const ignoreAsset = parseIgnoreAsset(options.ignoreAsset);
            const fullAssetsMap = fillAssetsMap(await normalizeTransformable<AssetsMap>(options.assetsMap));

            const cssAssets = fullAssetsMap.initial.css;
            const jsAssets = fullAssetsMap.initial.js;

            const scripts: ScriptNode[] = [];

            const styles: StyleNode[] = cssAssets.map(css => new StyleNode({ href: css }));

            for (const js of selectEntryScripts(jsAssets, fullAssetsMap.module)) {
                // ESM keeps only the last script; classic keeps all.
                scripts.push(
                    new ScriptNode({
                        type: isEsmModule(fullAssetsMap.module) ? 'module' : undefined,
                        src: toAbsolutePath(js),
                    })
                );
            }

            return {
                jsExportType: fullAssetsMap.module,
                scripts: scripts.filter(s => (s.src ? !ignoreAsset(s.src) : true)),
                styles: styles.filter(s => (s.href ? !ignoreAsset(s.href) : true)),
            };
        }

        app.hooks.resolveAssets.tapPromise(PLUGIN_NAME, () => {
            return loadFromAssetsMap();
        });
    };
}
