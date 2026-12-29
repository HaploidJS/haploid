import EventEmitter from 'eventemitter3';

import { Debugger } from './Debugger';
import type { ProtectedEventEmitter } from './ProtectedEventEmitter';

/**
 * The shape of an event map: an object whose keys are event names.
 */
export type EventMap = object;

/**
 * The names of the events of an event map.
 */
export type EventKey<Events extends EventMap> = keyof Events & string;

/**
 * The event bus shared by everything in haploid that emits events.
 *
 * It hides three things that used to be written out once per class:
 *
 * - the underlying emitter;
 * - the rule that a broken listener must never break the emitter;
 * - the bridge that turns hooks into events (see `bridgeHooksToEvents`).
 *
 * The interface is `ProtectedEventEmitter`: on / once / off. Everything else
 * is implementation.
 */
export abstract class EventBus<Events extends EventMap> extends Debugger implements ProtectedEventEmitter<Events> {
    /**
     * The emitter is typed loosely on purpose: the payload types are carried
     * by the interface of this class, not by the emitter underneath.
     */
    readonly #emitter = new EventEmitter<Record<string, (...args: any[]) => void>>();

    public on<T extends EventKey<Events>>(event: T, listener: (event: Events[T]) => unknown, context?: unknown): this {
        this.#emitter.on(event, listener, context);
        return this;
    }

    public once<T extends EventKey<Events>>(
        event: T,
        listener: (event: Events[T]) => unknown,
        context?: unknown
    ): this {
        this.#emitter.once(event, listener, context);
        return this;
    }

    public off<T extends EventKey<Events>>(event: T, listener: (event: Events[T]) => unknown, context?: unknown): this {
        this.#emitter.off(event, listener, context);
        return this;
    }

    /**
     * Emit an event. A listener that throws is ignored: an event must never
     * break down the thing that emitted it.
     */
    protected emit<T extends EventKey<Events>>(event: T, payload: Events[T]): void {
        this.debug('Emit %s with %O.', event, payload);
        // Should not break down.
        try {
            this.#emitter.emit(event, payload);
        } catch {
            //
        }
    }

    /**
     * Drop every listener. Used when the emitter is going away.
     */
    protected removeAllEventListeners(): void {
        this.#emitter.removeAllListeners();
    }
}

/**
 * Which hooks are also events.
 *
 * One row per hook: a hook that maps to an event is emitted under that event
 * name when it fires, a hook that maps to null is not. The type is what makes
 * the table trustworthy - a hook without an event twin cannot be given an
 * event name, and a new hook forces a new row.
 */
export type HookEventTable<Hooks extends object, Events extends EventMap> = {
    [K in keyof Hooks]: K extends keyof Events ? K : null;
};

/**
 * Forward the hooks that have a public event twin to the event bus.
 *
 * The table says which hooks are bridged, so the correspondence is read in
 * one place instead of being inferred from a naming convention.
 */
export function bridgeHooksToEvents<Hooks extends object, Events extends EventMap>(
    hooks: Hooks,
    emit: (event: keyof Events, payload: Events[keyof Events]) => void,
    debugName: string,
    table: HookEventTable<Hooks, Events>
): void {
    for (const hookName of Object.keys(table) as Array<keyof Hooks>) {
        const eventName = table[hookName];

        if (null === eventName) {
            continue;
        }

        const hook = hooks[hookName] as { tap(name: string, fn: (arg: unknown) => void): void };

        hook.tap(debugName, (arg: unknown): void => {
            emit(eventName as keyof Events, arg as Events[keyof Events]);
        });
    }
}
