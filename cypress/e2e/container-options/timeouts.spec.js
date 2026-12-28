/// <reference types="cypress" />

describe('timeouts', () => {
    beforeEach(() => {
        cy.visit('/container-options/timeouts/index.html');
    });

    it(`reports a load timeout instead of hanging`, () => {
        // The 200ms lifecycle resolves slower than the 50ms load timeout, so the
        // start fails and the error surfaces through events and state.
        cy.get('body[data-activate-error]', { timeout: 10000 }).should('exist');
        cy.get('body[data-start-error]').should('exist');
        cy.get('body[data-state]')
            .should('have.attr', 'data-state')
            .and('match', /LOAD_ERROR|SKIP_BECAUSE_BROKEN/);
    });
});
