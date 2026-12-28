import { ManualContainer } from './haploid.esm.dev.js';

window.container = new ManualContainer({
    name: 'destroy-root',
    root: '#app',
});

window.app = window.container.registerApp({
    name: 'foo',
    lifecycle: {
        mount({ domElement, name }) {
            domElement.textContent = `${name} mounted`;
        },
        unmount({ domElement }) {
            domElement.textContent = '';
        },
    },
});

window.container.on('destroying', () => {
    document.body.setAttribute('data-destroying', '1');
});

window.container.activateApp('foo');
