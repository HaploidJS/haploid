// Single entry for the built-in plugins: keeps their module augmentations and
// bundle reachability in one place. The actual registration list lives in
// internalPlugins.ts.
import './internalPlugins';

export type { App, AppAPI, AppHooks } from './App';
export { AppState } from './AppState';
export { AppDirective } from './AppDirective';
export type { AppEvent } from './App';
export { AppError } from './AppError';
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
    ESEngineOptions,
    IgnoreAsset,
    AppEntry,
    EntryType,
} from './Def';
export * from './Container';
export { ManualContainer } from './ManualContainer';
export { RouterContainer } from './RouterContainer';
export type { CancelationRouterNavigation, RouterAppOptions } from './RouterContainer';
export { navigateToUrl } from './utils/navigateToUrl';
export { type Transformable, normalizeTransformable } from './utils/Transformable';
export type { AppPlugin } from './Plugin';
export type { AssetsMap, FullAssetsMap } from './AssetsMap';
// Cross-bundle shared singletons: even when haploid is loaded more than once,
// every copy must see the same instance. The atomic is exposed for hosts that
// need it; the others are consumed in-package.
export { getUniversalDevTool } from './DevTool';
export type { DevTool } from './DevTool';
export { Atomic, getUniversalAtomic } from './Atomic';
export { getUniversalRouter } from './Router';
export type { Router } from './Router';
export type { RerouteConsumer, RerouteDecision, RerouteContext, NavigationOutcome, RouterNavigation } from './Router';
export { getUniversalGlobalExportResolver } from './GlobalExportResolver';
export type { GlobalExportResolver } from './GlobalExportResolver';

export { registerWebComponents } from './web-components';
export type { ContainerDiagnostics, Decision, DecisionRecord } from './Container';
export { createHub } from './utils/hub';
export type { Hub, HubChannel, HubMessage } from './utils/hub';
export type { ParsedAppOptions, AppElement, ContainerElement } from './web-components';
