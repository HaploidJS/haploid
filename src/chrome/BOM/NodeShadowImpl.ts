import { Debugger } from '../../utils/Debugger';
import type { NodeShadow } from './interfaces';

export abstract class NodeShadowImpl<T extends object> extends Debugger implements NodeShadow<T> {
    readonly #shadow: Record<PropertyKey, unknown>;

    constructor(shadow: Record<PropertyKey, unknown>) {
        super();
        this.#shadow = shadow;
    }

    public abstract get node(): T;

    public get shadow(): Readonly<Record<PropertyKey, unknown>> {
        return this.#shadow;
    }

    public applyEnvironment(env: Record<PropertyKey, unknown>): PropertyKey[] {
        const node = this.node;
        const applied: PropertyKey[] = [];

        for (const key of Reflect.ownKeys(env)) {
            const descriptor = Reflect.getOwnPropertyDescriptor(env, key);

            if (!descriptor?.enumerable || Reflect.has(node, key)) {
                continue;
            }

            try {
                Object.defineProperty(node, key, descriptor);
                applied.push(key);
            } catch (error) {
                console.warn(`Save ${String(key)} in node failed: `, error);
            }
        }

        return applied;
    }

    public revertEnvironment(keys: readonly PropertyKey[]): void {
        const node = this.node;

        for (const key of keys) {
            if (!Reflect.deleteProperty(node, key)) {
                console.warn(`Failed to delete ${String(key)} from node.`);
            }
        }
    }

    public abstract onDestroy(): void;
    public abstract onLoad(): void;
    public abstract onLoading(): void;
}
