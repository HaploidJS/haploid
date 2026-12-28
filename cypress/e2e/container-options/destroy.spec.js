/// <reference types="cypress" />

describe('container destroy', () => {
    beforeEach(() => {
        cy.visit('/container-options/destroy/index.html');
    });

    it(`unloads every app before closing`, () => {
        cy.get('#app').should('have.text', 'foo mounted');

        cy.window().then(async win => {
            await win.container.destroy();
        });

        cy.get('#app').should('have.text', '');
        cy.get('body').should('have.attr', 'data-unloaded', '1');
        cy.window().its('container.isDestroyed').should('be.true');
    });
});
