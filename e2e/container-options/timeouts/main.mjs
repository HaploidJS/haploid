import { ManualContainer } from './haploid.esm.dev.js';

// The lifecycle resolves after 200ms while `load` times out at 50ms.
window.container = new ManualContainer({
    name: 'timeouts-root',
    root: '#app',
});

window.app = window.container.registerApp({
    name: 'slow',
    // Timeouts are an app option, not a container option.
    timeouts: {
        load: 50,
        bootstrap: 1000,
        mount: 1000,
        update: 1000,
        unmount: 1000,
    },
    lifecycle: () =>
        new Promise(resolve => {
            setTimeout(() => {
                resolve({
                    mount({ domElement }) {
                        domElement.textContent = 'mounted';
                    },
                    unmount({ domElement }) {
                        domElement.textContent = '';
                    },
                });
            }, 200);
        }),
});

window.app.on('statechange', ({ nextState }) => {
    document.body.setAttribute('data-state', nextState);
});

window.app.on('starterror', error => {
    document.body.setAttribute('data-start-error', error.message);
});

window.container.on('appactivateerror', ({ error }) => {
    document.body.setAttribute('data-activate-error', error.message);
});

window.container.activateApp('slow').catch(() => {});
