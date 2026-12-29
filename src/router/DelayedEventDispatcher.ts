import { Debugger } from '../utils/Debugger';
import { registerGlobalPatch, restoreGlobalPatch } from '../utils/globalPatches';


export type RouteEventName = 'popstate' | 'hashchange';

type RoutingEvent = HashChangeEvent | PopStateEvent;

const ROUTING_EVENT_NAMES: ReadonlyArray<string> = ['popstate', 'hashchange'];

interface DelayedEventRecord {
    event: RoutingEvent;
    isCanceled?: boolean;
}

/**
 * Captures listeners registered for routing events and replays them in order
 * once a navigation is approved, skipping the cancelled ones.
 *
 * The browser fires popstate/hashchange synchronously; haploid defers them so
 * consumers can veto a navigation before the app reacts.
 */
export class DelayedEventDispatcher extends Debugger {
    #sequence: DelayedEventRecord[] = [];

    readonly #originalAdd: typeof window.addEventListener;

    readonly #originalRemove: typeof window.removeEventListener;

    #captured: Record<RouteEventName, EventListener[]> = {
        hashchange: [],
        popstate: [],
    };

    constructor() {
        super();

        this.#originalAdd = window.addEventListener;
        this.#originalRemove = window.removeEventListener;
    }

    protected override get debugName(): string {
        return 'router:delayed-events';
    }

    /**
     * The listener APIs before haploid patched them.
     */
    public get originalAdd(): typeof window.addEventListener {
        return this.#originalAdd;
    }

    /**
     * The listener APIs before haploid patched them.
     */
    public get originalRemove(): typeof window.removeEventListener {
        return this.#originalRemove;
    }

    /**
     * Patch window.addEventListener/removeEventListener so routing listeners are
     * captured instead of attached immediately. Idempotent per router.
     */
    public install(): void {
        const captured = this.#captured;
        const originalAdd = this.#originalAdd;
        const originalRemove = this.#originalRemove;

        const patchedAdd = function (
            this: Window,
            ...args: Parameters<typeof window.addEventListener>
        ): ReturnType<typeof window.addEventListener> {
            const [eventName, fn] = args;

            if (typeof fn === 'function') {
                const name = eventName as RouteEventName;

                if (ROUTING_EVENT_NAMES.includes(eventName) && !captured[name].find(listener => listener === fn)) {
                    captured[name].push(fn);
                    return;
                }
            }

            return originalAdd.apply(this, args);
        };

        const patchedRemove = function (
            this: Window,
            ...args: Parameters<typeof window.removeEventListener>
        ): ReturnType<typeof window.removeEventListener> {
            const [eventName, fn] = args;

            if (typeof fn === 'function' && ROUTING_EVENT_NAMES.includes(eventName)) {
                const name = eventName as RouteEventName;
                captured[name] = captured[name].filter(listener => listener !== fn);
                return;
            }

            return originalRemove.apply(this, args);
        };

        // The patches are registered, so that the footprint of haploid on
        // the host window is enumerable and reversible.
        registerGlobalPatch({
            id: 'window.addEventListener',
            install: (): void => {
                window.addEventListener = patchedAdd;
            },
            restore: (): void => {
                window.addEventListener = this.#originalAdd;
            },
        });

        registerGlobalPatch({
            id: 'window.removeEventListener',
            install: (): void => {
                window.removeEventListener = patchedRemove;
            },
            restore: (): void => {
                window.removeEventListener = this.#originalRemove;
            },
        });
    }

    /**
     * Drop every queued event and undo the global listener patch.
     */
    public restore(): void {
        this.#sequence = [];
        this.#captured = { hashchange: [], popstate: [] };

        restoreGlobalPatch('window.addEventListener');
        restoreGlobalPatch('window.removeEventListener');
    }

    public enqueue(event: RoutingEvent): void {
        this.#sequence.push({ event });
    }

    public cancel(event: RoutingEvent): void {
        const record = this.#sequence.find(item => item.event === event);

        if (record) {
            record.isCanceled = true;
        }
    }

    /**
     * Mark an event approved so it may be fired by flushUntil.
     */
    public approve(event: RoutingEvent): void {
        const record = this.#sequence.find(item => item.event === event);

        if (record) {
            record.isCanceled = false;
        }
    }

    /**
     * Drop a queued event without ever firing it.
     */
    public discard(event: RoutingEvent): void {
        this.#sequence = this.#sequence.filter(item => item.event !== event);
    }

    /**
     * Fire every delayed event queued up to and including `event`, except the
     * cancelled ones. See Router's historical comment: only the specified event
     * is guaranteed to be fired, earlier ones may still be cancelled later.
     */
    public flushUntil(event: RoutingEvent): void {
        const idx = this.#sequence.findIndex(item => item.event === event);

        // Should not happen, just in case.
        if (idx === -1) {
            console.warn(`Try to fire a delayed ${event.type} event not queued, this should not happen.`);
            return;
        }

        if (this.#sequence[idx].isCanceled !== false) {
            console.warn('Cannot fire a delayed event which is not approved, this should not happen.', event);
            return;
        }

        let eventsToBeFired = this.#sequence.splice(0, idx + 1);
        this.debug('Events before this one are %O, now remove the ones isCanceled !== false .', eventsToBeFired);
        eventsToBeFired = eventsToBeFired.filter(item => item.isCanceled === false);
        this.debug('Fire delayed events from head to %d: %O.', idx, eventsToBeFired);

        for (const { event: delayed } of eventsToBeFired) {
            const eventType = delayed.type as RouteEventName;

            for (const listener of this.#captured[eventType]) {
                // Do not break down.
                try {
                    listener(delayed);
                } catch {
                    // ignore
                }
            }
        }
    }
}
