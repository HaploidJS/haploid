import type { AppPlugin } from './Plugin';

import { createRetryLoadingSourceCodePlugin } from './plugins/RetryLoadingSourceCodePlugin';
import { createIgnoreUnmountFailurePlugin } from './plugins/IgnoreUnmountFailurePlugin';
import { createLoadFromAssetsMapPlugin } from './plugins/LoadFromAssetsMapPlugin';
import { createLoadFromEntryPlugin } from './plugins/LoadFromEntryPlugin';
import { createAttachDOMPlugin } from './plugins/AttachDOMPlugin';
import { createSafeModePlugin } from './plugins/SafeModePlugin';
import { createPreloadPlugin } from './plugins/PreloadPlugin';

/**
 * The built-in plugins every container registers.
 *
 * This is the single source of truth for that list: Container consumes it and
 * the package entry only imports this module for its side effects (module
 * augmentation plus bundle reachability).
 *
 * ⚠️ The order is a contract, not an accident: the plugins tap bail hooks, so
 * the first one that answers wins. `LoadFromAssetsMapPlugin` before
 * `LoadFromEntryPlugin` is what makes "an app with both an assetsMap and an
 * entry uses the assetsMap" true (ADR-0014). Container prepends the user
 * plugins, so a user plugin tapping the same hook outranks both.
 */
export function createInternalPlugins<AdditionalOptions, CustomProps>(
    root: Element | string
): Array<[name: string, pluginFn: AppPlugin<AdditionalOptions, CustomProps>]> {
    return [
        ['LoadFromAssetsMapPlugin', createLoadFromAssetsMapPlugin<AdditionalOptions, CustomProps>()],
        ['LoadFromEntryPlugin', createLoadFromEntryPlugin<AdditionalOptions, CustomProps>()],
        ['PreloadPlugin', createPreloadPlugin<AdditionalOptions, CustomProps>()],
        ['IgnoreUnmountFailurePlugin', createIgnoreUnmountFailurePlugin<AdditionalOptions, CustomProps>()],
        ['RetryLoadingSourceCodePlugin', createRetryLoadingSourceCodePlugin<AdditionalOptions, CustomProps>()],
        ['AttachDOMPlugin', createAttachDOMPlugin<AdditionalOptions, CustomProps>(root)],
        ['SafeModePlugin', createSafeModePlugin<AdditionalOptions, CustomProps>()],
    ];
}
