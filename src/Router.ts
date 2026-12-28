import EventEmitter from 'eventemitter3';

import { __HAPLOID_ROUTER__, HAPLOID_ROUTER_VERSION, UNDER_TEST } from './constant';

import { ProtectedEventEmitter } from './utils/ProtectedEventEmitter';
import { createUniversalFactory } from './utils/createUniversalFactory';
import { OneVoteVeto } from './utils/OneVoteVeto';
import { Counter } from './utils/Counter';
import { DeadLoopDetector } from './utils/DeadLoopDetector';
import { navigateToUrl } from './utils/navigateToUrl';
import { Debugger } from './utils/Debugger';

import { DelayedEventDispatcher } from './router/DelayedEventDispatcher';
import { HistoryInterceptor } from './router/HistoryInterceptor';
import { NavigationHistory } from './router/NavigationHistory';
import { RerouteDescriptor } from './router/RerouteDescriptor';
import type { RerouteConsumer } from './router/RerouteDescriptor';
import type { RouterNavigation } from './router/types';

const originalReplaceState = window.history.replaceState;
const originalPushState = window.history.pushState;
const originalAddEventListener = window.addEventListener;
const originalRemoveEventListener = window.removeEventListener;

export type { RouterNavigation } from './router/types';
export { RerouteDescriptor } from './router/RerouteDescriptor';
export type { RerouteConsumer } from './router/RerouteDescriptor';

export interface RouterEvent {
    deadloopdetect: void;
}

/**
 * Public router facade. The routing machinery lives in `./router/*`:
 * history patching (HistoryInterceptor), cancellable history (NavigationHistory)
 * and deferred event dispatch (DelayedEventDispatcher).
 */
class Router extends Debugger implements ProtectedEventEmitter<RouterEvent> {
    static #instance: Router;

    public readonly originalReplaceState = originalReplaceState;
    public readonly originalPushState = originalPushState;
    public readonly originalAddEventListener = originalAddEventListener;
    public readonly originalRemoveEventListener = originalRemoveEventListener;

    readonly #eventBus = new EventEmitter<keyof RouterEvent>();

    readonly #rerouteConsumers: RerouteConsumer[] = [];

    readonly #deadLoopDetector = new DeadLoopDetector<string>();

    readonly #history: NavigationHistory;

    readonly #delayedEvents = new DelayedEventDispatcher();

    readonly #interceptor: HistoryInterceptor;

