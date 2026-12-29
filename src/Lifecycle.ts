import { LifecycleFns, LifecycleFn, LifecycleOptions, FixedLifecycleProps } from './Def';
import { AsyncSeriesBailHook, AsyncSeriesHook } from './tapable/index';
import type { AppError } from './AppError';

import { ProtectedEventEmitter } from './utils/ProtectedEventEmitter';
import { EventBus, bridgeHooksToEvents, type HookEventTable } from './utils/EventBus';
import { validateLifecycleFn } from './utils/validateLifecycleFn';
import { promiseIgnoreCatch } from './utils/promiseIgnoreCatch';
import { asyncSequence } from './utils/asyncSequence';
import { toArray } from './utils/toArray';
import { freezeProjection } from './utils/freezeProjection';

/**
 * Return this from a lifecycle bail hook (bootstrap/mount/unmount/update) to
 * take over the stage and skip the default lifecycle functions. Returning any
 * other non-undefined value keeps the historical lenient behaviour.
 */
export const SKIP_DEFAULT_LIFECYCLE: unique symbol = Symbol('haploid.skipDefaultLifecycle');

export interface LifecycleHistory {
    name: string;
    status: 'pending' | 'success' | 'failed';
}

export interface LifecycleEvent {
    beforebootstrap: void;
    afterbootstrap: void;
    bootstraperror: AppError;

    beforemount: void;
    aftermount: void;
    mounterror: AppError;

    beforeunmount: void;
    afterunmount: void;
    unmounterror: AppError;

    beforeupdate: void;
    afterupdate: void;
    updateerror: AppError;
}

export type LifecycleHooks<CustomProps> = {
    beforebootstrap: AsyncSeriesHook<void>;
    afterbootstrap: AsyncSeriesHook<void>;
    bootstraperror: AsyncSeriesHook<AppError>;

    beforemount: AsyncSeriesHook<void>;
    aftermount: AsyncSeriesHook<void>;
    mounterror: AsyncSeriesHook<AppError>;

    beforeunmount: AsyncSeriesHook<void>;
    afterunmount: AsyncSeriesHook<void>;
    unmounterror: AsyncSeriesHook<AppError>;

    beforeupdate: AsyncSeriesHook<{ props: CustomProps }>;
    afterupdate: AsyncSeriesHook<{ props: CustomProps }>;
    updateerror: AsyncSeriesHook<AppError & { props: CustomProps }>;

    bootstrap: AsyncSeriesBailHook<void, unknown>;
    mount: AsyncSeriesBailHook<void, unknown>;
    unmount: AsyncSeriesBailHook<void, unknown>;
    update: AsyncSeriesBailHook<{ props: CustomProps }, unknown>;
};

/**
 * The hooks that are also events, one row per hook.
 */
const LIFECYCLE_HOOK_EVENTS: HookEventTable<LifecycleHooks<unknown>, LifecycleEvent> = {
    beforebootstrap: 'beforebootstrap',
    afterbootstrap: 'afterbootstrap',
    bootstraperror: 'bootstraperror',
    beforemount: 'beforemount',
    aftermount: 'aftermount',
    mounterror: 'mounterror',
    beforeunmount: 'beforeunmount',
    afterunmount: 'afterunmount',
    unmounterror: 'unmounterror',
    beforeupdate: 'beforeupdate',
    afterupdate: 'afterupdate',
    updateerror: 'updateerror',
    bootstrap: null,
    mount: null,
    unmount: null,
    update: null,
};

function createLifecycleHooks<T>(): LifecycleHooks<T> {
    return Object.freeze({
        beforebootstrap: new AsyncSeriesHook<void>(),
        afterbootstrap: new AsyncSeriesHook<void>(),
        bootstraperror: new AsyncSeriesHook<AppError>(['error'], 'bootstraperror'),

        beforemount: new AsyncSeriesHook<void>(),
        aftermount: new AsyncSeriesHook<void>(),
        mounterror: new AsyncSeriesHook<AppError>(['error'], 'mounterror'),

        beforeunmount: new AsyncSeriesHook<void>(),
        afterunmount: new AsyncSeriesHook<void>(),
        unmounterror: new AsyncSeriesHook<AppError>(['error'], 'unmounterror'),

        beforeupdate: new AsyncSeriesHook<{ props: T }>(['params'], 'beforeupdate'),
        afterupdate: new AsyncSeriesHook<{ props: T }>(['params'], 'afterupdate'),
        updateerror: new AsyncSeriesHook<AppError & { props: T }>(['error'], 'updateerror'),

        bootstrap: new AsyncSeriesBailHook<void, unknown>(),
        mount: new AsyncSeriesBailHook<void, unknown>(),
        unmount: new AsyncSeriesBailHook<void, unknown>(),
        update: new AsyncSeriesBailHook<{ props: T }, unknown>(['params'], 'update'),
    });
}

