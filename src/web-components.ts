import { RouterContainer, RouterAppOptions } from './RouterContainer';
import { ManualContainer } from './ManualContainer';
import type { AppOptions } from './Def';
import { Container, type ContainerEvent } from './Container';
import type { AppAPI, AppEvent } from './App';
import type { ProtectedEventEmitter } from './utils/ProtectedEventEmitter';

import { getAvaliableCustomElementName } from './utils/getAvaliableCustomElementName';
import { parsePreloadAttribute } from './utils/preload';

/**
 * How the events of a container are mirrored onto its element.
 *
 * One table: the type forces a row for every event of `ContainerEvent`, so
 * adding an event cannot leave the element behind.
 */
const CONTAINER_EVENT_MIRROR: { [K in keyof ContainerEvent]: (payload: ContainerEvent[K]) => unknown } = {
    appactivating: ({ appname }) => ({ appname }),
    appactivated: ({ appname }) => ({ appname }),
    appactivateerror: ({ appname, error }) => ({ appname, error }),
    noappactivated: () => ({}),
    appregisteredchange: () => ({}),
    appregistererror: ({ error }) => ({ error }),
    destroying: () => ({}),
    destroyed: () => ({}),
};

/**
 * How the events of an app are mirrored onto its element.
 */
const APP_EVENT_MIRROR: { [K in keyof AppEvent]: (payload: AppEvent[K]) => unknown } = {
    statechange: ({ prevState, nextState }) => ({ prevState, nextState }),
    beforeload: () => ({}),
    afterload: () => ({}),
    loaderror: error => error,
    beforestart: () => ({}),
    afterstart: () => ({}),
    starterror: error => error,
    beforestop: () => ({}),
    afterstop: () => ({}),
    stoperror: error => error,
    beforeupdate: () => ({}),
    afterupdate: () => ({}),
    updateerror: error => error,
    beforeunload: () => ({}),
    afterunload: () => ({}),
    unloaderror: error => error,
};

/**
 * Mirror the events of an emitter onto an element as CustomEvents.
 */
function mirrorEvents<EventMap extends object>(
    emitter: ProtectedEventEmitter<EventMap>,
    target: EventTarget,
    mirror: { [K in keyof EventMap]: (payload: EventMap[K]) => unknown }
): void {
    for (const name of Object.keys(mirror) as Array<Extract<keyof EventMap, string>>) {
        const map = (mirror as Record<string, (payload: unknown) => unknown>)[name];

        emitter.on(name, (payload): void => {
            target.dispatchEvent(
                new CustomEvent(name, {
                    detail: map(payload),
                })
            );
        });
    }
}

export type ParsedAppOptions = AppOptions<unknown> & Partial<RouterAppOptions>;

export class AppElement extends HTMLElement {
    public getAppOptions(): ParsedAppOptions | null {
        const name = this.getAttribute('name');
        const safe = this.hasAttribute('safe');
        const entry = this.getAttribute('entry');
        const sandbox = this.hasAttribute('sandbox');
        const preload = this.hasAttribute('preload');
        const keepAlive = this.hasAttribute('keep-alive');
        const preserveHTML = this.hasAttribute('preserve-html');
        const activeWhen = this.getAttribute('active-when');
        const ignoreAsset = this.getAttribute('ignore-asset');
        const ignoreUnmountFailure = this.hasAttribute('ignore-unmount-failure');

        if (!name) {
            console.error(this, 'needs a name attribute.');
            return null;
        }

        if (!entry) {
            console.error(this, 'needs an entry attribute.');
            return null;
        }

        const appOptions: ParsedAppOptions = {
            name,
            entry,
            portalElement: this,
        };

        if (sandbox) {
            appOptions.sandbox = sandbox;
        }

        if (keepAlive) {
            appOptions.keepAlive = keepAlive;
        }

        if (preload) {
            appOptions.preload = preload;
        }

        if (safe) {
            appOptions.safe = safe;
        }

        if (ignoreUnmountFailure) {
            appOptions.ignoreUnmountFailure = ignoreUnmountFailure;
        }

        if (this.hasAttribute('title')) {
            appOptions.title = this.getAttribute('title') ?? '';
        }

        if (preserveHTML) {
            appOptions.preserveHTML = true;
        }

        if (this.hasAttribute('preset-body-html')) {
            appOptions.presetBodyHTML = this.getAttribute('preset-body-html') ?? '';
        }

        if (this.hasAttribute('preset-head-html')) {
            appOptions.presetHeadHTML = this.getAttribute('preset-head-html') ?? '';
        }

        if (ignoreAsset) {
            appOptions.ignoreAsset = RegExp(ignoreAsset);
        }

        if (this.hasAttribute('preload-delay')) {
            appOptions.preloadDelay = Number(this.getAttribute('preload-delay'));
        }

        if (this.hasAttribute('max-load-retry-times')) {
            appOptions.maxLoadRetryTimes = Number(this.getAttribute('max-load-retry-times'));
        }

        if (activeWhen) {
            appOptions.activeWhen = activeWhen;
        }
        return appOptions;
    }
}

