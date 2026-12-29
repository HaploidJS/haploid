import { SyncBailHook, AsyncSeriesHook, AsyncSeriesBailHook, AsyncSeriesWaterfallHook } from './tapable/index';
import type { AppOptions, LifecycleFns, AppTimeouts, ChromeOptions, OptionsFromResolving } from './Def';
import { AppError } from './AppError';
import { decideAfterWait, assertNotInterrupted } from './AppCoordinator';
import { AppDirective } from './AppDirective';
import { firstInFlight, secondInFlight, type InFlightWork } from './InFlightWork';
import { getUniversalAppLoadAtomic } from './load-atomic';
import { Lifecycle, LifecycleAPI } from './Lifecycle';
import { ScriptNode, StyleNode } from './node/';
import { DEFAULE_TIMEOUTS } from './constant';
import { Chrome } from './chrome/Chrome';
import { Atomic } from './Atomic';

import { ProtectedEventEmitter } from './utils/ProtectedEventEmitter';
import { EventBus, bridgeHooksToEvents, type HookEventTable } from './utils/EventBus';
import { promiseIgnoreCatch } from './utils/promiseIgnoreCatch';
import { normalizeTransformable } from './utils/Transformable';
import { reasonableTime } from './utils/reasonableTime';
import { freezeProjection } from './utils/freezeProjection';

export interface AppEvent {
    statechange: { prevState: AppState; nextState: AppState };

    beforeload: void;
    afterload: void;
    loaderror: AppError;

    beforestart: void;
    afterstart: void;
    starterror: AppError;

    beforestop: void;
    afterstop: void;
    stoperror: AppError;

    beforeupdate: void;
    afterupdate: void;
    updateerror: AppError;

    beforeunload: void;
    afterunload: void;
}

// respect to single-spa
export enum AppState {
    NOT_LOADED = 'NOT_LOADED',
    LOADING_SOURCE_CODE = 'LOADING_SOURCE_CODE',
    NOT_BOOTSTRAPPED = 'NOT_BOOTSTRAPPED',
    BOOTSTRAPPING = 'BOOTSTRAPPING',
    NOT_MOUNTED = 'NOT_MOUNTED',
    MOUNTING = 'MOUNTING',
    MOUNTED = 'MOUNTED',
    UPDATING = 'UPDATING',
    UNMOUNTING = 'UNMOUNTING',
    UNLOADING = 'UNLOADING',
    LOAD_ERROR = 'LOAD_ERROR',
    SKIP_BECAUSE_BROKEN = 'SKIP_BECAUSE_BROKEN',
}

export { AppDirective } from './AppDirective';

type processStage = () => Promise<void>;

/**
 * The hooks that are also events, one row per hook.
 *
 * See `bridgeHooksToEvents`: the table is what keeps the hook list and the
 * event list from drifting.
 */
const APP_HOOK_EVENTS: HookEventTable<AppHooks, AppEvent> = {
    encounterUnmountFailure: null,
    encounterLoadingSourceCodeFailure: null,
    waitForLoadingOrBootstrappingWhenStop: null,
    resolveAssets: null,
    resolveEnvVariables: null,
    beforeload: 'beforeload',
    afterload: 'afterload',
    loaderror: 'loaderror',
    beforestart: 'beforestart',
    afterstart: 'afterstart',
    starterror: 'starterror',
    beforestop: 'beforestop',
    afterstop: 'afterstop',
    stoperror: 'stoperror',
    beforeupdate: 'beforeupdate',
    afterupdate: 'afterupdate',
    updateerror: 'updateerror',
    beforeunload: 'beforeunload',
    afterunload: 'afterunload',
};

export type AppHooks = {
    encounterUnmountFailure: SyncBailHook<void, { ignore: boolean } | void>;
    encounterLoadingSourceCodeFailure: SyncBailHook<void, { retry: boolean; count: number } | void>;
    waitForLoadingOrBootstrappingWhenStop: SyncBailHook<void, { wait: boolean } | void>;
    /**
     * Hook that resolve assets, called only when app loading.
     */
    resolveAssets: AsyncSeriesBailHook<
        void,
        | (OptionsFromResolving & {
              scripts: ScriptNode[];
              styles: StyleNode[];
          })
        | void
    >;
    /**
     * Hook that resolve envVariables, called after resolveAssets.
     */
    resolveEnvVariables: AsyncSeriesWaterfallHook<Record<string, unknown>, Record<string, unknown>>;

    // The following will fire events
    beforeload: AsyncSeriesHook<void>;
    afterload: AsyncSeriesHook<void>;
    loaderror: AsyncSeriesHook<AppError>;

    beforestart: AsyncSeriesHook<void>;
    afterstart: AsyncSeriesHook<void>;
    starterror: AsyncSeriesHook<AppError>;

    beforestop: AsyncSeriesHook<void>;
    afterstop: AsyncSeriesHook<void>;
    stoperror: AsyncSeriesHook<AppError>;

    beforeupdate: AsyncSeriesHook<void>;
    afterupdate: AsyncSeriesHook<void>;
    updateerror: AsyncSeriesHook<AppError>;

    beforeunload: AsyncSeriesHook<void>;
    afterunload: AsyncSeriesHook<void>;
};

