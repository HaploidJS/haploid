/// <reference types="cypress" />

describe('custom plugin', () => {
    beforeEach(() => {
        cy.visit('/app-options/app-plugin-options/custom-plugin/index.html');
    });

    it(`runs app hooks registered by a custom plugin`, () => {
        cy.get('#app').should('have.text', 'mounted');
        cy.get('body').should('have.attr', 'data-greet', 'hi');
    });
});
