import { MinesweeperQueue } from '../MinesweeperQueue';

import type { RouterNavigation } from './types';

/**
 * The cancellable navigation history. Only the tail matters: cancelling the
 * top navigation rolls back to it.
 */
export class NavigationHistory {
    readonly #queue: MinesweeperQueue<RouterNavigation>;

    constructor(initial: RouterNavigation) {
        this.#queue = new MinesweeperQueue<RouterNavigation>([initial]);
    }

    /**
     * Newest confirmed navigation.
     */
    get top(): RouterNavigation {
        return this.#queue.top;
    }

    public current(): RouterNavigation {
        return this.#queue.top;
    }

    public record(navigation: RouterNavigation): void {
        this.#queue.add(navigation);
    }

    /**
     * Cancel a navigation; returns false when it is not in the queue or not at
     * the top anymore.
     */
    public cancel(navigation: RouterNavigation): boolean {
        return this.#queue.cancelElement(navigation);
    }

    public confirm(navigation: RouterNavigation): void {
        this.#queue.confirmElement(navigation);
    }
}