export interface AppAPI<AdditionalOptions, CustomProps> {
    get hooks(): AppHooks;
    get state(): AppState;
    get appElement(): HTMLElement | null;
    get name(): string;
    get latestDirective(): AppDirective;
    get timeouts(): AppTimeouts;
    readonly load: () => Promise<LifecycleFns<CustomProps>>;
    readonly on: <T extends keyof AppEvent>(
        event: T,
        listener: (event: AppEvent[T]) => unknown,
        context?: unknown
    ) => this;
    readonly once: <T extends keyof AppEvent>(
        event: T,
        listener: (event: AppEvent[T]) => unknown,
        context?: unknown
    ) => this;
    readonly off: <T extends keyof AppEvent>(
        event: T,
        listener: (event: AppEvent[T]) => unknown,
        context?: unknown
    ) => this;
    /**
     * Lifecycle object of this application.
     */
    lifecycle: LifecycleAPI<CustomProps>;
    /**
     * Options of this application.
     */
    options: AppOptions<CustomProps> & AdditionalOptions;
    /**
     * If is already unloaded.
     */
    isUnloaded: boolean;
    /**
     * Update this application with specified props.
     * @param customProps New props to update with.
     */
    update(customProps: CustomProps): Promise<void>;
}

export class App<AdditionalOptions = Record<never, never>, CustomProps = Record<never, never>>
    extends EventBus<AppEvent>
    implements ProtectedEventEmitter<AppEvent>
{
    #internalState: AppState = AppState.NOT_LOADED;

    readonly #work: InFlightWork = {
        starting: null,
        stopping: null,
        updating: null,
        unloading: null,
    };

    readonly #lifecycle: Lifecycle<CustomProps>;

    #latestDirective: AppDirective = AppDirective.IDLE;

    readonly #options: AppOptions<CustomProps> & AdditionalOptions;

    #apiInstance: AppAPI<AdditionalOptions, CustomProps> | null = null;

    #chrome: Chrome<CustomProps> | null = null;

    readonly #atomic = new Atomic();

    public readonly hooks: AppHooks = Object.freeze({
        encounterUnmountFailure: new SyncBailHook<void, { ignore: boolean } | void>(),
        encounterLoadingSourceCodeFailure: new SyncBailHook<void, { retry: boolean; count: number } | void>(),
        waitForLoadingOrBootstrappingWhenStop: new SyncBailHook<void, { wait: boolean } | void>(),
        /**
         * Hook that resolve assets, called only when app loading.
         */
        resolveAssets: new AsyncSeriesBailHook<
            void,
            | (OptionsFromResolving & {
                  scripts: ScriptNode[];
                  styles: StyleNode[];
              })
            | void
        >(),
        /**
         * Hook that resolve envVariables, called after resolveAssets.
         */
        resolveEnvVariables: new AsyncSeriesWaterfallHook<Record<string, unknown>, Record<string, unknown>>(
            ['envVariables'],
            'resolveEnvVariables'
        ),

        // The following will fire events
        beforeload: new AsyncSeriesHook<void>(),
        afterload: new AsyncSeriesHook<void>(),
        loaderror: new AsyncSeriesHook<AppError>(['error'], 'loaderror'),

        beforestart: new AsyncSeriesHook<void>(),
        afterstart: new AsyncSeriesHook<void>(),
        starterror: new AsyncSeriesHook<AppError>(['error'], 'starterror'),

        beforestop: new AsyncSeriesHook<void>(),
        afterstop: new AsyncSeriesHook<void>(),
        stoperror: new AsyncSeriesHook<AppError>(['error'], 'stoperror'),

        beforeupdate: new AsyncSeriesHook<void>(),
        afterupdate: new AsyncSeriesHook<void>(),
        updateerror: new AsyncSeriesHook<AppError>(['error'], 'updateerror'),

        beforeunload: new AsyncSeriesHook<void>(),
        afterunload: new AsyncSeriesHook<void>(),
    });

    constructor(options: AppOptions<CustomProps> & AdditionalOptions) {
        super();

        Object.defineProperty(this, 'hooks', {
            enumerable: false,
            writable: false,
            configurable: false,
        });

        this.#options = { ...options }; // Copy.

        this.#lifecycle = new Lifecycle<CustomProps>({ ...options });

        bridgeHooksToEvents(
            this.hooks,
            (event, payload): void => {
                this.emit(event, payload);
            },
            String(this),
            APP_HOOK_EVENTS
        );
    }

    /**
     * The stable surface for plugins. Deliberately narrower than the internal
     * `App`: start/stop/unload are intentionally absent (see docs/adr/0007).
     * Container internals use the concrete class; plugin authors should treat
     * `api` as the supported contract.
     */
    public get api(): AppAPI<AdditionalOptions, CustomProps> {
        this.#apiInstance ??= freezeProjection<AppAPI<AdditionalOptions, CustomProps>>({
            state: (): AppState => this.state,
            latestDirective: (): AppDirective => this.latestDirective,
            timeouts: (): AppTimeouts => this.timeouts,
            hooks: (): AppHooks => this.hooks,
            name: (): string => this.name,
            appElement: (): HTMLElement | null => this.appElement,
            load: (): AppAPI<AdditionalOptions, CustomProps>['load'] => () => this.load(),
            on:
                (): AppAPI<AdditionalOptions, CustomProps>['on'] =>
                <T extends keyof AppEvent>(
                    event: T,
                    listener: (event: AppEvent[T]) => unknown,
                    context?: unknown
                ): AppAPI<AdditionalOptions, CustomProps> => {
                    this.on(event, listener, context);
                    return this.api;
                },
            once:
                (): AppAPI<AdditionalOptions, CustomProps>['once'] =>
                <T extends keyof AppEvent>(
                    event: T,
                    listener: (event: AppEvent[T]) => unknown,
                    context?: unknown
                ): AppAPI<AdditionalOptions, CustomProps> => {
                    this.once(event, listener, context);
                    return this.api;
                },
            off:
                (): AppAPI<AdditionalOptions, CustomProps>['off'] =>
                <T extends keyof AppEvent>(
                    event: T,
                    listener: (event: AppEvent[T]) => unknown,
                    context?: unknown
                ): AppAPI<AdditionalOptions, CustomProps> => {
                    this.off(event, listener, context);
                    return this.api;
                },
            update: (): AppAPI<AdditionalOptions, CustomProps>['update'] => customProps => this.update(customProps),
            lifecycle: (): LifecycleAPI<CustomProps> => this.lifecycle,
            options: (): AppOptions<CustomProps> & AdditionalOptions => this.options,
            isUnloaded: (): boolean => this.isUnloaded,
        });

        return this.#apiInstance;
    }

    public get [Symbol.toStringTag](): string {
        return 'App';
    }

    public get options(): AppOptions<CustomProps> & AdditionalOptions {
        return this.#options;
    }

    public get appElement(): HTMLElement | null {
        return this.#chrome?.htmlElement ?? null;
    }

    public get name(): string {
        return this.#options.name;
    }

    public get state(): AppState {
        return this.#internalState;
    }

    public get lifecycle(): LifecycleAPI<CustomProps> {
        return this.#lifecycle.api;
    }

    public get latestDirective(): AppDirective {
        return this.#latestDirective;
    }

    public get isUnloaded(): boolean {
        return (
            AppDirective.UNLOAD === this.#latestDirective && !this.#work.unloading && this.state === AppState.NOT_LOADED
        );
    }

    public get timeouts(): AppTimeouts {
        return Object.assign({}, DEFAULE_TIMEOUTS, this.#options.timeouts);
    }

    protected override get debugName(): string {
        return `app:${this.name}`;
    }

    public override toString(): string {
        return `App(${this.name})`;
    }

    readonly #loadingLock = Object.create(null);
    /**
     * This function should support repeating without effects,
     * and it's concurrency-safe.
     * @returns Promise<LifecycleFns<CustomProps>>
     */
    public load(): Promise<LifecycleFns<CustomProps>> {
        this.debug('Call load().');

        const createLoad = async (): Promise<LifecycleFns<CustomProps>> => {
            if (this.#lifecycle.fns) {
                this.debug('Fns of lifecycle is already loaded.');
                return this.#lifecycle.fns;
            }

            await promiseIgnoreCatch(this.hooks.beforeload.promise());

            try {
                let lifecycle: LifecycleFns<CustomProps> | undefined = undefined;
                const assets = await this.hooks.resolveAssets.promise();
                const envVariables = await this.hooks.resolveEnvVariables.promise({});

                const { presetHeadHTML, presetBodyHTML, title, baseURI, lastModified } = assets ?? {};

                const chromeOptions: ChromeOptions = {
                    /* Can be overrided by setting. */
                    title,
                    presetHeadHTML,
                    presetBodyHTML,
                    jsExportType: assets?.jsExportType,

                    ...this.options,

                    /* Cannot be overrided by setting. */
                    baseURI,
                    lastModified,

                    envVariables: {
                        __POWERED_BY_HAPLOID__: true,
                        ...envVariables,
                        ...this.options.envVariables,
                    },
                };

                const chrome = new Chrome<CustomProps>(chromeOptions);

                // update domElement to app hooks
                this.#lifecycle.updateFixedProps({
                    domElement: chrome.bodyElement.firstElementChild ?? undefined,
                });

                if (assets) {
                    await chrome.launch(assets);
                    lifecycle = chrome.lifecycleFns;
                } else if (this.options.lifecycle) {
                    lifecycle = await normalizeTransformable(this.options.lifecycle);
                } else {
                    throw Error('No lifecycle fns loaded.');
                }

                if (!lifecycle) throw Error(`Failed to resolve lifecycles.`);

                this.#lifecycle.setFns(lifecycle);

                this.#chrome = chrome;

                await promiseIgnoreCatch(this.hooks.afterload.promise());

                return lifecycle;
            } catch (err) {
                await promiseIgnoreCatch(this.hooks.loaderror.promise(err as AppError));
                throw err;
            }
        };

        return getUniversalAppLoadAtomic().wait(() => this.#atomic.waitFor(this.#loadingLock, createLoad));
    }

    /**
     * The prologue shared by start/stop/update: refuse to go on once unload()
     * locked the app, become the latest directive, and give back what to run
     * after the in-flight work has settled.
     *
     * @returns null when the directive has to be refused.
     */
    #beginDirective(options: {
        directive: AppDirective;
        continueWith: readonly AppDirective[];
        /** Human readable form of the directive, e.g. "starting". */
        subject: string;
        /** Run the directive again after a wait. */
        reenter: () => Promise<void>;
        debug: (message: string) => void;
    }): (() => Promise<void>) | null {
        if (this.#latestDirective === AppDirective.UNLOAD) {
            return null;
        }

        this.#latestDirective = options.directive;

        return (): Promise<void> => {
            const decision = decideAfterWait({
                latestDirective: this.#latestDirective,
                continueWith: options.continueWith,
                subject: `${this} ${options.subject}`,
                debug: options.debug,
            });

            if (decision === 'reenter') {
                return options.reenter();
            }

            throw Error(`${this} ${options.subject} cancelled by ${this.#latestDirective}.`);
        };
    }

    /**
     * Start this application.
     *
     * This may interrupt stopping.
     * @returns Promise<void>
     */
    public start(): Promise<void> {
        const debug = this.#getApiDebug('start');
        debug('Call start() under state=%s.', this.state);

        const waitToStart = this.#beginDirective({
            directive: AppDirective.START,
            continueWith: [AppDirective.START, AppDirective.UPDATE],
            subject: 'starting',
            reenter: () => this.start(),
            debug: (message: string) => debug(message),
        });

        if (!waitToStart) {
            return Promise.reject(Error(`${this} cannot start if unload() called.`));
        }

        // The order in which the in-flight work is waited for is a table, see
        // `InFlightWork`: it is the only place that knows which promise wins.
        const inFlight = firstInFlight(AppDirective.START, this.#work);

        if (inFlight) {
            debug('Wait for the in-flight work to finish up.');
            // The previous work may have been interrupted, so we can't trust
            // it: the directive is decided again after the wait.
            return promiseIgnoreCatch(inFlight).then(waitToStart);
        }

        // Nothing to wait for, we check the state.

        switch (this.state) {
            /* eslint-disable no-fallthrough */
            /* istanbul ignore next: never be this state */
            case AppState.MOUNTING:
            /* istanbul ignore next: never be this state */
            case AppState.LOADING_SOURCE_CODE:
            /* istanbul ignore next: never be this state */
            case AppState.BOOTSTRAPPING:
            /* istanbul ignore next: never be this state */
            case AppState.UNMOUNTING:
            /* istanbul ignore next: never be this state */
            case AppState.UNLOADING:
            /* istanbul ignore next: never be this state */
            case AppState.UPDATING:
                // There must be one of #startingPromise/#stoppingPromise/#unloadingPromise exists.
                return Promise.reject(Error(`${this} never hits ${this.state} in starting.`));
            /* eslint-enable no-fallthrough */
            case AppState.MOUNTED:
                // The app has already mounted, we needn't start again, return immediately.
                // Notice that when MOUNTED, the #startingPromise may not have been fulfilled, but we have checked it above.
                debug('Start() is finished immediately cause state=%s can be treated as started.', this.state);
                return Promise.resolve();
            case AppState.SKIP_BECAUSE_BROKEN:
                return Promise.reject(Error(`${this} cannot start when broken.`));
        }

        // Now this.state can only be NOT_*

        const processLoadingSourceCode: processStage = () => {
            // interruptable
            assertNotInterrupted({
                latestDirective: this.#latestDirective,
                interrupts: [AppDirective.STOP, AppDirective.UNLOAD],
                stage: 'loading source code',
                subject: `${this} starting`,
            });

            debug('Now loading source code.');

            this.#state = AppState.LOADING_SOURCE_CODE;
            return reasonableTime(this.load(), this.timeouts.load, `${this} loading timeout of %dms.`).then();
        };

        const processBootstrapping: processStage = () => {
            this.#state = AppState.NOT_BOOTSTRAPPED;

            // interruptable
            assertNotInterrupted({
                latestDirective: this.#latestDirective,
                interrupts: [AppDirective.STOP, AppDirective.UNLOAD],
                stage: 'bootstrapping',
                subject: `${this} starting`,
            });

            debug('Now bootstrapping.');

            this.#state = AppState.BOOTSTRAPPING;

            return reasonableTime(
                this.#lifecycle.bootstrap(),
                this.timeouts.bootstrap,
                `${this} bootstrapping timeout of %dms.`
            );
        };

        const processMounting: processStage = () => {
            this.#state = AppState.NOT_MOUNTED;

            // interruptable
            assertNotInterrupted({
                latestDirective: this.#latestDirective,
                interrupts: [AppDirective.STOP, AppDirective.UNLOAD],
                stage: 'mounting',
                subject: `${this} starting`,
            });

            debug('Now mounting.');

            this.#state = AppState.MOUNTING;

            return reasonableTime(this.#lifecycle.mount(), this.timeouts.mount, `${this} mounting timeout of %dms.`);
        };

        debug("Let's create #startingPromise.");

        let startingPromise: Promise<void>;

        switch (this.state) {
            case AppState.LOAD_ERROR:
            case AppState.NOT_LOADED:
                startingPromise = Promise.resolve()
                    .then(processLoadingSourceCode)
                    .then(processBootstrapping)
                    .then(processMounting);
                break;
            case AppState.NOT_BOOTSTRAPPED:
                startingPromise = Promise.resolve().then(processBootstrapping).then(processMounting);
                break;
            case AppState.NOT_MOUNTED:
                startingPromise = Promise.resolve().then(processMounting);
                break;
        }

        this.#work.starting = promiseIgnoreCatch(this.hooks.beforestart.promise())
            .then(() => startingPromise)
            .then(
                () => {
                    debug('Mounted.');
                    this.#state = AppState.MOUNTED;
                    return promiseIgnoreCatch(this.hooks.afterstart.promise());
                },
                (err: AppError) => {
                    debug('Encounter error: %O.', err);

                    if (err.interrupted) {
                        debug('Starting is interrupted.');

                        if (this.state === AppState.MOUNTING) {
                            debug('Unmount immediately when mounting interrupted.');
                            // REVIEW is unmount necessary?
                            // Interrupted in mounting indicates that there is a stop/unload following.
                            return promiseIgnoreCatch(this.#lifecycle.unmount()).then(() => {
                                this.#state = AppState.NOT_MOUNTED;

                                throw err;
                            });
                        } else {
                            // NOT_LOADED/NOT_BOOTSTRAPPED/NOT_MOUNTED/LOAD_ERROR
                            debug("Don't change state when interrupted beside mounting.");
                            throw err;
                        }
                    } else {
                        if (this.state === AppState.MOUNTING) {
                            debug('Unmount immediately when mounting failed.');
                            return promiseIgnoreCatch(this.#lifecycle.unmount()).then(() => {
                                this.#state = AppState.SKIP_BECAUSE_BROKEN;

                                throw err;
                            });
                        } else if (this.state === AppState.LOADING_SOURCE_CODE) {
                            const failure = this.hooks.encounterLoadingSourceCodeFailure.call();
                            if (failure?.retry) {
                                debug(
                                    `Set state to LOAD_ERROR when loading source code failed(count: ${failure.count}).`
                                );
                                this.#state = AppState.LOAD_ERROR;

                                throw err;
                            }
                        }
                    }

                    this.#state = AppState.SKIP_BECAUSE_BROKEN;

                    throw err;
                }
            )
            .catch((error: AppError) =>
                promiseIgnoreCatch(this.hooks.starterror.promise(error)).then(() => Promise.reject(error))
            )
            .finally(() => {
                debug('Clear #startingPromise.');
                this.#work.starting = null;
            });

        return this.#work.starting;
    }

    /**
     * Stop this application.
     *
     * This may interrupt starting or updating.
     * @returns Promise<void>
     */
    public stop(): Promise<void> {
        const debug = this.#getApiDebug('stop');
        debug('Call stop() under state=%s.', this.state);

        const waitToStop = this.#beginDirective({
            directive: AppDirective.STOP,
            continueWith: [AppDirective.STOP, AppDirective.UNLOAD],
            subject: 'stopping',
            reenter: () => this.stop(),
            debug: (message: string) => debug(message),
        });

        if (!waitToStop) {
            return Promise.reject(Error(`${this} cannot stop if unload() called.`));
        }

        // See `InFlightWork`: the order is a table.
        const inFlight = firstInFlight(AppDirective.STOP, this.#work);

        if (inFlight) {
            debug('Wait for the in-flight work to finish up.');
            // The previous work may have been interrupted, so we can't trust
            // it: the directive is decided again after the wait.
            return promiseIgnoreCatch(inFlight).then(waitToStop);
        }

        switch (this.state) {
            /* eslint-disable no-fallthrough */
            /* istanbul ignore next: never be this state */
            case AppState.UNLOADING: // next NOT_LOADED
            /* istanbul ignore next: never be this state */
            case AppState.UNMOUNTING: // NOT_MOUNT or SKIP_BECAUSE_BROKEN
            /* istanbul ignore next: never be this state */
            case AppState.UPDATING: // next MOUNTED or SKIP_BECAUSE_BROKEN
                // There must be one of #updatingPromise/#stoppingPromise/#unloadingPromise exists.
                return Promise.reject(Error(`${this} never hits ${this.state} in stopping.`));
            /* eslint-enable no-fallthrough */
            case AppState.LOAD_ERROR:
            case AppState.SKIP_BECAUSE_BROKEN:
                // Notice that the #startingPromise may not have been finished
                debug('Stop() is finished immediately cause state=%s can be treated as stopped.', this.state);

                if (!this.#work.starting) {
                    return Promise.resolve();
                }

                /* istanbul ignore next: difficult to enter  */
                break;
            case AppState.NOT_LOADED: // next LOADING_SOURCE_CODE
            case AppState.NOT_BOOTSTRAPPED: // next BOOTSTRAPPING
            case AppState.NOT_MOUNTED: // next MOUNTING
                debug(
                    'Stop() is finished immediately cause under state=%s, even #startingPromise exists, it will be interrupted soon.',
                    this.state
                );

                if (!this.#work.starting) {
                    return Promise.resolve();
                }

                break;
            case AppState.LOADING_SOURCE_CODE: // next NOT_BOOTSTRAPPED or SKIP_BECAUSE_BROKEN
            case AppState.BOOTSTRAPPING: // next NOT_MOUNTED or SKIP_BECAUSE_BROKEN
                if (this.hooks.waitForLoadingOrBootstrappingWhenStop.call()?.wait) {
                    debug('Wait for loading or bootstrapping to finish up when stopping.');
                    break;
                }
                // Under these states, we don't have to wait for "#startingPromise" to finish up,
                // cause we assume that app under these states do not use domElement.
                // But this means that the "#state" may not be xING after stop.
                debug(
                    "stop() is finished immediately cause under state=%s, even #startingPromise exists, it's final state all can be treated as stopped",
                    this.state
                );
                return Promise.resolve();
        }

        // The existing of a starting does not always block stopping. In fact,
        // states beyond MOUNTING all do not have to block. The starting can
        // still run, until it has chance to check the latest directive.
        const starting = secondInFlight(AppDirective.STOP, this.#work);

        if (starting) {
            debug('Wait for the starting work to finish up.');
            // The state may be MOUNTING/NOT_LOADED/NOT_BOOTSTRAPPED/NOT_MOUNTED here.
            return promiseIgnoreCatch(starting).then(waitToStop);
        }

        switch (this.state) {
            /* istanbul ignore next: will never hit MOUNTING */
            case AppState.MOUNTING:
                return Promise.reject(Error(`${this} never hits ${this.state} in stopping.`));
        }

        // this.state almost can only be MOUNTED

        // A stoppingPromise is allowed to be created when state is LOADING_SOURCE_CODE or BOOTSTRAPPING.
        // So stoppingPromise and startingPromise can exist in the same time, which brings some conflicts to handle.
        debug("Let's create #stoppingPromise.");

        this.#work.stopping = promiseIgnoreCatch(this.hooks.beforestop.promise())
            .then(() => {
                // interruptable
                assertNotInterrupted({
                    latestDirective: this.#latestDirective,
                    interrupts: [AppDirective.START, AppDirective.UPDATE],
                    stage: 'unmounting',
                    subject: `${this} stopping`,
                });

                debug('Now unmounting.');
                this.#state = AppState.UNMOUNTING;

                return reasonableTime(
                    this.#lifecycle.unmount(),
                    this.timeouts.unmount,
                    `${this} unmounting timeout of %dms.`
                ).catch(err => {
                    const failure = this.hooks.encounterUnmountFailure.call();
                    if (failure?.ignore) {
                        return;
                    }

                    throw err;
                });
            })
            .then(
                () => {
                    debug('Not mounted.');
                    this.#state = AppState.NOT_MOUNTED;
                    return promiseIgnoreCatch(this.hooks.afterstop.promise());
                },
                (err: AppError) => {
                    debug('Encounter error: %O.', err);

                    if (err.interrupted) {
                        /* istanbul ignore if: unmount lifecycle cannot be suspended */
                        if (this.state === AppState.UNMOUNTING) {
                            debug('Stopping is interrupted inside lifecycle fns.');
                        } else {
                            debug('Stopping is interrupted outside lifecycle fns.');
                        }
                    } else {
                        this.#state = AppState.SKIP_BECAUSE_BROKEN;
                    }

                    return promiseIgnoreCatch(this.hooks.stoperror.promise(err)).then(() => Promise.reject(err));
                }
            )
            .finally(() => {
                debug('Clear #stoppingPromise.');
                this.#work.stopping = null;
            });

        return this.#work.stopping;
    }

    /**
     * Update this application with properties.
     *
     * This may interrupt stopping.
     * @param customProps Properties to update with.
     * @returns Promise<void>
     */
    public update(customProps: CustomProps): Promise<void> {
        const debug = this.#getApiDebug('update');
        debug('Call update(%O) under state=%s.', customProps, this.state);

        const waitToUpdate = this.#beginDirective({
            directive: AppDirective.UPDATE,
            continueWith: [AppDirective.UPDATE, AppDirective.START],
            subject: 'updating',
            reenter: () => this.update(customProps),
            debug: (message: string) => debug(message),
        });

        if (!waitToUpdate) {
            return Promise.reject(Error(`${this} cannot update if unload() called.`));
        }

        // See `InFlightWork`: the order is a table.
        const inFlight = firstInFlight(AppDirective.UPDATE, this.#work);

        if (inFlight) {
            debug('Wait for the in-flight work to finish up.');
            return promiseIgnoreCatch(inFlight).then(waitToUpdate);
        }

        switch (this.state) {
            case AppState.NOT_LOADED:
            case AppState.NOT_BOOTSTRAPPED:
            case AppState.NOT_MOUNTED:
            case AppState.LOAD_ERROR:
            case AppState.SKIP_BECAUSE_BROKEN:
                return Promise.reject(Error(`${this} cannot update in ${this.state}.`));
            /* eslint-disable no-fallthrough */
            /* istanbul ignore next: never be this state */
            case AppState.BOOTSTRAPPING:
            /* istanbul ignore next: never be this state */
            case AppState.LOADING_SOURCE_CODE:
            /* istanbul ignore next: never be this state */
            case AppState.MOUNTING:
            /* istanbul ignore next: never be this state */
            case AppState.UNMOUNTING:
            /* istanbul ignore next: never be this state */
            case AppState.UNLOADING:
            /* istanbul ignore next: never be this state */
            case AppState.UPDATING:
                // Under these states, existing of one of #startingPromise/#stoppingPromise/#unloadingPromise/#unloadingPromise is expected.
                return Promise.reject(Error(`${this} never hits ${this.state} in updating.`));
            /* eslint-enable no-fallthrough */
        }

        debug("Let's create #updatingPromise.");

        this.#work.updating = promiseIgnoreCatch(this.hooks.beforeupdate.promise())
            .then(() => {
                assertNotInterrupted({
                    latestDirective: this.#latestDirective,
                    interrupts: [AppDirective.STOP, AppDirective.UNLOAD],
                    stage: 'updating',
                    subject: `${this} updating`,
                });

                debug('Now updating.');

                this.#state = AppState.UPDATING;
                return reasonableTime(
                    this.#lifecycle.update(customProps),
                    this.timeouts.update,
                    `${this} updating timeout of %dms.`
                );
            })
            .then(() => {
                debug('Updated.');
                this.#state = AppState.MOUNTED;
                return promiseIgnoreCatch(this.hooks.afterupdate.promise());
            })
            .catch((err: AppError) => {
                debug('Encounter error: %O.', err);

                if (err.interrupted) {
                    if (this.state === AppState.UPDATING) {
                        debug('Updating is interrupted inside lifecycle fns.');
                    } else {
                        debug('Updating is interrupted outside lifecycle fns.');
                    }
                    // set MOUNTED when updating interrupted for next stopping/unloading
                    this.#state = AppState.MOUNTED;
                } else {
                    this.#state = AppState.SKIP_BECAUSE_BROKEN;
                }

                return promiseIgnoreCatch(this.hooks.updateerror.promise(err)).then(() => Promise.reject(err));
            })
            .finally(() => {
                debug('Clear #updatingPromise.');
                this.#work.updating = null;
            });

        return this.#work.updating;
    }

    /**
     * Unload this application.
     *
     * This may interrupt starting or updating.
     *
     * If unload() is called, other operations like start/update/stop would never be allowed again.
     * @returns Promise<void>
     */
    public unload(): Promise<void> {
        const debug = this.#getApiDebug('unload');
        debug('Call unload() under state=%s.', this.state);

        this.#latestDirective = AppDirective.UNLOAD;

        // See `InFlightWork`: the order is a table.
        const inFlight = firstInFlight(AppDirective.UNLOAD, this.#work);

        if (inFlight) {
            debug('Wait for other work to finish up.');

            // Wait for others to finish up, then try to unload.
            return promiseIgnoreCatch(inFlight).then(() => {
                // Don't need to check the latest directive because it has
                // been locked to be UNLOAD.
                return this.unload();
            });
        }

        debug("Let's create #unloadingPromise.");

        this.#work.unloading = promiseIgnoreCatch(this.hooks.beforeunload.promise())
            .then(() => {
                this.debug('Start unloading.');
                // The lifecycle owns the answer: an app that is suspended
                // (keep-alive) still holds an outstanding mount.
                const needUnmount = this.lifecycle.needsUnmount;

                this.#state = AppState.UNLOADING;
                return promiseIgnoreCatch(
                    reasonableTime(
                        // Don't call unmount duplicatly.
                        !needUnmount
                            ? Promise.resolve().then(() => {
                                  debug('Unmount is not necessary when unloading.');
                              })
                            : this.#lifecycle.unmount(),
                        this.timeouts.unmount,
                        `${this} unmounting timeout of %dms.`
                    )
                );
            })
            .then(() => {
                // Don't need to wait, since it has no effect.
                this.#lifecycle.clear();
                this.#chrome?.close();
                this.removeAllEventListeners();
                return promiseIgnoreCatch(this.hooks.afterunload.promise());
            })
            .finally(() => {
                debug('Not loaded.');
                this.#state = AppState.NOT_LOADED;
                debug('Clear #unloadingPromise.');
                this.#work.unloading = null;
            });

        return this.#work.unloading;
    }

    set #state(nextState: AppState) {
        const prevState = this.#internalState;

        this.#internalState = nextState;

        if (prevState !== nextState) {
            this.emit('statechange', {
                prevState,
                nextState,
            });
        }
    }

    #debuggerIdx = 0;

    #getApiDebug(fnName: string): ReturnType<debug.Debug> {
        return this.debug.extend(fnName).extend((++this.#debuggerIdx).toString(16).toUpperCase().padStart(5, '0'));
    }
}