export interface LifecycleAPI<CustomProps> {
    hooks: LifecycleHooks<CustomProps>;
    get customProps(): CustomProps;
    get history(): readonly LifecycleHistory[];
    /**
     * Whether the app has been mounted at least once, no matter how many
     * times it has been unmounted since.
     *
     * This is the single source of truth for "has this app ever been
     * mounted?" - the keep-alive plugins and the app itself must not keep
     * their own copies of the answer.
     */
    get hasEverMounted(): boolean;
    /**
     * Whether a mount is still outstanding, i.e. a mount has been recorded
     * and no successful unmount happened after it.
     *
     * An app that is suspended (keep-alive) still holds an outstanding
     * mount, so unloading it must unmount for real.
     */
    get needsUnmount(): boolean;
    readonly fns: {
        call: (
            fnName: keyof LifecycleFns<CustomProps>,
            arg: CustomProps,
            options?: {
                /**
                 * Allow the lifecycle function to be absent instead of throwing.
                 */
                allowUndefined?: boolean;
                /**
                 * Called before each lifecycle function runs.
                 */
                onEach?: (index: number, total: number) => void;
            }
        ) => ReturnType<LifecycleFn<CustomProps>>;
        get raw(): LifecycleFns<CustomProps> | null;
    };
    readonly on: <T extends keyof LifecycleEvent>(
        event: T,
        listener: (event: LifecycleEvent[T]) => unknown,
        context?: unknown
    ) => this;
    readonly once: <T extends keyof LifecycleEvent>(
        event: T,
        listener: (event: LifecycleEvent[T]) => unknown,
        context?: unknown
    ) => this;
    readonly off: <T extends keyof LifecycleEvent>(
        event: T,
        listener: (event: LifecycleEvent[T]) => unknown,
        context?: unknown
    ) => this;
}

export class Lifecycle<CustomProps> extends EventBus<LifecycleEvent> implements ProtectedEventEmitter<LifecycleEvent> {
    #fns: LifecycleFns<CustomProps> | null = null;
    readonly #options: LifecycleOptions<CustomProps>;

    #apiInstance: LifecycleAPI<CustomProps> | null = null;

    readonly #fixedProps: FixedLifecycleProps;

    readonly #history: LifecycleHistory[] = [];

    #hasEverMounted = false;

    declare public readonly hooks: LifecycleHooks<CustomProps>;

    constructor(options: LifecycleOptions<CustomProps>) {
        super();
        this.#options = options;
        this.#fixedProps = {
            name: options.name,
        };

        Object.defineProperty(this, 'hooks', {
            value: createLifecycleHooks<CustomProps>(),
            enumerable: false,
            writable: false,
            configurable: false,
        });

