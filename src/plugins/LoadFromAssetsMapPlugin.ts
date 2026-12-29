import { Transformable, normalizeTransformable } from '../utils/Transformable';
import { buildAssetNodes, filterIgnoredAssets } from '../utils/assets';

import { fillAssetsMap, type AssetsMap } from '../AssetsMap';
import type { ScriptNode, StyleNode } from '../node';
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

            const fullAssetsMap = fillAssetsMap(await normalizeTransformable<AssetsMap>(options.assetsMap));

            // The urls of a host-provided assets map are relative to the host
            // page; the base is the url of the entry when there is one.
            const { scripts, styles } = filterIgnoredAssets(buildAssetNodes(fullAssetsMap), options.ignoreAsset);

            return {
                jsExportType: fullAssetsMap.module,
                scripts,
                styles,
            };
        }

        app.hooks.resolveAssets.tapPromise(PLUGIN_NAME, () => {
            return loadFromAssetsMap();
        });
    };
}
