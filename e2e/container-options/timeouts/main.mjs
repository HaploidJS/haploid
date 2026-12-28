import { ManualContainer } from './haploid.esm.dev.js';

// Flip to false after the first (too slow) attempt to make the retry succeed.
window.slowLifecycle = true;

window.container = new ManualContainer({
    name: 'timeouts-root',
    root: '#app',
    timeouts: {
        load: 50,
        bootstrap: 1000,
        mount: 1000,
        update: 1000,
        unmount: 1000,
    },
});

window.app = window.container.registerApp({
    name: 'slow',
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
            }, window.slowLifecycle ? 200 : 0);
        }),
});

window.app.on('starterror', error => {
    document.body.setAttribute('data-start-error', error.message);
});

window.activateSlow = () => window.container.activateApp('slow').catch(() => {});
