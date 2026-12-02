import { api, reset, visitAs } from './helpers';

describe('Directorio, actividad social y publicaciones', () => {
  beforeEach(reset);

  it('permite buscar artistas públicos y pide sesión para seguir o leer el feed personal', () => {
    cy.visit('/artists?tab=directory');
    cy.get('input[placeholder="Escribí un nombre"]').type('Banda QA');
    cy.contains('h2', 'Banda QA').should('be.visible');
    cy.contains('h2', 'Otro Artista QA').should('not.exist');
    cy.contains('h2', 'Banda QA').click();
    cy.location('pathname').should('match', /^\/profile\/id\//);
    cy.get('button[aria-label="Seguir usuario"]').click();
    cy.location('pathname').should('eq', '/login');
    cy.visit('/artists?tab=following');
    cy.contains('Iniciá sesión para ver publicaciones').should('be.visible');
  });

  it('publica, edita y borra en el perfil del artista y refleja los cambios en el feed', function () {
    const { artist } = this.fixtures.users;
    visitAs('/profile/me?tab=publicaciones', artist);
    cy.contains('button', 'Crear publicación').click();
    cy.contains('form', 'Nueva publicación').within(() => {
      cy.contains('button', /^Publicar$/).click();
      cy.get('[role="alert"]').should('be.visible');
      cy.get('textarea').type('Fechas de la banda en noviembre');
      cy.contains('button', /^Publicar$/).click();
    });
    cy.contains('article', 'Fechas de la banda en noviembre').within(() => cy.contains('button', 'Editar').click());
    cy.contains('form', 'Editar publicación').within(() => {
      cy.get('textarea').clear().type('Fechas actualizadas de la banda');
      cy.contains('button', 'Guardar cambios').click();
    });
    cy.visit('/artists');
    cy.contains('article', 'Fechas actualizadas de la banda').should('be.visible');
    cy.visit('/profile/me?tab=publicaciones');
    cy.contains('article', 'Fechas actualizadas de la banda').within(() => cy.contains('button', 'Eliminar').click());
    cy.contains('article', 'Fechas actualizadas de la banda').should('not.exist');
    cy.reload();
    cy.contains('Fechas actualizadas de la banda').should('not.exist');
  });

  it('sigue a un artista, ve su feed y quita su reacción y seguimiento', function () {
    const { fan, artist } = this.fixtures.users;
    api('POST', '/posts', artist, { text: 'Anuncio de la banda' });
    visitAs('/profile/artist', fan);
    cy.get('button[aria-label="Seguir usuario"]').click();
    cy.get('button[aria-label="Dejar de seguir"]').should('be.visible');
    cy.reload();
    cy.get('button[aria-label="Dejar de seguir"]').should('be.visible');
    cy.visit('/profile/artist/followers');
    cy.contains('Fan QA').should('be.visible');
    cy.visit('/artists?tab=following');
    cy.contains('article', 'Anuncio de la banda').within(() => {
      cy.get('button[aria-label="Corazón, 0 reacciones"]').click();
      cy.get('button[aria-label="Corazón, 1 reacciones"]').should('have.attr', 'aria-pressed', 'true');
    });
    cy.reload();
    cy.contains('article', 'Anuncio de la banda').within(() => {
      cy.get('button[aria-label="Corazón, 1 reacciones"]').should('have.attr', 'aria-pressed', 'true').click();
      cy.get('button[aria-label="Corazón, 0 reacciones"]').should('have.attr', 'aria-pressed', 'false');
    });
    cy.visit('/profile/artist');
    cy.get('button[aria-label="Dejar de seguir"]').click();
    cy.get('button[aria-label="Seguir usuario"]').should('be.visible');
    cy.visit('/artists?tab=following');
    cy.contains('Anuncio de la banda').should('not.exist');
  });
});
