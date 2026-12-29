import type { FullAssetsMap } from '../AssetsMap';
import type { IgnoreAsset } from '../Def';
import { ScriptNode, StyleNode } from '../node';
import { isEsmModule, selectEntryScripts } from './entryScripts';
import { parseIgnoreAsset } from './parseIgnoreAsset';
import { toAbsolutePath } from './url';

export type AssetNodes = {
    scripts: ScriptNode[];
    styles: StyleNode[];
};

/**
 * Build the script and style nodes of an assets map.
 *
 * This is the one place that knows how an assets map becomes nodes: which
 * scripts are entry scripts, which script type an ESM assets map needs and
 * how the urls are made absolute.
 *
 * @param assetsMap The assets map to build.
 * @param baseHref The base of the relative urls. Defaults to the url of the
 * host page.
 */
export function buildAssetNodes(assetsMap: FullAssetsMap, baseHref?: string): AssetNodes {
    const isModule = isEsmModule(assetsMap.module) ? 'module' : undefined;

    const scripts = selectEntryScripts(assetsMap.initial.js, assetsMap.module).map(
        js =>
            new ScriptNode({
                type: isModule,
                src: toAbsolutePath(js, baseHref),
            })
    );

    const styles = assetsMap.initial.css.map(
        css =>
            new StyleNode({
                href: toAbsolutePath(css, baseHref),
            })
    );

    return { scripts, styles };
}

/**
 * Drop the assets that the app asked to ignore.
 *
 * The rule is the same wherever the assets come from: an assets map, a JSON
 * entry or the scripts of an HTML entry.
 */
export function filterIgnoredAssets(nodes: AssetNodes, ignoreAsset?: IgnoreAsset): AssetNodes {
    const ignore = parseIgnoreAsset(ignoreAsset);

    return {
        scripts: nodes.scripts.filter(script => (script.src ? !ignore(script.src) : true)),
        styles: nodes.styles.filter(style => (style.href ? !ignore(style.href) : true)),
    };
}
