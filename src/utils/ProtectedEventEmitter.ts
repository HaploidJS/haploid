import type { EventKey } from './EventBus';

export interface ProtectedEventEmitter<EventMap extends object> {
    on<T extends EventKey<EventMap>>(event: T, listener: (event: EventMap[T]) => unknown, context?: unknown): this;
    once<T extends EventKey<EventMap>>(event: T, listener: (event: EventMap[T]) => unknown, context?: unknown): this;
    off<T extends EventKey<EventMap>>(event: T, listener: (event: EventMap[T]) => unknown, context?: unknown): this;
}
