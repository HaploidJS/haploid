import type { JSExportType } from '../Def';

/**
 * ESM applications keep only the last script as their entry; classic
 * applications keep all of them. Single source of truth for that rule, shared
 * by JSON entries and assets maps.
 */
export function isEsmModule(module?: JSExportType): boolean {
    return module === 'esm' || module === 'module';
}

export function selectEntryScripts(jsAssets: string[], module?: JSExportType): string[] {
    return isEsmModule(module) ? jsAssets.slice(-1) : jsAssets;
}