export class ContainerElement extends HTMLElement {
    #container: Container<unknown, unknown> | null = null;

    constructor() {
        super();
    }

    private static get observedAttributes(): string[] {
        return [
            'current',
            'name',
            'manual',
            'fallback-url',
            'disable-app-conflict-warning',
            'preload',
            'max-load-concurrency',
        ];
    }

    private init(): Container<unknown, unknown> {
        const name = this.getAttribute('name');
        const manual = this.hasAttribute('manual');
        const fallbackUrl = this.getAttribute('fallback-url');
        const disableAppConflictWarning = this.hasAttribute('disable-app-conflict-warning');
        const maxLoadConcurrency = parseInt(this.getAttribute('max-load-concurrency') ?? '', 10);

        const options = {
            name: name ?? 'anonymous',
            root: this,
            disableAppConflictWarning,
        };

        if (fallbackUrl) {
            Reflect.defineProperty(options, 'fallbackUrl', {
                value: fallbackUrl,
                configurable: true,
                enumerable: true,
                writable: true,
            });
        }

        if (!isNaN(maxLoadConcurrency)) {
            Reflect.defineProperty(options, 'maxLoadConcurrency', {
                value: maxLoadConcurrency,
                configurable: true,
                enumerable: true,
                writable: true,
            });
        }

        if (this.hasAttribute('preload')) {
            const preloadVal = parsePreloadAttribute(this.getAttribute('preload'));

            if ('undefined' !== typeof preloadVal)
                Reflect.defineProperty(options, 'preload', {
                    value: preloadVal,
                    configurable: true,
                    enumerable: true,
                    writable: true,
                });
        }

        const container = new (manual ? ManualContainer : RouterContainer)(options);

        mirrorEvents(container, this, CONTAINER_EVENT_MIRROR);

        const nodes: AppElement[] = Array.from(this.children).filter(
            (node): node is AppElement => node instanceof AppElement
        );

        for (const node of nodes) {
            const appOptions = node.getAppOptions();

            if (!appOptions) continue;

            let appAPI: AppAPI<unknown, unknown>;

            if (manual) {
                appAPI = (container as ManualContainer).registerApp(appOptions);
            } else {
                if (!appOptions.activeWhen) {
                    console.error(node, 'needs an active-when attribute.');
                    continue;
                }

                appAPI = (container as RouterContainer).registerApp(
                    appOptions as AppOptions<unknown> & RouterAppOptions
                );
            }

            mirrorEvents(appAPI, node, APP_EVENT_MIRROR);
        }

        return container;
    }

    protected connectedCallback(): void {
        this.#container = this.init();

        if (this.#container instanceof RouterContainer) {
            this.#container.run();
        } else if (this.#container instanceof ManualContainer) {
            this.#container.activateApp(this.getAttribute('current'));
        }
    }

    protected disconnectedCallback(): void {
        this.#container?.destroy();
        this.#container = null;
    }

    protected attributeChangedCallback(name: string, oldValue: string, newValue: string): void {
        if (!this.#container) {
            return;
        }

        // `current` is the only attribute that keeps working after connect.
        if ('current' === name && this.#container instanceof ManualContainer) {
            void this.#container.activateApp(newValue);
            return;
        }

        console.warn(
            `Attribute changed of ${name} does not work after this <${this.tagName.toLowerCase()}> has been connected.`
        );
    }
}

type RegisteredCustomElements = { App: string; Container: string };

let savedRegisteredCustomElements: RegisteredCustomElements | null;

export function registerWebComponents(): RegisteredCustomElements {
    if (savedRegisteredCustomElements) return savedRegisteredCustomElements;

    const App = getAvaliableCustomElementName('haploid-app');
    const Container = getAvaliableCustomElementName('haploid-container');
    window.customElements.define(App, AppElement);
    window.customElements.define(Container, ContainerElement);

    return (savedRegisteredCustomElements = { App, Container });
}
