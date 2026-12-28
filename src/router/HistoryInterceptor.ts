import { Debugger } from '../utils/Debugger';

import type { RouterNavigation } from './types';

type RoutingEvent = HashChangeEvent | PopStateEvent;

type HistoryPushOrReplace = typeof history.pushState | typeof history.replaceState;

const originalReplaceState = window.history.replaceState;
const originalPushState = window.history.pushState;

export interface HistoryInterceptorOptions {
    /**
     * Newest confirmed navigation, used as the "old" side of a change.
     */
    getCurrentEntry: () => RouterNavigation;
    /**
     * Called for every real navigation change (duplicates are filtered out).
     */
    onNavigation: (navigation: RouterNavigation) => void;
    /**
     * Dead-loop detection for programmatic push/replace.
     */
    smellsLikeDead: (url: string) => boolean;
    onDeadLoop: () => void;
}

/**
 * Owns the global side effects of routing: patching history.pushState /
 * replaceState and capturing popstate / hashchange, turning them into
 * RouterNavigation records without touching consumers.
 */
export class HistoryInterceptor extends Debugger {
    readonly #getCurrentEntry: () => RouterNavigation;
    readonly #onNavigation: (navigation: RouterNavigation) => void;
    readonly #smellsLikeDead: (url: string) => boolean;
    readonly #onDeadLoop: () => void;

    #routingHandler: ((event: RoutingEvent) => void) | null = null;

    constructor(options: HistoryInterceptorOptions) {
        super();

        this.#getCurrentEntry = options.getCurrentEntry;
        this.#onNavigation = options.onNavigation;
        this.#smellsLikeDead = options.smellsLikeDead;
        this.#onDeadLoop = options.onDeadLoop;
    }

    protected override get debugName(): string {
        return 'router:history-interceptor';
    }

    public install(): void {
        // 💡 Notice that assigning to location.hash will also fire a "popstate" event.
        const onPopStateOrHashChange = (event: RoutingEvent): void => {
            this.debug('Captured onPopStateOrHashChange(%O)', event);

            const current = this.#getCurrentEntry();
            const oldUrl = current.newUrl;
            const oldState = current.newState;
            const newUrl = window.location.href;
            const newState = window.history.state;

            // This prevents from firing duplicated events.
            if (newUrl === oldUrl && newState === oldState && event.type === current.event?.type) {
                this.debug(
                    'Url(%s) and state(%O) are duplicated between two %s events, ignore it.',
                    newUrl,
                    newState,
                    event.type
                );
                return;
            }

            this.#onNavigation({
                newUrl,
                newState,
                oldUrl,
                oldState,
                event,
            });
        };

        // respect to single-spa
        const debug = this.debug;
        const smellsLikeDead = this.#smellsLikeDead;
        const onDeadLoop = this.#onDeadLoop;

        const patchedUpdateState = (updateState: HistoryPushOrReplace, name: string): HistoryPushOrReplace =>
            function (this: History, ...args: Parameters<HistoryPushOrReplace>): ReturnType<HistoryPushOrReplace> {
                const urlBefore = window.location.href;
                const result = updateState.apply(this, args);
                const urlAfter = window.location.href;
                const stateAfter = window.history.state;

                debug('Detected a %s(%s) under %s, result in %s.', name, args[2], urlBefore, urlAfter);

                if (window.__HAPLOID_DISABLE_DEADLOOP_DETECT__ !== true && smellsLikeDead(urlAfter)) {
                    console.warn(
                        `❗️❗️❗️ A dead loop detected, this ${name}(${stateAfter}, '', '${urlAfter}') is abandoned.`
                    );
                    onDeadLoop();
                    return result;
                }

                if (urlBefore !== urlAfter) {
                    debug('Dispatch a popstate.');
                    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
                } else {
                    debug('Ignore this %s due to duplicated url %s.', name, urlAfter);
                }

                return result;
            } as HistoryPushOrReplace;

        // Registered before the dispatcher patches window.addEventListener, so
        // the router's own listeners stay out of the captured set.
        window.addEventListener('popstate', onPopStateOrHashChange);
        window.addEventListener('hashchange', onPopStateOrHashChange);
        this.#routingHandler = onPopStateOrHashChange;

        window.history.pushState = patchedUpdateState(originalPushState, 'history.pushState');
        window.history.replaceState = patchedUpdateState(originalReplaceState, 'history.replaceState');
    }

    /**
     * Remove the captured routing listeners and restore the patched history APIs.
     */
    public restore(): void {
        if (this.#routingHandler) {
            // Callers restore the dispatcher first, so these are the native methods again.
            window.removeEventListener('popstate', this.#routingHandler);
            window.removeEventListener('hashchange', this.#routingHandler);
            this.#routingHandler = null;
        }

        window.history.pushState = originalPushState;
        window.history.replaceState = originalReplaceState;
    }
}
