import './plugins/AttachDOMPlugin';
import './plugins/IgnoreUnmountFailurePlugin';
import './plugins/LoadFromAssetsMapPlugin';
import './plugins/LoadFromEntryPlugin';
import './plugins/PreloadPlugin';
import './plugins/RetryLoadingSourceCodePlugin';
import './plugins/SafeModePlugin';

export type { App, AppAPI, AppHooks } from './App';
export { AppState } from './App';
export type { AppEvent } from './App';
export type { LifecycleEvent, LifecycleHistory } from './Lifecycle';
export { SKIP_DEFAULT_LIFECYCLE } from './Lifecycle';
export type { Lifecycle, LifecycleAPI } from './Lifecycle';
export type {
    AppOptions,
    DocumentOptions,
    WindowOptions,
    LifecycleOptions,
    AppPluginOptions,
    AppPluginOptionsWithGeneric,
    FixedLifecycleProps,
    AppLocation,
    LifecycleFn,
    LifecycleFns,
    AppTimeouts,
    Activity,
    ActivityFn,
    KeepAlive,
    Sandbox,
    ResourceFetchingOptions,
    JSExportType,
} from './Def';
export * from './Container';
export { ManualContainer } from './ManualContainer';
export { RouterContainer } from './RouterContainer';
export type { CancelationRouterNavigation, RouterAppOptions } from './RouterContainer';
export { navigateToUrl } from './utils/navigateToUrl';
export { type Transformable, normalizeTransformable } from './utils/Transformable';
export type { AppPlugin } from './Plugin';
export type { AssetsMap, FullAssetsMap } from './AssetsMap';
export { getUniversalDevTool } from './DevTool';
export type { DevTool } from './DevTool';
export { Atomic, getUniversalAtomic } from './Atomic';
export { getUniversalRouter } from './Router';
export type { Router } from './Router';
export { getUniversalGlobalExportResolver } from './GlobalExportResolver';
export type { GlobalExportResolver } from './GlobalExportResolver';

export { registerWebComponents } from './web-components';
export type { ParsedAppOptions, AppElement, ContainerElement } from './web-components';
