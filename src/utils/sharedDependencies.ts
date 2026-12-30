import { nativeWindow } from '../chrome/utils';
import { ensureGlobalMap } from './ensureGlobalMap';
import { registerGlobalPatch } from './globalPatches';

/**
 * A dependency several apps share, declared by the host.
 *
 * The script is loaded once - however many apps, containers or bundles ask
 * for it - and the global it exposes is what the apps get.
 */
export type SharedDependency = {
    /**
     * The url of the script that provides the dependency.
     */
    src: string;
    /**
     * The global the script exposes once loaded, e.g. "React".
     */
    global: string;
};

/**
 * Whether a value is a shared dependency rather than the dependency itself.
 */
export function isSharedDependency(value: unknown): value is SharedDependency {
    if ('object' !== typeof value || null === value) {
        return false;
    }

    const dependency = value as SharedDependency;

    return 'string' === typeof dependency.src && 'string' === typeof dependency.global;
}

/**
 * The loads, by url: one fetch and evaluation per url, however many apps ask.
 */
function loadedScripts(): Map<string, Promise<void>> {
    return ensureGlobalMap<string, Promise<void>>('__HAPLOID_GLOBAL_MAP_SHARED_DEPENDENCIES__');
}

function loadScript(src: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.async = true;

        script.addEventListener('load', () => resolve(), { once: true });
        script.addEventListener('error', () => reject(Error(`Cannot load the shared dependency ${src}.`)), {
            once: true,
        });

        document.head.appendChild(script);

        // The script element is a change on the host: record it.
        registerGlobalPatch({
            id: `shared-dependency:${src}`,
            install: (): void => {
                // Already appended above.
            },
            restore: (): void => {
                script.remove();
            },
        });
    });
}

/**
 * Load a shared dependency once.
 *
 * The load is shared across apps, containers and bundles of haploid, so a
 * vendor library is fetched and evaluated a single time.
 */
export function loadSharedDependency(dependency: SharedDependency): Promise<unknown> {
    const loaded = loadedScripts();
    let load = loaded.get(dependency.src);

    if (!load) {
        load = loadScript(dependency.src);
        loaded.set(dependency.src, load);
    }

    return load.then(() => {
        const value = Reflect.get(nativeWindow, dependency.global);

        if ('undefined' === typeof value) {
            throw Error(`The shared dependency ${dependency.src} did not expose ${dependency.global}.`);
        }

        return value;
    });
}

/**
 * Resolve the externals of an app.
 *
 * A plain value is the dependency itself (the host already has it); a shared
 * dependency is loaded once and read from the global it exposes.
 */
export async function resolveExternals(externals?: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!externals) {
        return {};
    }

    const entries = await Promise.all(
        Object.entries(externals).map(async ([key, value]): Promise<[string, unknown]> => {
            return [key, isSharedDependency(value) ? await loadSharedDependency(value) : value];
        })
    );

    return Object.fromEntries(entries);
}
