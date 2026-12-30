import { hasOwn } from '../../utils/hasOwn';
import { nativeWindow } from '../utils';
import { Debugger } from '../../utils/Debugger';
import { registerGlobalPatch, restoreGlobalPatch } from '../../utils/globalPatches';

export interface NestedContext {
    eval: <T = unknown>(code: string) => T;
}

function findAvaliableKey(prefix: string): string {
    let gindex = 0;
    do {
        gindex += 1;
    } while (hasOwn(nativeWindow, `${prefix}${gindex}`));

    return `${prefix}${gindex}`;
}

/**
 * Release a key of the host window: the key stays, but it no longer holds
 * on to whatever it used to expose.
 */
function releaseKey(key: string): void {
    Reflect.defineProperty(nativeWindow, key, {
        value: undefined,
        writable: true,
        enumerable: false,
        configurable: true,
    });
}

export class ScopedEvaluator extends Debugger {
    readonly #baseEnv: Record<string, unknown>;
    #env: Record<string, unknown>;
    readonly #strict: boolean;

    readonly #ENV_KEY: string = findAvaliableKey('__HAPLOID_EVAL_ENV__$');
    readonly #CTX_KEY: string = findAvaliableKey('__HAPLOID_EVAL_CTX__$');

    constructor(options: { env?: Record<string, unknown>; useStrict?: boolean; global?: Window }) {
        super();
        this.#env = this.#baseEnv = options.env ?? {};
        this.#strict = options.useStrict === undefined || Boolean(options.useStrict);

        // The two keys are registered as global patches, so that they are
        // installed and released together with the app that owns them.
        registerGlobalPatch({
            id: this.#ENV_KEY,
            globalKey: this.#ENV_KEY,
            install: (): void => {
                Reflect.defineProperty(nativeWindow, this.#ENV_KEY, {
                    get: () => {
                        return this.#env;
                    },
                    enumerable: false,
                    configurable: true,
                });
            },
            restore: (): void => {
                releaseKey(this.#ENV_KEY);
            },
        });

        registerGlobalPatch({
            id: this.#CTX_KEY,
            globalKey: this.#CTX_KEY,
            install: (): void => {
                Reflect.defineProperty(nativeWindow, this.#CTX_KEY, {
                    get: () => {
                        return options.global;
                    },
                    enumerable: false,
                    configurable: true,
                });
            },
            restore: (): void => {
                releaseKey(this.#CTX_KEY);
            },
        });
    }

    /**
     * Release the global keys of this evaluator.
     *
     * The keys stay on the host window - so that a later evaluator does not
     * reuse them while an old evaluation may still be in flight - but they
     * no longer hold on to the env and the shadow window of this app.
     */
    public dispose(): void {
        restoreGlobalPatch(this.#ENV_KEY);
        restoreGlobalPatch(this.#CTX_KEY);
    }

    public get envKey(): string {
        return this.#ENV_KEY;
    }

    public get ctxKey(): string {
        return this.#CTX_KEY;
    }

    public get isStrict(): boolean {
        return this.#strict;
    }

    public get env(): Record<string, unknown> {
        return this.#env;
    }

    protected override get debugName(): string {
        return 'chrome:ScopedEvaluator';
    }

    public patchEnv(env?: Record<string, unknown>): string[] {
        this.#env = { ...this.#baseEnv, ...env };
        const envKeys = Object.keys(this.#env);

        const envNames = envKeys.filter(name => {
            if (/^[$_a-z][$_a-z0-9]*$/i.test(name)) return true;
            console.warn(`"${name}" is not a legal env variable name.`);
            return false;
        });

        return envNames;
    }

    public evaluate(code: string, env?: Record<string, unknown>): void {
        this.evaluateReturning(code, env);
    }

    /**
     * Evaluate the code and return what it returns.
     *
     * A module transformed into a classic script ends with a `return` that
     * carries its exports.
     */
    public evaluateReturning<T = unknown>(code: string, env?: Record<string, unknown>): T {
        const envNames = this.patchEnv(env);

        const evalString = `
;(function(${envNames.join(', ')}) {
    ${this.#strict ? '"use strict";' : ''}
    ${code}
}).call(window.${this.#CTX_KEY}, ${envNames.map(key => `window.${this.#ENV_KEY}.${key}`).join(', ')})`;

        this.debug('evalString=%s.', evalString);

        return (0, eval)(evalString) as T;
    }
}
