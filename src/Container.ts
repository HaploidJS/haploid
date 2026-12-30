import { __HAPLOID_GLOBAL_MAP_DOM_CONTAINER__, DEFAULT_HAPLOID_MAX_LOAD_CONCURRENCY } from './constant';
import { AsyncSeriesBailHook } from './tapable/index';
import { setupAppLoadAtomic } from './load-atomic';
import { getUniversalDevTool } from './DevTool';
import { createClaimArbiter } from './utils/ActivationArbiter';
import { createHub, type Hub } from './utils/hub';
import type { RouterNavigation } from './router/types';
import type { AppDirective } from './AppDirective';
import { App, AppAPI, AppState } from './App';
import type { AppPlugin } from './Plugin';
import type { AppOptions } from './Def';

import { createInternalPlugins } from './internalPlugins';

import { simpleRequestIdleCallback } from './utils/simpleRequestIdleCallback';
import { isAutoPreload } from './utils/preload';
import type { PreloadSetting } from './utils/preload';
import { simplePromiseAllSettled } from './utils/simplePromiseAllSettled';
import { ProtectedEventEmitter } from './utils/ProtectedEventEmitter';
import { ensureGlobalWeakMap } from './utils/ensureGlobalMap';
import { baseDebugger } from './utils/Debugger';
import { EventBus, type EventKey } from './utils/EventBus';
import { LRUStorage } from './utils/LRU-Storage';

const globalDevTool = getUniversalDevTool();

export interface ContainerEvent {
    destroying: void;
    destroyed: void;

    appactivating: { appname: string | null };
    appactivated: { appname: string };
    appactivateerror: { appname: string; error: Error };
    noappactivated: { error: Error };

    appregisteredchange: void;

    appregistererror: { error: Error };
}

/**
 * How many decisions a container remembers.
 */
const DECISIONS_LIMIT = 20;

const HUB_PLUGIN_NAME = 'Hub';

interface ContainerBaseOptions {
    name: string;
    root: string | Element;
    maxLoadConcurrency?: number;
    preload?: PreloadSetting;
    /**
     * Dependencies shared by every app of this container.
     *
     * An app can override a key with its own `externals`. A value may be a
     * shared dependency (`{ src, global }`), which is loaded once for the
     * whole host.
     */
    externals?: Record<string, unknown>;
}

/**
 * A request to activate an application.
 *
 * The container needs to know two things: who asked for the activation, and
 * how to be told that the root DOM is ready for the new app. Before this
 * existed, the container passed an opaque value through the `afterrootready`
 * hook and every consumer had to dig it back out with a cast.
 */
export type ActivationRequest = {
    /**
     * Where the activation comes from: a description for a manual
     * activation, the navigation for a routed one.
     */
    source: string | RouterNavigation;
    /**
     * Called when the root DOM is ready for the activated app.
     */
    onRootReady?: () => void;
};

/**
 * What a container decided about an app.
 */
export type Decision = 'activated' | 'no-app' | 'vetoed' | 'redirected' | 'superseded' | 'failed';

export type DecisionRecord = {
    /**
     * When it was decided, in ms since the epoch.
     */
    readonly at: number;
    /**
     * The app it is about, if any.
     */
    readonly app: string | null;
    readonly decision: Decision;
    /**
     * How long the decision took to come out, in ms.
     */
    readonly duration: number;
    /**
     * Where it redirected, for a redirect.
     */
    readonly redirectUrl?: string;
    /**
     * What went wrong, for a failure.
     */
    readonly error?: string;
};

/**
 * What a container decided, and what its apps are doing.
 *
 * A container is a black box to whoever operates it: "my app did not show
 * up" needs an answer, and this is it.
 */
export type ContainerDiagnostics = {
    /**
     * The last decisions, newest first.
     */
    readonly decisions: ReadonlyArray<DecisionRecord>;
    /**
     * The registered apps and where they are.
     */
    readonly apps: ReadonlyArray<{
        readonly name: string;
        readonly state: AppState;
        readonly directive: AppDirective;
    }>;
};

