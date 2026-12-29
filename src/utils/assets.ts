import type { FullAssetsMap } from '../AssetsMap';
import type { IgnoreAsset, JSExportType } from '../Def';
import { ScriptNode, StyleNode } from '../node';
import { isEsmModule, selectEntryScripts } from './entryScripts';
import { parseIgnoreAsset } from './parseIgnoreAsset';
import { toAbsolutePath } from './url';

export type AssetNodes = {
    scripts: ScriptNode[];
    styles: StyleNode[];
};

/**
 * What an entry resolved to.
 *
 * The format is the discriminant and every branch carries only its own
 * fields, so a caller cannot read `headHTML` off a JSON entry - it switches
 * on the format instead of reading flags and hoping they match.
 */
export type ResolvedAssets =
    | (AssetNodes & {
          format: 'js';
          lastModified?: string;
      })
    | (AssetNodes & {
          format: 'json';
          lastModified?: string;
          jsExportType: JSExportType;
      })
    | (AssetNodes & {
          format: 'html';
          lastModified?: string;
          headHTML: string;
          bodyHTML: string;
          title: string;
      });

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

/**
 * Build the script and style nodes of an HTML document.
 *
 * The document is the entry's own markup, so every node is made against the
 * url of the entry.
 */
export function buildDocumentAssetNodes(documentElement: HTMLElement, baseHref: string): AssetNodes {
    const scripts = Array.from(documentElement.querySelectorAll('script')).map(scriptElement =>
        ScriptNode.fromElement(scriptElement, baseHref)
    );

    const styles = Array.from(documentElement.querySelectorAll('link,style')).map(node => {
        if (node.tagName.toUpperCase() === 'LINK') {
            return StyleNode.fromLinkElement(node as HTMLLinkElement, baseHref);
        }

        return StyleNode.fromStyleElement(node as HTMLStyleElement, baseHref);
    });

    return { scripts, styles };
}
