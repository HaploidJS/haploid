import type { AsyncSeriesBailHook } from '../../tapable/index';
import type { DocumentOptions, WindowOptions } from '../../Def';

export interface NodeShadow<T extends object> {
    get node(): T;
    /**
     * Read-only view of the shadowing environment.
     */
    get shadow(): Readonly<Record<PropertyKey, unknown>>;
    /**
     * Define the enumerable entries of `env` onto the node, skipping keys that
     * already exist there. Returns the keys that were actually applied.
     */
    applyEnvironment(env: Record<PropertyKey, unknown>): PropertyKey[];
    /**
     * Remove previously applied keys from the node.
     */
    revertEnvironment(keys: readonly PropertyKey[]): void;
    onLoading(): void;
    onLoad(): void;
    onDestroy(): void;
}

export type DocumentNodeHooks = {
    scriptappended: AsyncSeriesBailHook<HTMLScriptElement, void>;
    linkappended: AsyncSeriesBailHook<HTMLLinkElement, void>;
};

export interface DocumentShadow extends NodeShadow<Document> {
    hooks: DocumentNodeHooks;
    get htmlElement(): HTMLElement;
    get bodyElement(): HTMLElement;
    get headElement(): HTMLElement;
    get titleElement(): HTMLElement;
    createPseudoScriptElement(): HTMLScriptElement;
    toggleVisibilityState(visibilityState: DocumentVisibilityState): void;
}

export interface WindowShadow extends NodeShadow<Window> {
    get documentShadow(): DocumentShadow;
}

export type { DocumentOptions, WindowOptions };
