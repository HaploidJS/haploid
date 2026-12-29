import { AppElement, ContainerElement, registerWebComponents } from '../web-components';
import { delay, waitFor } from '../../spec/test-utils';

const APP_SCRIPT =
    `http://localhost:10810/resolveAssetsFromEntry/assetsMap.js` +
    `?headers=${encodeURIComponent(
        JSON.stringify({ 'Content-Type': 'text/javascript;charset=utf-8' })
    )}&content=${encodeURIComponent(`
        module.exports = {
            bootstrap() {},
            mount() {},
            unmount() {},
        };
    `)}`;

describe('web components', () => {
    it('registers one app element and one container element per environment', () => {
        const first = registerWebComponents();
        const second = registerWebComponents();

        expect(first).toBe(second);
        expect(window.customElements.get(first.App)).toBe(AppElement);
        expect(window.customElements.get(first.Container)).toBe(ContainerElement);
    });

    it('parses every supported attribute of <haploid-app>', () => {
        const names = registerWebComponents();
        const element = document.createElement(names.App) as AppElement;

        element.setAttribute('name', 'foo');
        element.setAttribute('entry', 'https://cdn/foo.js');
        element.setAttribute('safe', '');
        element.setAttribute('sandbox', '');
        element.setAttribute('preload', 'true');
        element.setAttribute('keep-alive', '');
        element.setAttribute('preserve-html', '');
        element.setAttribute('active-when', '/foo');
        element.setAttribute('ignore-asset', 'skip-.*');
        element.setAttribute('ignore-unmount-failure', '');
        element.setAttribute('title', 'Foo');
        element.setAttribute('preset-body-html', '<div></div>');
        element.setAttribute('preset-head-html', '<meta>');
        element.setAttribute('preload-delay', '100');
        element.setAttribute('max-load-retry-times', '3');

        expect(element.getAppOptions()).toMatchObject({
            name: 'foo',
            entry: 'https://cdn/foo.js',
            safe: true,
            sandbox: true,
            preload: true,
            keepAlive: true,
            preserveHTML: true,
            activeWhen: '/foo',
            ignoreAsset: /skip-.*/,
            ignoreUnmountFailure: true,
            title: 'Foo',
            presetBodyHTML: '<div></div>',
            presetHeadHTML: '<meta>',
            preloadDelay: 100,
            maxLoadRetryTimes: 3,
            portalElement: element,
        });
    });

    it('requires a name and an entry', () => {
        const names = registerWebComponents();
        const error = jest.spyOn(console, 'error').mockImplementation(() => {});

        const nameless = document.createElement(names.App) as AppElement;
        nameless.setAttribute('entry', 'x.js');
        expect(nameless.getAppOptions()).toBeNull();

        const entryless = document.createElement(names.App) as AppElement;
        entryless.setAttribute('name', 'foo');
        expect(entryless.getAppOptions()).toBeNull();

        expect(error).toHaveBeenCalledTimes(2);
        error.mockRestore();
    });

    it('mirrors the container events onto the element', async () => {
        const names = registerWebComponents();
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('manual', '');
        container.setAttribute('name', 'root');
        container.setAttribute('current', 'foo');

        const app = document.createElement(names.App) as AppElement;
        app.setAttribute('name', 'foo');
        app.setAttribute('entry', APP_SCRIPT);
        container.append(app);

        const events: string[] = [];
        for (const name of ['appregisteredchange', 'appactivating', 'appactivated', 'destroying']) {
            container.addEventListener(name, () => events.push(name));
        }

        document.body.append(container);
        await waitFor(() => events.includes('appactivated'));

        expect(events).toContain('appregisteredchange');
        expect(events).toContain('appactivating');
        expect(events).toContain('appactivated');

        container.remove();

        expect(events).toContain('destroying');
    });

    it('mirrors the app events onto the app element', async () => {
        const names = registerWebComponents();
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('manual', '');
        container.setAttribute('name', 'root');
        container.setAttribute('current', 'foo');

        const app = document.createElement(names.App) as AppElement;
        app.setAttribute('name', 'foo');
        app.setAttribute('entry', APP_SCRIPT);
        container.append(app);

        const events: string[] = [];
        for (const name of ['beforeload', 'afterload', 'beforestart', 'afterstart', 'statechange']) {
            app.addEventListener(name, () => events.push(name));
        }

        document.body.append(container);
        await waitFor(() => events.includes('afterstart'));

        expect(events).toContain('beforeload');
        expect(events).toContain('afterload');
        expect(events).toContain('beforestart');
        expect(events).toContain('afterstart');
        expect(events).toContain('statechange');

        container.remove();
    });

    it('keeps working with the current attribute after connect', async () => {
        const names = registerWebComponents();
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('manual', '');
        container.setAttribute('name', 'root');

        const app = document.createElement(names.App) as AppElement;
        app.setAttribute('name', 'foo');
        app.setAttribute('entry', APP_SCRIPT);
        container.append(app);

        document.body.append(container);
        await delay(10);

        const activated = jest.fn();
        container.addEventListener('appactivated', activated);

        container.setAttribute('current', 'foo');
        await delay(20);

        expect(activated).toHaveBeenCalled();
        // `current` is the one attribute that keeps working after connect.
        expect(warn).not.toHaveBeenCalled();

        container.remove();
        warn.mockRestore();
    });

    it('warns about the attributes that do not work after connect', async () => {
        const names = registerWebComponents();
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('manual', '');
        container.setAttribute('name', 'root');

        document.body.append(container);
        await delay(10);

        container.setAttribute('fallback-url', '/fallback');

        expect(warn).toHaveBeenCalledWith(expect.stringContaining('fallback-url'));

        container.remove();
        warn.mockRestore();
    });

    it('registers the app children of a router container', async () => {
        const names = registerWebComponents();
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('name', 'root');
        container.setAttribute('max-load-concurrency', '2');
        container.setAttribute('preload', 'true');
        container.setAttribute('fallback-url', '/fallback');

        const app = document.createElement(names.App) as AppElement;
        app.setAttribute('name', 'foo');
        app.setAttribute('entry', APP_SCRIPT);
        app.setAttribute('active-when', '#/foo');
        container.append(app);

        const registered = jest.fn();
        container.addEventListener('appregisteredchange', registered);

        document.body.append(container);
        await delay(10);

        expect(registered).toHaveBeenCalled();

        container.remove();
    });

    it('asks a router app for an active-when attribute', async () => {
        const names = registerWebComponents();
        const error = jest.spyOn(console, 'error').mockImplementation(() => {});
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('name', 'root');

        const app = document.createElement(names.App) as AppElement;
        app.setAttribute('name', 'foo');
        app.setAttribute('entry', APP_SCRIPT);
        container.append(app);

        document.body.append(container);
        await delay(10);

        expect(error).toHaveBeenCalled();

        container.remove();
        error.mockRestore();
    });

    it('creates the container on connect and destroys it on disconnect', () => {
        const names = registerWebComponents();
        const container = document.createElement(names.Container) as ContainerElement;

        container.setAttribute('manual', '');
        container.setAttribute('name', 'root');

        const destroying = jest.fn();
        container.addEventListener('destroying', destroying);

        document.body.append(container);
        expect(container.isConnected).toBe(true);

        container.remove();
        expect(destroying).toHaveBeenCalledTimes(1);
    });
});