export type ContainerHooks = {
    /**
     * A notification: the root DOM is ready for the app being activated.
     *
     * It fires right before the activation is told that the root is ready
     * (`ActivationRequest.onRootReady`), so it observes the same fact but
     * does not drive the activation.
     */
    afterrootready: AsyncSeriesBailHook<{ source: ActivationRequest['source'] }, void>;
};

export abstract class Container<ContainerAdditionalOptions, AppAdditionalOptions>
    extends EventBus<ContainerEvent>
    implements ProtectedEventEmitter<ContainerEvent>
{
    readonly #options: ContainerBaseOptions & ContainerAdditionalOptions;

    readonly #apps: App<AppAdditionalOptions, unknown>[] = [];

    #activationArbiter = createClaimArbiter<string | null>();

    /**
     * The decisions this container made, oldest first.
     */
    #decisions: DecisionRecord[] = [];

    #hub: Hub | null = null;

    #destroying = false;
    #destroyed = false;

    #destroyPromise: Promise<void> | null = null;

    readonly #domContainerRecord = ensureGlobalWeakMap<Node, Container<unknown, unknown>>(
        __HAPLOID_GLOBAL_MAP_DOM_CONTAINER__
    );

    public readonly hooks: ContainerHooks = Object.freeze({
        afterrootready: new AsyncSeriesBailHook<{ source: ActivationRequest['source'] }, void>(['arg']),
    });

    readonly #lru: LRUStorage;

    constructor(options: ContainerBaseOptions & ContainerAdditionalOptions) {
        super();
        this.#options = Object.assign(
            {
                maxLoadConcurrency: window.__HAPLOID_MAX_LOAD_CONCURRENCY__,
            },
            options
        );

        const rootDOM = this.#options.root;

        if ('object' === typeof options.preload) {
            this.#lru = new LRUStorage({
                ...options.preload,
                storageKey: options.name,
            });
        } else {
            this.#lru = new LRUStorage({
                storageKey: options.name,
            });
        }

        {
            let maxLoadConcurrency = parseInt(String(this.#options.maxLoadConcurrency), 10);
            if (isNaN(maxLoadConcurrency) || maxLoadConcurrency < 1)
                maxLoadConcurrency = DEFAULT_HAPLOID_MAX_LOAD_CONCURRENCY;
            setupAppLoadAtomic(maxLoadConcurrency);
        }

        // Only record if not string
        if ('string' !== typeof rootDOM) {
            if (this.#domContainerRecord.has(rootDOM)) {
                const container = this.#domContainerRecord.get(rootDOM);

                if ('string' === typeof rootDOM) {
                    throw Error(`${rootDOM} has already been attached to ${container}.`);
                } else {
                    const clonedNode = rootDOM.cloneNode(false) as Element;
                    clonedNode.innerHTML = '';

                    throw Error(`${clonedNode.outerHTML} has already been attached to ${container}.`);
                }
            }
            this.#domContainerRecord.set(rootDOM, this);
        }

        simpleRequestIdleCallback(
            () => {
                try {
                    this.throwErrorIfDestroy();
                    globalDevTool.notifyContainerCreated(this);
                } catch {
                    //
                }
            },
            { timeout: 1000 }
        );

        Object.defineProperty(this, 'hooks', {
            enumerable: false,
            writable: false,
            configurable: false,
        });
    }

    get #isAutoPreload(): boolean {
        return isAutoPreload(this.#options.preload);
    }

    public abstract get [Symbol.toStringTag](): string;

    public get apps(): AppAPI<AppAdditionalOptions, unknown>[] {
        return this.#apps.map(app => app.api);
    }

    /**
     * A snapshot of the registered apps, for subclasses to read.
     *
     * A snapshot on purpose: handing out the collection would let a subclass
     * mutate it behind the container's back, which skips the
     * `appregisteredchange` event the router container relies on (see
     * #appsProxy). It is frozen so the snapshot cannot be handed on as a
     * mutable view either.
     */
    protected get appsOtherThanAPI(): readonly App<AppAdditionalOptions, unknown>[] {
        return Object.freeze([...this.#apps]);
    }

    /**
     * The hub the apps of this container talk through.
     *
     * Every app gets its own view of it: it can send and receive, every
     * message says who sent it, and an app that is unloaded stops receiving.
     */
    public get hub(): Hub {
        this.#hub ??= createHub();
        return this.#hub;
    }

    /**
     * What this container decided, and what its apps are doing.
     */
    public get diagnostics(): ContainerDiagnostics {
        return Object.freeze({
            decisions: Object.freeze(this.#decisions.map(record => Object.freeze({ ...record })).reverse()),
            apps: Object.freeze(
                this.#apps.map(app =>
                    Object.freeze({
                        name: app.name,
                        state: app.state,
                        directive: app.latestDirective,
                    })
                )
            ),
        });
    }

    /**
     * Remember what was decided. Only the last {@link DECISIONS_LIMIT} are kept.
     */
    protected diagnose(decision: Omit<DecisionRecord, 'at'>): void {
        this.#decisions.push({ at: Date.now(), ...decision });

        if (this.#decisions.length > DECISIONS_LIMIT) {
            this.#decisions.shift();
        }
    }

    public get name(): string {
        return this.#options.name;
    }

    public get options(): ContainerBaseOptions & ContainerAdditionalOptions {
        return this.#options;
    }

    public get currentMountedApp(): AppAPI<AppAdditionalOptions, unknown> | null {
        return this.apps.find(app => app.state === AppState.MOUNTED) ?? null;
    }

    public get currentActiveApp(): AppAPI<AppAdditionalOptions, unknown> | null {
        return this.apps.find(app => app.name === this.#activationArbiter.latestLabel) ?? null;
    }

    public get isDestroying(): boolean {
        return this.#destroying;
    }

    public get isDestroyed(): boolean {
        return this.#destroyed;
    }

    public override on<T extends EventKey<ContainerEvent>>(
        event: T,
        listener: (event: ContainerEvent[T]) => unknown,
        context?: unknown
    ): this {
        this.throwErrorIfDestroy();

        return super.on(event, listener, context);
    }

    public override once<T extends EventKey<ContainerEvent>>(
        event: T,
        listener: (event: ContainerEvent[T]) => unknown,
        context?: unknown
    ): this {
        this.throwErrorIfDestroy();

        return super.once(event, listener, context);
    }

    public override off<T extends EventKey<ContainerEvent>>(
        event: T,
        listener: (event: ContainerEvent[T]) => unknown,
        context?: unknown
    ): this {
        this.throwErrorIfDestroy();

        return super.off(event, listener, context);
    }

    #hotKeys: string[] | null = null;

    /**
     * Get hot-visited app names.
     * @returns string[]
     */
    public getHotVisitApps(): string[] {
        if (this.#hotKeys) return this.#hotKeys;

        try {
            this.#hotKeys = this.#lru.getCollection();
            this.debug('LRU collection [%s].', this.#hotKeys.join());
        } catch (e) {
            this.debug('LRU error: %o.', e);
            this.#hotKeys = [];
        }

        return this.#hotKeys;
    }

    /**
     * Create and register applications.
     * @param apps App definations to create applications from.
     * @param plugins Plugins to be installed into each application.
     * @returns The created applications.
     */
    public registerApps<CustomProps = Record<never, never>, AdditionalOptions = Record<never, never>>(
        apps: Array<AppOptions<CustomProps> & AppAdditionalOptions & AdditionalOptions>,
        plugins: Array<[name: string, pluginFn: AppPlugin<AppAdditionalOptions & AdditionalOptions, CustomProps>]> = []
    ): AppAPI<AppAdditionalOptions & AdditionalOptions, CustomProps>[] {
        this.debug('Call registerApps(%O).', apps);

        this.throwErrorIfDestroy();

        if (plugins && !Array.isArray(plugins)) {
            throw Error(`The plugins parameter when ${this} registerApps must be an array.`);
        }

        const internalPlugins = createInternalPlugins<AppAdditionalOptions & AdditionalOptions, CustomProps>(
            this.#options.root
        );

        const getPreload = (key: string): boolean | undefined => {
            let preload: boolean | undefined = undefined;

            if (true === this.#options.preload) {
                preload = true;
            } else if (false === this.#options.preload) {
                preload = false;
            } else if (this.#isAutoPreload) {
                preload = this.getHotVisitApps().includes(key) ? true : undefined;
            }

            return preload;
        };

        // Names taken by this batch: #apps is only extended after the whole
        // batch, so a duplicate inside one batch has to be tracked here.
        const namesInBatch = new Set<string>();

        const newApps = apps
            .map(appOptions => {
                try {
                    if (namesInBatch.has(appOptions.name) || this.#findAppByName(appOptions.name)) {
                        throw Error(
                            `The name ${appOptions.name} as an app name has been registered before in ${this}.`
                        );
                    }

                    namesInBatch.add(appOptions.name);

                    const app = new App<AppAdditionalOptions & AdditionalOptions, CustomProps>(
                        Object.assign({ preload: getPreload(appOptions.name) }, appOptions, {
                            // The container's externals are the default; an app
                            // can override a key.
                            externals: { ...this.#options.externals, ...appOptions.externals },
                        })
                    );

                    for (const [name, plugin] of [...plugins, ...internalPlugins]) {
                        plugin({ app: app.api, debug: baseDebugger.extend(`${name}(${app.name})`) });
                    }

                    // The app talks to the other apps through the hub.
                    app.hooks.resolveEnvVariables.tap(
                        HUB_PLUGIN_NAME,
                        (env: Record<string, unknown>): Record<string, unknown> => {
                            return {
                                ...env,
                                hub: this.hub.as(app.name),
                            };
                        }
                    );

                    app.hooks.afterunload.tap(HUB_PLUGIN_NAME, (): void => {
                        // The app is gone: it stops sending and receiving.
                        this.hub.release(app.name);
                    });

                    return app;
                } catch (error) {
                    // Register failed does not break down.
                    console.warn(`Unexpected error occurred when register ${appOptions.name}:`, error);
                    this.emit('appregistererror', { error: error as Error });
                    return null;
                }
            })
            .filter((app): app is App<AppAdditionalOptions & AdditionalOptions, CustomProps> => app !== null);

        // Use proxy to be reactive.
        this.#appsProxy.push(...(newApps as App<AppAdditionalOptions, unknown>[]));

        return newApps
            .map(app => app.api)
            .map(api => {
                if (this.#isAutoPreload) {
                    api.on('afterstart', () => {
                        this.#lru.touch(api.name);
                        // The snapshot of the hot visits is stale now.
                        this.#hotKeys = null;
                    });
                }
                return api;
            });
    }

    /**
     * Create and register an application.
     * @param app App defination to create application from.
     * @param plugins Plugins to be installed into the application.
     * @returns The created application.
     */
    public registerApp<CustomProps = Record<never, never>, AdditionalOptions = Record<never, never>>(
        app: AppOptions<CustomProps> & AppAdditionalOptions & AdditionalOptions,
        plugins: Array<[name: string, pluginFn: AppPlugin<AppAdditionalOptions & AdditionalOptions, CustomProps>]> = []
    ): AppAPI<AppAdditionalOptions & AdditionalOptions, CustomProps> {
        return this.registerApps<CustomProps, AdditionalOptions>([app], plugins)[0];
    }

    /**
     * Unregister an application.
     * @param name Name of the application to be registered.
     * @returns Promise<void>
     */
    public unregisterApp(name: string): Promise<void> {
        this.debug('Call unregisterApp(%s).', name);
        const idx = this.#appsProxy.findIndex(app => app.name === name);

        if (-1 === idx) {
            return Promise.reject(Error(`Cannot find app ${name} when ${this} unregisterApps.`));
        }

        const app = this.#appsProxy[idx];

        return app.unload().then(() => {
            this.debug('Unload app %s completed, now remove it from registery.');
            // Use proxy to be reactive.
            this.#appsProxy.splice(idx, 1);
        });
    }

    public override toString(): string {
        return `${this[Symbol.toStringTag]}(${this.name})`;
    }

    protected activateAppByName(
        name: string | null,
        request: ActivationRequest
    ): Promise<App<AppAdditionalOptions, unknown> | null> {
        this.debug('Call activateAppByName(%s).', name);

        const { source } = request;

        const startedAt = Date.now();
        const activationToken = this.#activationArbiter.claim(name);

        const appToBeActivated = this.#apps.find(app => app.name === name) ?? null;

        const appsToStop = this.#apps.filter(app => app !== appToBeActivated);

        // Emit appactivating whether there is an app to be activated.
        this.emit('appactivating', { appname: appToBeActivated?.name ?? null });

        return simplePromiseAllSettled(appsToStop.map(app => app.stop()))
            .then(() => {
                // 💡 These applications are not all really stopped, because stop() may ignore
                // starting(e.g. when loading source code or bootstrapping), and stopping can
                // be interrupted by start() or update().
                //
                // But we are sure about that all applications are not be mounted at root DOM,
                // because starting which interrupts this stop() or ignored by this stop() is not at mounting yet.
                this.debug('Apps should be stopped are all stopped(maybe some are interrupted by start).');

                // If this stop() is interrupted, the next starting must be after this "then".
                // If the starting ignored by this stop() exists, it should be interrupted after this "then".
                // Whatever, in this "then" function, DOM is ready.
                return this.hooks.afterrootready.promise({ source }).finally(() => {
                    // The root is ready whether or not a tap threw: tell the
                    // caller that asked for this activation, so that the
                    // navigation it belongs to is never left waiting.
                    request.onRootReady?.();
                });
            })
            .then(() => {
                // Notify first: every navigation gets its noappactivated event,
                // even when a newer activation has already superseded this one.
                if (!appToBeActivated && !name) {
                    this.debug('All apps are stopped.');

                    const err = Error(`${this} has no app to be activated after ${source}.`);
                    this.emit('noappactivated', { error: err });
                    this.diagnose({ app: null, decision: 'no-app', duration: Date.now() - startedAt });
                }

                if (!this.#activationArbiter.isLatest(activationToken)) {
                    this.debug(
                        'The latest app activating is %s, cancel activating app %s.',
                        this.#activationArbiter.latestLabel,
                        name
                    );
                    this.diagnose({ app: name, decision: 'superseded', duration: Date.now() - startedAt });
                    throw Error(
                        `${this}'s activating ${name} is interrupted by ${this.#activationArbiter.latestLabel}.`
                    );
                }

                if (!appToBeActivated) {
                    if (name) {
                        this.debug('The app %s activating is not found.', name);
                        const err = Error(`${this} cannot find app ${name} to be activated.`);
                        this.emit('appactivateerror', { appname: name, error: err });
                        this.diagnose({
                            app: name,
                            decision: 'no-app',
                            duration: Date.now() - startedAt,
                            error: err.message,
                        });
                        throw err;
                    } else {
                        // Already notified above; resolve without mounting.
                        return Promise.resolve(null);
                    }
                }

                return appToBeActivated.start().then(
                    () => {
                        this.debug('The app %s starts successfully.', name);
                        if (!this.#activationArbiter.isLatest(activationToken)) {
                            this.debug(
                                `But the newest app ${this.#activationArbiter.latestLabel} is activating, don't emit appactivated.`
                            );
                            throw Error(
                                `${this}'s activating ${name} is interrupted by ${this.#activationArbiter.latestLabel}.`
                            );
                        }

                        this.emit('appactivated', { appname: appToBeActivated.name });
                        this.diagnose({
                            app: appToBeActivated.name,
                            decision: 'activated',
                            duration: Date.now() - startedAt,
                        });
                        return appToBeActivated;
                    },
                    err => {
                        this.debug('The app %s fails to start.', name);

                        this.diagnose({
                            app: appToBeActivated.name,
                            decision: this.#activationArbiter.isLatest(activationToken) ? 'failed' : 'superseded',
                            duration: Date.now() - startedAt,
                            error: err instanceof Error ? err.message : String(err),
                        });

                        if (this.#activationArbiter.isLatest(activationToken)) {
                            this.emit('appactivateerror', { appname: appToBeActivated.name, error: err });
                        } else {
                            this.debug(
                                "The newest app %s is activating, doesn't emit appactivateerror.",
                                this.#activationArbiter.latestLabel
                            );
                        }

                        throw err;
                    }
                );
            });
    }

    /**
     * Unload all applications, and disable this container forever.
     * @returns Promise<void>
     */
    public destroy(): Promise<void> {
        this.debug('Call destroy().');

        if (this.#destroyPromise) {
            this.debug('Already destroyed or destroying, return directly.');
            return this.#destroyPromise;
        }

        this.#destroying = true;
        this.emit('destroying', undefined);

        this.#destroyPromise = simplePromiseAllSettled(this.#apps.map(app => app.unload())).then(() => {
            this.debug('All apps are unloaded.');

            // #apps is cleared below.

            if ('string' !== typeof this.#options.root) {
                this.#domContainerRecord.delete(this.#options.root);
            }

            this.#destroyed = true;
            this.#destroying = false;

            this.emit('destroyed', undefined);

            this.removeAllEventListeners();

            // Clear apps after all listeners removed to avoid useless "appregisteredchange".
            this.#appsProxy.splice(0, this.#appsProxy.length);

            this.debug('%s is destroyed.', this);
        });

        return this.#destroyPromise;
    }

    protected throwErrorIfDestroy(): void {
        if (this.isDestroyed || this.isDestroying) {
            throw Error(`${this} is destroying or destroyed.`);
        }
    }

    #appsProxyInstance: App<AppAdditionalOptions, unknown>[] | null = null;

    get #appsProxy(): App<AppAdditionalOptions, unknown>[] {
        this.#appsProxyInstance ??= this.#createAppsProxy();

        return this.#appsProxyInstance;
    }

    #findAppByName(name: string): App<AppAdditionalOptions, unknown> | undefined {
        return this.#apps.find(app => app.name === name);
    }

    #createAppsProxy(): App<AppAdditionalOptions, unknown>[] {
        const originApps = this.#apps;
        const debug = this.debug;
        const fn = (): unknown => this.emit('appregisteredchange', undefined);

        return new Proxy(originApps, {
            get: function (obj, prop: 'push' | 'pop' | 'splice' | 'unshift' | 'shift' | 'sort'): unknown {
                let suspected = false;

                switch (prop) {
                    case 'push':
                    case 'pop':
                    case 'splice':
                    case 'unshift':
                    case 'shift':
                    case 'sort':
                        suspected = true;
                        break;
                    default:
                }

                const originProp = Reflect.get(obj, prop);

                if (suspected && 'function' === typeof originProp) {
                    return function (this: typeof obj, ...args: any[]) {
                        const ret = Reflect.apply(originProp, this, args);
                        debug('App collection is changed by %s method.', prop);
                        fn();
                        return ret;
                    };
                }

                return originProp;
            },
        });
    }
}
