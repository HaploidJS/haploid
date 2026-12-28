import { ManualContainer } from './haploid.esm.dev.js';

window.container = new ManualContainer({
    name: 'custom-plugin-root',
    root: '#app',
});

window.container.registerApps(
    [
        {
            name: 'foo',
            lifecycle: {
                mount({ domElement }) {
                    domElement.textContent = 'mounted';
                },
                unmount({ domElement }) {
                    domElement.textContent = '';
                },
            },
        },
    ],
    [
        [
            'GreetPlugin',
            ({ app }) => {
                app.hooks.afterstart.tap('GreetPlugin', () => {
                    document.body.setAttribute('data-greet', 'hi');
                });
            },
        ],
    ]
);

window.container.activateApp('foo');
