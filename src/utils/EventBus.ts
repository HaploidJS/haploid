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
 * Forward the hooks that have a public event twin to the event bus.
 *
 * A hook named "before*", "after*" or "*error" has an event of the same
 * name; the rule lives here so that adding an event does not mean
 * remembering to add the bridge again.
 */
export function bridgeHooksToEvents<Events extends EventMap>(
    hooks: Record<string, unknown>,
    emit: (event: keyof Events, payload: Events[keyof Events]) => void,
    debugName: string
): void {
    for (const key of Object.keys(hooks)) {
        if (!/(^before|^after|error$)/.test(key)) {
            continue;
        }

        const hook = hooks[key] as { tap(name: string, fn: (arg: unknown) => void): void };

        hook.tap(debugName, (arg: unknown): void => {
            emit(key as keyof Events, arg as Events[keyof Events]);
        });
    }
}
