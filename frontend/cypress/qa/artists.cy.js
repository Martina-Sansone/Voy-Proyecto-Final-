import { api, reset, testImage, visitAs } from './helpers';

describe('Directorio, actividad social y publicaciones', () => {
  beforeEach(reset);

  it('reutiliza los destacados al volver del directorio', function () {
    cy.intercept({ method: 'GET', pathname: '/api/users/artists', query: { sort: 'popular' } }).as('highlights');
    cy.intercept({ method: 'GET', pathname: '/api/users/artists', query: { sort: 'name' } }).as('directory');
    cy.intercept({ method: 'GET', pathname: '/api/events', query: { limit: '3' } }).as('highlightsEvents');
    visitAs('/artists', this.fixtures.users.fan);
    cy.wait(['@highlights', '@highlightsEvents']);
    cy.contains('nav a', 'Directorio').click();
    cy.wait('@directory');
    cy.contains('nav a', 'Descubrir').click();
    cy.get('[aria-label="Destacados de la escena"]').contains('Banda QA').should('be.visible');
    cy.get('@highlights.all').should('have.length', 1);
    cy.get('@highlightsEvents.all').should('have.length', 1);
  });

  it('permite buscar artistas públicos y ofrece la acción correspondiente en el feed personal vacío', function () {
    cy.visit('/artists?tab=directory');
    cy.get('input[placeholder="Escribí un nombre"]').type('Banda QA');
    cy.contains('h2', 'Banda QA').should('be.visible');
    cy.contains('h2', 'Otro Artista QA').should('not.exist');
    cy.contains('h2', 'Banda QA').click();
    cy.location('pathname').should('match', /^\/profile\/id\//);
    cy.get('button[aria-label="Seguir usuario"]').click();
    cy.location('pathname').should('eq', '/login');
    cy.visit('/artists?tab=following');
    cy.get('[aria-label="Seguí la movida"]').contains('a', 'Iniciar sesión').click();
    cy.location('pathname').should('eq', '/login');
    cy.window().its('history.state.usr.from.search').should('eq', '?tab=following');
    visitAs('/artists?tab=following', this.fixtures.users.fan);
    cy.get('[aria-label="Tu feed todavía está vacío"]').contains('a', 'Descubrí artistas').click();
    cy.location('search').should('eq', '?tab=discover');
  });

  it('lista solo las próximas fechas vinculadas y retira un show al cancelarlo', function () {
    const { events, users } = this.fixtures;
    cy.visit('/profile/artist?tab=pr%C3%B3ximos%20shows');
    cy.contains('Festival QA').should('be.visible');
    cy.contains('Show Pasado QA').should('not.exist');
    cy.contains('Shows pasados y cancelados').should('not.exist');
    api('PATCH', '/events/' + events.paid + '/cancel', users.producer);
    cy.reload();
    cy.contains('Show Gratis QA').should('be.visible');
    cy.contains('Festival QA').should('not.exist');
    cy.visit('/profile/guest?tab=pr%C3%B3ximos%20shows');
    cy.contains('Todavía no hay fechas anunciadas').should('be.visible');
    cy.contains('a', 'Ver cartelera').should('have.attr', 'href', '/events');
    visitAs('/profile/me?tab=pr%C3%B3ximos%20shows', users.guest);
    cy.get('[aria-label="Shows del artista"]').contains('button', 'Crear publicación').click();
    cy.contains('form', 'Nueva publicación').should('be.visible');
  });

  it('publica, edita y borra en el perfil del artista y refleja los cambios en el feed', function () {
    const { artist, fan } = this.fixtures.users;
    const publicPosts = '/profile/artist?tab=publicaciones';
    cy.visit(publicPosts);
    cy.contains('h2', 'Este artista todavía no publicó').should('be.visible');
    cy.contains('a', 'Registrarme').click();
    cy.location('pathname').should('eq', '/register');

    visitAs(publicPosts, fan);
    cy.contains('h2', 'Este artista todavía no publicó').should('be.visible');
    cy.contains('a', 'Registrarme').should('not.exist');
    cy.contains('button', 'Crear mi primera publicación').should('not.exist');

    visitAs('/profile/me?tab=publicaciones', artist);
    cy.contains('h2', 'Todavía no publicaste nada').should('be.visible');
    cy.contains('button', 'Crear mi primera publicación').click();
    cy.contains('form', 'Nueva publicación').within(() => {
      cy.get('textarea').should('be.focused');
      cy.contains('button', /^Publicar$/).click();
      cy.get('[role="alert"]').should('be.visible');
      cy.get('textarea').type('Fechas de la banda en noviembre');
      cy.get('input[type="file"][aria-label="Adjuntar imágenes"]').should('not.be.visible')
        .selectFile([testImage('ensayo.png'), testImage('recital.png')], { force: true });
      cy.get('img[alt="ensayo.png"], img[alt="recital.png"]').should('have.length', 2);
      cy.contains('button', /^Publicar$/).click();
    });
    cy.contains('h2', 'Todavía no publicaste nada').should('not.exist');
    cy.contains('article', 'Fechas de la banda en noviembre').within(() => {
      cy.get('img[alt^="Imagen "]').should('have.length', 2);
      cy.contains('button', 'Editar').click();
    });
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

  it('publica una encuesta y permite al fan votar y cambiar su elección', function () {
    const { artist, fan } = this.fixtures.users;
    const question = '¿Qué tema quieren escuchar?';
    visitAs('/profile/me?tab=publicaciones', artist);
    cy.contains('button', 'Crear publicación').click();
    cy.contains('button', 'Agregar encuesta').click();
    cy.contains('label', 'Pregunta').find('input').type(question);
    cy.contains('label', 'Opción 1').find('input').type('Tema nuevo');
    cy.contains('button', /^Publicar$/).click();
    cy.contains('[role="alert"]', 'completá todas las opciones').should('be.visible');
    cy.contains('label', 'Opción 2').find('input').type('Un acústico');
    cy.contains('button', 'Agregar opción').click();
    cy.contains('label', 'Opción 3').find('input').type('Una versión');
    cy.get('[aria-label="Así se va a ver en el feed"]').within(() => {
      cy.contains(question).should('be.visible');
      cy.contains('button', 'Una versión').should('be.disabled');
    });
    cy.contains('button', /^Publicar$/).click();
    cy.contains('article', question).within(() => {
      cy.contains('0 votos').should('be.visible');
      cy.contains('button', 'Tema nuevo').should('not.exist');
    });

    visitAs('/profile/artist?tab=publicaciones', fan);
    cy.contains('article', question).within(() => {
      cy.contains('button', 'Tema nuevo').click();
      cy.contains('button', 'Tema nuevo').should('have.attr', 'aria-pressed', 'true');
      cy.contains('button', 'Tema nuevo').should('contain.text', '100%');
      cy.contains('button', 'Un acústico').click();
      cy.contains('button', 'Un acústico').should('have.attr', 'aria-pressed', 'true');
      cy.contains('1 voto').should('be.visible');
    });
    cy.reload();
    cy.contains('article', question).within(() => {
      cy.contains('button', 'Un acústico').should('have.attr', 'aria-pressed', 'true');
      cy.contains('button', 'Un acústico').should('contain.text', '100%');
      cy.contains('button', 'Tema nuevo').should('have.attr', 'aria-pressed', 'false');
      cy.contains('button', 'Tema nuevo').should('contain.text', '0%');
    });
    cy.clearLocalStorage();
    cy.reload();
    cy.contains('article', question).find('a').contains('Iniciá sesión para votar').should('be.visible');
  });

  it('sigue a un artista, ve su feed y quita su reacción y seguimiento', function () {
    const { fan, artist } = this.fixtures.users;
    api('POST', '/posts', artist, { text: 'Anuncio de la banda' });
    cy.visit('/artists');
    cy.contains('article', 'Anuncio de la banda').find('a[aria-label^="Corazón, 0 reacciones"]').click();
    cy.location('pathname').should('eq', '/register');
    visitAs('/profile/artist', fan);
    cy.get('button[aria-label="Seguir usuario"]').click();
    cy.get('button[aria-label="Dejar de seguir"]').should('be.visible');
    cy.reload();
    cy.get('button[aria-label="Dejar de seguir"]').should('be.visible');
    cy.visit('/profile/artist/followers');
    cy.contains('Fan QA').should('be.visible');
    cy.visit('/artists?tab=following');
    cy.intercept('PUT', '**/api/posts/*/reaction', req => req.continue(res => res.setDelay(600))).as('react');
    const post = () => cy.contains('article', 'Anuncio de la banda');
    post().within(() => {
      cy.get('button[aria-label="Agregar reacción"]').click();
      cy.get('input[data-epr-part="search-input"]').type('microphone');
      cy.get('button[data-epr-unified="1f3a4"]').filter(':visible').first().click();
      cy.contains('[role="status"]', 'Guardando reacción…').should('be.visible');
      cy.get('button[aria-label="Agregar reacción"]').should('be.disabled');
      cy.wait('@react').its('request.body.emoji').should('eq', '🎤');
      cy.get('button[aria-label="🎤, 1 reacciones"]').should('have.attr', 'aria-pressed', 'true');
    });
    cy.reload();
    post().within(() => {
      cy.get('button[aria-label="🎤, 1 reacciones"]').should('have.attr', 'aria-pressed', 'true').click();
      cy.get('button[aria-label^="🎤,"]').should('not.exist');
    });
    cy.visit('/profile/artist');
    cy.get('button[aria-label="Dejar de seguir"]').click();
    cy.get('button[aria-label="Seguir usuario"]').should('be.visible');
    cy.visit('/artists?tab=following');
    cy.contains('Anuncio de la banda').should('not.exist');
  });
});
