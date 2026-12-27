/**
 * A routing event plus its cancellation flag. Kept beside the navigation
 * record so delayed dispatch can skip cancelled ones.
 */
export interface CancelableEventRecord {
    event: HashChangeEvent | PopStateEvent;
    isCanceled?: boolean;
}

export interface RouterNavigation extends Partial<CancelableEventRecord> {
    newUrl: string;
    newState: unknown;
    oldUrl: string;
    oldState: unknown;
}