        bridgeHooksToEvents(
            this.hooks,
            (event, payload): void => {
                this.emit(event, payload);
            },
            String(this),
            LIFECYCLE_HOOK_EVENTS
        );
    }

    protected get debugName(): string {
        return `lifecycle:${this.name}`;
    }

    public get customProps(): CustomProps {
        const cp = this.#options.customProps ?? ({} as CustomProps);

        if ('function' === typeof cp) {
            return (cp as (name: string, loc: Location) => CustomProps).call(null, this.name, window.location);
        }

        return cp;
    }

    public get options(): LifecycleOptions<CustomProps> {
        return this.#options;
    }

    public get name(): string {
        return this.#options.name;
    }

    public get [Symbol.toStringTag](): string {
        return 'Lifecycle';
    }

    public override toString(): string {
        return `${this[Symbol.toStringTag]}(${this.name})`;
    }

    public setFns(fns: LifecycleFns<CustomProps>): void {
        validateLifecycleFn(fns);
        this.#fns = fns;
    }

    public get fns(): LifecycleFns<CustomProps> | null {
        return this.#fns;
    }

    /**
     * Whether the app has been mounted at least once.
     */
    public get hasEverMounted(): boolean {
        return this.#hasEverMounted;
    }

    /**
     * Whether a mount is still outstanding, i.e. a mount has been recorded
     * and no successful unmount happened after it.
     */
    public get needsUnmount(): boolean {
        for (let i = this.#history.length - 1; i >= 0; --i) {
            const item = this.#history[i];

            if (item.name === 'unmount' && item.status === 'success') {
                return false;
            }

            if (item.name === 'mount') {
                return true;
            }
        }

        return false;
    }

    public updateFixedProps(fixedProps: Omit<FixedLifecycleProps, 'name'>): void {
        Object.assign(this.#fixedProps, fixedProps);
    }

    public get api(): LifecycleAPI<CustomProps> {
        this.#apiInstance ??= freezeProjection<LifecycleAPI<CustomProps>>({
            hooks: (): LifecycleHooks<CustomProps> => this.hooks,
            customProps: (): CustomProps => this.customProps,
            history: (): readonly LifecycleHistory[] => this.#snapshotHistory(),
            hasEverMounted: (): boolean => this.hasEverMounted,
            needsUnmount: (): boolean => this.needsUnmount,
            fns: (): LifecycleAPI<CustomProps>['fns'] => this.#projectedFns(),
            on:
                (): LifecycleAPI<CustomProps>['on'] =>
                (...args): LifecycleAPI<CustomProps> => {
                    this.on(...args);
                    return this.api;
                },
            once:
                (): LifecycleAPI<CustomProps>['once'] =>
                (...args): LifecycleAPI<CustomProps> => {
                    this.once(...args);
                    return this.api;
                },
            off:
                (): LifecycleAPI<CustomProps>['off'] =>
                (...args): LifecycleAPI<CustomProps> => {
                    this.off(...args);
                    return this.api;
                },
        });

        return this.#apiInstance;
    }

    #snapshotHistory(): readonly LifecycleHistory[] {
        return this.#history.map(item => ({ ...item }));
    }

    #fnsInstance: LifecycleAPI<CustomProps>['fns'] | null = null;

    #projectedFns(): LifecycleAPI<CustomProps>['fns'] {
        // The getter below runs on the literal, so it cannot capture `this`.
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const lifecycle = this;

        this.#fnsInstance ??= Object.freeze({
            call: (
                fnName: keyof LifecycleFns<CustomProps>,
                arg: CustomProps,
                options?: {
                    allowUndefined?: boolean;
                    onEach?: (index: number, total: number) => void;
                }
            ): Promise<void> => {
                return lifecycle.#callLifecycleFn(fnName, arg, options);
            },
            get raw(): LifecycleFns<CustomProps> | null {
                return lifecycle.#fns;
            },
        });

        return this.#fnsInstance;
    }

    public async bootstrap(): Promise<void> {
        this.debug('Call bootstrap().');

        await promiseIgnoreCatch(this.hooks.beforebootstrap.promise());

        try {
            if ('undefined' === typeof (await this.hooks.bootstrap.promise())) {
                await this.#callLifecycleFn('bootstrap', this.customProps, { allowUndefined: true });
            }
        } catch (error: unknown) {
            await promiseIgnoreCatch(this.hooks.bootstraperror.promise(error as AppError));
            throw error;
        }

        await promiseIgnoreCatch(this.hooks.afterbootstrap.promise());
    }

    public async mount(): Promise<void> {
        this.debug('Call mount().');
        await promiseIgnoreCatch(this.hooks.beforemount.promise());

        try {
            if ('undefined' === typeof (await this.hooks.mount.promise())) {
                await this.#callLifecycleFn('mount', this.customProps);
            }

            // The mount stage succeeded, no matter whether the default
            // lifecycle fns ran or a bail hook took the stage over.
            this.#hasEverMounted = true;
        } catch (error: unknown) {
            await promiseIgnoreCatch(this.hooks.mounterror.promise(error as AppError));
            throw error;
        }

        await promiseIgnoreCatch(this.hooks.aftermount.promise());
    }

    public async unmount(): Promise<void> {
        this.debug('Call unmount().');
        await promiseIgnoreCatch(this.hooks.beforeunmount.promise());

        try {
            if ('undefined' === typeof (await this.hooks.unmount.promise())) {
                await this.#callLifecycleFn('unmount', this.customProps);
            }
        } catch (error: unknown) {
            await promiseIgnoreCatch(this.hooks.unmounterror.promise(error as AppError));
            throw error;
        }

        await promiseIgnoreCatch(this.hooks.afterunmount.promise());
    }

    public async update(customProps: CustomProps): Promise<void> {
        this.debug('Call update(%O).', customProps);

        await promiseIgnoreCatch(this.hooks.beforeupdate.promise({ props: customProps }));

        try {
            if ('undefined' === typeof (await this.hooks.update.promise({ props: customProps }))) {
                await this.#callLifecycleFn('update', {
                    ...this.customProps,
                    ...customProps,
                });
            }
        } catch (error: unknown) {
            const err = error as AppError & { props: CustomProps };
            Reflect.defineProperty(err, 'props', {
                value: customProps,
            });
            await promiseIgnoreCatch(this.hooks.updateerror.promise(err));
            throw error;
        }

        await promiseIgnoreCatch(this.hooks.afterupdate.promise({ props: customProps }));
    }

    /**
     * Clear all states.
     * @returns Promise<void>
     */
    public clear(): Promise<unknown> | unknown {
        this.debug('Call clear().');
        this.#fns = null;
        this.removeAllEventListeners();
        return;
    }

    #callLifecycleFn(
        name: keyof LifecycleFns<CustomProps>,
        arg: CustomProps,
        options: { allowUndefined?: boolean; onEach?: (index: number, total: number) => void } = {}
    ): Promise<void> {
        if (!this.#fns) {
            return Promise.reject(Error(`Lifecycle fns of ${this} has not been loaded yet.`));
        }

        const fns = toArray(this.#fns[name]).filter((fn): fn is LifecycleFn<CustomProps> => !!fn);

        if (!options.allowUndefined && fns.length === 0) {
            throw Error(`${this} has no ${name} lifecycle function.`);
        }

        const record: LifecycleHistory = { name, status: 'pending' };
        this.#history.push(record);

        return asyncSequence(
            fns,
            [
                {
                    ...arg,
                    ...this.#fixedProps,
                },
            ],
            null,
            (index: number) => {
                if (options.onEach) options.onEach(index, fns.length);
            }
        ).then(
            () => {
                record.status = 'success';
            },
            (err: Error) => {
                record.status = 'failed';
                throw err;
            }
        );
    }
}