    private constructor() {
        super();
        /* istanbul ignore if: difficult to enter */
        if (Router.#instance) {
            throw Error('Create router only once.');
        }

        this.#history = new NavigationHistory({
            newUrl: window.location.href,
            newState: window.history.state,
            oldUrl: window.location.href,
            oldState: window.history.state,
            isCanceled: false,
        });

        this.#interceptor = new HistoryInterceptor({
            getCurrentEntry: (): RouterNavigation => this.#history.current(),
            smellsLikeDead: (url: string): boolean => this.#deadLoopDetector.smellsLikeDead(url),
            onDeadLoop: (): void => this.#emit('deadloopdetect', undefined),
            onNavigation: (navigation: RouterNavigation): void => {
                // A new navigation is pushed, but it may be cancelled later.
                this.#history.record(navigation);

                this.debug('Received new url(%s) or state(%O).', navigation.newUrl, navigation.newState);

                // Some events may be cancelled later.
                if (navigation.event) {
                    this.#delayedEvents.enqueue(navigation.event);
                }

                this.reroute(navigation);
            },
        });

        this.install();
    }

    /**
     * Install the global patches (history APIs, routing listeners, event capture).
     */
    public install(): void {
        // Interceptor first: its own listeners must bypass the dispatcher capture.
        this.#interceptor.install();
        this.#delayedEvents.install();
    }

    /**
     * Undo every global patch and stop reacting to navigations. Useful for tests
     * and before handing the host window over to another instance; call
     * `install()` to bring the router back.
     */
    public dispose(): void {
        // Dispatcher first so interceptor.restore() sees the native listener APIs.
        this.#delayedEvents.restore();
        this.#interceptor.restore();
        this.#rerouteConsumers.splice(0, this.#rerouteConsumers.length);
        this.#eventBus.removeAllListeners();
    }

    public on<T extends keyof RouterEvent>(
        event: T,
        listener: (event: RouterEvent[T]) => unknown,
        context?: unknown
    ): this {
        this.#eventBus.on(event, listener, context);
        return this;
    }

    public once<T extends keyof RouterEvent>(
        event: T,
        listener: (event: RouterEvent[T]) => unknown,
        context?: unknown
    ): this {
        this.#eventBus.once(event, listener, context);
        return this;
    }

    public off<T extends keyof RouterEvent>(
        event: T,
        listener: (event: RouterEvent[T]) => unknown,
        context?: unknown
    ): this {
        this.#eventBus.off(event, listener, context);
        return this;
    }

    public get [Symbol.toStringTag](): string {
        return 'Router';
    }

    protected get debugName(): string {
        return 'router';
    }

    public get version(): number {
        return HAPLOID_ROUTER_VERSION;
    }

    /**
     * Get the only router instance.
     * @returns The only router instance.
     */
    public static getInstance(): Router {
        if (!Router.#instance) {
            Router.#instance = new Router();
        }

        return Router.#instance;
    }

    /**
     * Register a RerouteConsumer instance.
     * @param consumer The RerouteConsumer instance to be registered.
     * @returns If registered successfully.
     */
    public registerConsumer(consumer: RerouteConsumer): boolean {
        this.debug('Call registerConsumer(%O).', consumer);

        /* istanbul ignore if: unnecessary */
        if (this.#rerouteConsumers.includes(consumer)) {
            return false;
        }

        this.#rerouteConsumers.push(consumer);

        return true;
    }

    /**
     * Unregister a RerouteConsumer instance.
     * @param consumer The RerouteConsumer instance to be unregistered.
     * @returns If registered successfully.
     */
    public unregisterConsumer(consumer: RerouteConsumer): boolean {
        this.debug('Call unregisterConsumer(%O).', consumer);

        const idx = this.#rerouteConsumers.indexOf(consumer);
        /* istanbul ignore if: difficult to enter */
        if (idx === -1) {
            return false;
        }

        this.#rerouteConsumers.splice(idx, 1);

        return true;
    }

    public reroute(routerNavigation?: RouterNavigation): void {
        this.debug('reroute(%O).', routerNavigation);
        const navigation: RouterNavigation = routerNavigation || {
            // Not a real navigation.
            // It cannot be cancelled because it's not in #historyQ.
            oldState: this.#history.top.newState,
            oldUrl: this.#history.top.newUrl,
            newState: this.#history.top.newState,
            newUrl: this.#history.top.newUrl,
        };

        const consumersLen = this.#rerouteConsumers.length;

        const cancelOneVoteVeto = new OneVoteVeto<string>(consumersLen);
        const domReadyCounter = new Counter(consumersLen);

        this.#rerouteConsumers.forEach(consumer => {
            const cancelOneVoteVetoController = cancelOneVoteVeto.getNextController();
            const domReadyCounterController = domReadyCounter.getNextController();

            // Trying to be voted, but cannot be sure.
            Promise.resolve(
                consumer.accept(
                    new RerouteDescriptor(navigation, cancelOneVoteVetoController, domReadyCounterController)
                )
            ).then(
                () => {
                    cancelOneVoteVetoController.pass();
                },
                err => {
                    this.debug('Encounter consumer error %O.', err);
                    cancelOneVoteVetoController.pass();
                    domReadyCounterController.count();
                }
            );
        });

        // Veto from any consumer makes this navigation cancelled.
        cancelOneVoteVeto.isFinalVetoed().then(vetoed => {
            if (vetoed === true) {
                this.#cancelNavigation(navigation);

                if (navigation.event) {
                    this.debug('Remove a vetoed event %O.', navigation.event);
                    this.#delayedEvents.discard(navigation.event); // This is not necessary, the cancelled events will not be fired anyway.
                }
            } else {
                this.#confirmNavigation(navigation);

                if (navigation.event) {
                    this.#delayedEvents.approve(navigation.event);
                }

                const redirectUrls = vetoed;

                if (redirectUrls.length > 1) {
                    console.warn('Multiple redirectUrls in conflict:', redirectUrls);
                } else if (redirectUrls.length === 1) {
                    this.debug('Execute redirecting to %s.', redirectUrls[0]);
                    navigateToUrl(redirectUrls[0]);
                }
            }
        });

        // DOM ready must come after all voted.
        domReadyCounter.whenReached().then(() => {
            if (navigation.event) {
                this.#delayedEvents.flushUntil(navigation.event);
            }
        });
    }

    /**
     * Call the original(before patched) history.replace.
     * @param args Same parameters as history.replace.
     * @returns void
     */
    public originalReplace(...args: Parameters<typeof originalReplaceState>): ReturnType<typeof originalReplaceState> {
        return originalReplaceState.call(window.history, ...args);
    }

    /**
     * Call the original(before patched) history.push.
     * @param args Same parameters as history.push.
     * @returns void
     */
    public originalPush(...args: Parameters<typeof originalPushState>): ReturnType<typeof originalPushState> {
        return originalPushState.call(window.history, ...args);
    }

    #cancelNavigation(navigation: RouterNavigation): void {
        if (!this.#history.cancel(navigation)) {
            this.debug(
                'Cannot cancelNavigation(%O), it may not exist in queue or not at the top of queue.',
                navigation
            );
            return;
        }

        this.debug('Reroute back to %s.', this.#history.top.newUrl);

        // Do NOT use history.back() cause it will make history.go() avaliable,
        // which does not match the meaning of cancalation.
        // This doesn't not trigger popstate event.
        this.originalReplace(
            this.#history.top.newState,
            '',
            this.#history.top.newUrl.substring(location.origin.length)
        );

        /* istanbul ignore if: do not enter under TEST */
        if (!UNDER_TEST) {
            // It's not so necessary, just in case.
            navigation.newUrl = location.href;
        }

        // Calling reroute with no parameter is always safe, the result could be one of the followings:
        // (1) cancelled, leading to noop(it doesn't affect history queue)
        // (2) approved, leading to noop(app that should be activated is already activated)
        this.reroute();
    }

    #confirmNavigation(navigation: RouterNavigation): void {
        this.#history.confirm(navigation);
    }

    #emit<T extends keyof RouterEvent>(event: T, payload: RouterEvent[T]): void {
        this.debug('Emit %s with %O.', event, payload);
        // Should not break down.
        try {
            this.#eventBus.emit(event, payload);
        } catch {
            //
        }
    }
}

export type { Router };

export const getUniversalRouter = createUniversalFactory<Router>(
    __HAPLOID_ROUTER__,
    () => Router.getInstance(),
    HAPLOID_ROUTER_VERSION,
    // Sorry, conflict is never allowed for router.
    false
);
