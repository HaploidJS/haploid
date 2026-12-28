/// <reference types="cypress" />

describe('timeouts', () => {
    beforeEach(() => {
        cy.visit('/container-options/timeouts/index.html');
    });

    it(`fails loading when it exceeds the load timeout and recovers on retry`, () => {
        cy.get('body[data-start-error]', { timeout: 10000 }).should('exist');

        cy.window().then(async win => {
            win.slowLifecycle = false;
            await win.activateSlow();
        });

        cy.get('#app').should('have.text', 'mounted');
    });
});
