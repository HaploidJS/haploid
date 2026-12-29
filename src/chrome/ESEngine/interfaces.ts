import type { ScriptNode } from '../../node/';

/**
 * An engine that evaluates the scripts of one app.
 *
 * The contract is about *where* a script runs: an implementation either
 * evaluates it in its own realm, or rejects. A sandbox engine must never fall
 * back to the host realm, because that is the isolation it exists for.
 */
export interface ESEngine {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    execScript: <T = any>(
        script: ScriptNode,
        options?: {
            env?: Record<string, unknown>;
            scriptElement?: HTMLScriptElement;
        }
    ) => Promise<T> | void;
    onDestroy: () => void;
}
