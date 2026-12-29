/**
 * The state of an app.
 *
 * It lives in its own module so that the protocol of a directive (the
 * admission in `AppCoordinator`) can use it without importing the app.
 */
export enum AppState {
    NOT_LOADED = 'NOT_LOADED',
    LOADING_SOURCE_CODE = 'LOADING_SOURCE_CODE',
    NOT_BOOTSTRAPPED = 'NOT_BOOTSTRAPPED',
    BOOTSTRAPPING = 'BOOTSTRAPPING',
    NOT_MOUNTED = 'NOT_MOUNTED',
    MOUNTING = 'MOUNTING',
    MOUNTED = 'MOUNTED',
    UPDATING = 'UPDATING',
    UNMOUNTING = 'UNMOUNTING',
    UNLOADING = 'UNLOADING',
    LOAD_ERROR = 'LOAD_ERROR',
    SKIP_BECAUSE_BROKEN = 'SKIP_BECAUSE_BROKEN',
}
