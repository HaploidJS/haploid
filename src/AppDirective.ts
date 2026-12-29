/**
 * The directive that is currently in charge of an app.
 *
 * It lives in its own module so that the protocol of a directive (the wait
 * order in `InFlightWork`, the decision in `AppCoordinator`) can use it
 * without importing the app.
 */
export enum AppDirective {
    IDLE = 'idle',
    START = 'start',
    STOP = 'stop',
    UPDATE = 'update',
    UNLOAD = 'unload',
}
