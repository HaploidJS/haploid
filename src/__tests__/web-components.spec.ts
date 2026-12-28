import { AppElement, ContainerElement, registerWebComponents } from '../web-components';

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
