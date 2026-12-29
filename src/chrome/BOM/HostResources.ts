/**
 * The resources an app still holds on the host window.
 *
 * A patch registers what it holds and how to release it; `releaseAll` walks
 * the registry. One registry instead of one array per resource kind, so
 * "what does this app still own on the host?" has one answer, and a release
 * that throws does not block the others.
 */
export class HostResources {
    readonly #entries = new Map<unknown, () => void>();

    /**
     * Hold on to a resource until it is forgotten or released.
     */
    public track<T>(value: T, release: (value: T) => void): void {
        this.#entries.set(value, () => {
            release(value);
        });
    }

    /**
     * Stop tracking a resource without releasing it - it finished on its own.
     */
    public forget(value: unknown): void {
        this.#entries.delete(value);
    }

    /**
     * Release every tracked resource.
     */
    public releaseAll(): void {
        const entries = [...this.#entries.values()];
        this.#entries.clear();

        for (const entry of entries) {
            try {
                entry();
            } catch {
                // A resource that refuses to be released must not block the rest.
            }
        }
    }

    public get size(): number {
        return this.#entries.size;
    }
}
