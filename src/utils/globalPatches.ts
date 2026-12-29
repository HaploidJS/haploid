import { ensureGlobalMap } from './ensureGlobalMap';

/**
 * The registry of the global patches haploid puts on the host window.
 *
 * Every patch is registered together with the way to undo it, so that
 *
 * - "what does haploid touch on my page?" has an answer;
 * - a patch is always removed the same way it was added.
 *
 * The registry lives in the host-scoped global map, so several bundles of
 * haploid share one registry instead of stepping on each other.
 */
const REGISTRY_KEY = '__HAPLOID_GLOBAL_PATCHES__';

export type GlobalPatch = {
    /**
     * A stable id of the patch, e.g. 'history.pushState'.
     */
    id: string;
    /**
     * The key the patch puts on the host window, if any.
     */
    globalKey?: string;
    /**
     * Whether the patch can be undone.
     *
     * A custom element, once defined, cannot be undefined, so its registration
     * is recorded for the audit but never restored.
     */
    irreversible?: boolean;
    /**
     * Put the patch on the host window.
     */
    install: () => void;
    /**
     * Put the host window back the way it was. Never called for an
     * irreversible patch.
     */
    restore: () => void;
};

function registry(): Map<string, GlobalPatch> {
    return ensureGlobalMap<string, GlobalPatch>(REGISTRY_KEY);
}

/**
 * Register a patch and install it.
 *
 * A patch that is already registered under the same id is restored first:
 * the newest registration owns the host.
 */
export function registerGlobalPatch(patch: GlobalPatch): void {
    const map = registry();
    const existing = map.get(patch.id);

    if (existing) {
        existing.restore();
    }

    map.set(patch.id, patch);
    patch.install();
}

/**
 * Restore a patch and forget it. Does nothing when the patch is unknown.
 */
export function restoreGlobalPatch(id: string): void {
    const map = registry();
    const patch = map.get(id);

    if (!patch) {
        return;
    }

    if (!patch.irreversible) {
        patch.restore();
    }

    map.delete(id);
}

/**
 * Restore every registered patch, newest first.
 *
 * The newest patch is undone first because it was installed on top of the
 * older ones.
 */
export function restoreAllGlobalPatches(): void {
    const map = registry();
    const patches = [...map.values()].reverse();

    for (const patch of patches) {
        if (!patch.irreversible) {
            patch.restore();
        }
    }

    map.clear();
}

/**
 * The ids of the patches that are currently installed.
 */
export function getGlobalPatchIds(): string[] {
    return [...registry().keys()];
}

/**
 * The keys the installed patches put on the host window.
 */
export function getGlobalPatchKeys(): string[] {
    return [...registry().values()].map(patch => patch.globalKey).filter((key): key is string => !!key);
}
