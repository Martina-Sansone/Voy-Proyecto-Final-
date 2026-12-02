import { api, reset, visitAs } from './helpers';

describe('Navegación, cuentas y perfil', () => {
  beforeEach(reset);

  it('busca un show, muestra catálogo vacío y abre el detalle en pantalla angosta', function () {
    cy.viewport(488, 800);
    cy.visit('/');
    cy.contains('a', 'VER TODOS LOS EVENTOS').click();
    cy.location('pathname').should('eq', '/events');
    const search = 'input[placeholder="Buscar evento o artista..."]';
    cy.get(search).type('Festival QA');
    cy.contains('Festival QA').should('be.visible');
    cy.contains('Show Gratis QA').should('not.exist');
    cy.get(search).clear().type('sin coincidencias QA');
    cy.contains('No hay nada disponible').should('be.visible');
    cy.get('body').should(body => expect(body[0].scrollWidth).to.be.at.most(488));
    cy.visit('/events/' + this.fixtures.events.paid);
    cy.contains('h1', 'Festival QA').should('be.visible');
    cy.contains('Banda QA').should('exist');
    cy.visit('/events/000000000000000000000001');
    cy.contains('Volver a eventos').should('be.visible');
  });

  for (const [role, destination] of [
    ['SOY FAN', '/onboarding'],
    ['SOY ARTISTA', '/profile/me'],
    ['PRODUZCO EVENTOS', '/dashboard/producer']
  ]) {
    it('registra ' + role + ' y abre su pantalla inicial', () => {
      cy.visit('/register');
      cy.contains(role).click();
      cy.get('input[name="name"]').type('Cuenta Nueva QA');
      cy.get('input[name="email"]').type('nueva@example.invalid');
      cy.get('input[name="password"]').type('ClaveQA123!');
      cy.get('input[name="confirmPassword"]').type('Distinta123!');
      cy.contains('button', 'CREAR MI CUENTA').click();
      cy.contains(/contraseñas no coinciden/i).should('be.visible');
      cy.get('input[name="confirmPassword"]').clear().type('ClaveQA123!');
      cy.contains('button', 'CREAR MI CUENTA').click();
      cy.contains('button', 'CONFIRMAR Y REGISTRARME').click();
      cy.location('pathname').should('eq', destination);
      if (role === 'SOY FAN') {
        cy.contains('HOLA, CUENTA NUEVA QA').should('be.visible');
        cy.get('textarea').type('Nos vemos en los recitales.');
        cy.contains('button', 'SIGUIENTE').click();
        cy.contains('button', /^ROCK$/i).click();
        cy.contains('button', /Pogo/i).click();
        cy.contains('button', 'SIGUIENTE').click();
        cy.contains('button', 'CONFIRMAR Y FINALIZAR').click();
        cy.contains('button', 'VER MI PERFIL').click();
        cy.contains('Nos vemos en los recitales.').should('be.visible');
      }
      if (role === 'SOY ARTISTA') cy.contains('h1', 'Cuenta Nueva QA').should('be.visible');
      if (role === 'PRODUZCO EVENTOS') cy.contains('PANEL PRODUCTOR').should('be.visible');
    });
  }

  it('deniega login incorrecto, restaura la sesión al recargar y la limpia al salir', function () {
    cy.visit('/login');
    cy.get('input[type="email"]').type(this.fixtures.users.fan.email);
    cy.get('input[type="password"]').type('Incorrecta');
    cy.contains('button', 'INGRESAR').click();
    cy.contains(/email o contraseña incorrectos/i).should('be.visible');
    cy.get('input[type="password"]').clear().type('ClaveQA123!');
    cy.contains('button', 'INGRESAR').click();
    cy.location('pathname').should('eq', '/');
    cy.visit('/profile/me');
    cy.contains('h1', 'Fan QA').should('be.visible');
    cy.reload();
    cy.contains('h1', 'Fan QA').should('be.visible');
    cy.contains('button', 'CERRAR SESIÓN').click();
    cy.location('pathname').should('eq', '/');
    cy.visit('/profile/edit');
    cy.location('pathname').should('eq', '/login');
  });

  it('aplica los guardas de visitante y de los cuatro roles de la API', function () {
    cy.visit('/dashboard/producer');
    cy.location('pathname').should('eq', '/login');
    for (const role of ['fan', 'artist', 'admin']) {
      visitAs('/dashboard/producer', this.fixtures.users[role]);
      cy.location('pathname').should('eq', '/');
    }
    visitAs('/dashboard/producer', this.fixtures.users.producer);
    cy.contains('PANEL PRODUCTOR').should('be.visible');
    visitAs('/dashboard/artist/calendar', this.fixtures.users.artist);
    cy.contains('h2', 'Próximos shows').should('be.visible');
  });

  it('edita la biografía y conserva los cambios tras recargar', function () {
    visitAs('/profile/edit', this.fixtures.users.fan);
    cy.get('textarea[placeholder*="historia"]').clear().type('Me gusta el rock de Tucumán.');
    cy.contains('button', 'GUARDAR').click();
    cy.location('pathname').should('eq', '/profile/fan');
    cy.reload();
    cy.contains('Me gusta el rock de Tucumán.').should('be.visible');
  });

  it('respeta un perfil privado al abrir desde fuera y deja verlo a su titular', function () {
    const { fan } = this.fixtures.users;
    api('PUT', '/users/me', fan, { perfilPublico: false });
    cy.intercept('GET', '**/api/users/fan').as('privateProfile');
    cy.visit('/profile/fan');
    cy.wait('@privateProfile').its('response.statusCode').should('eq', 403);
    cy.contains('h2', /no se pudo cargar el perfil/i).should('be.visible');
    visitAs('/profile/me', fan);
    cy.contains('h1', 'Fan QA').should('be.visible');
  });

  it('persiste el tema y permite abrir y cerrar la ayuda pública', () => {
    cy.visit('/events');
    cy.get('html').should('have.attr', 'data-theme', 'dark');
    cy.get('button[aria-label="Toggle theme"]').click();
    cy.get('html').should('have.attr', 'data-theme', 'light');
    cy.reload();
    cy.get('html').should('have.attr', 'data-theme', 'light');
    cy.get('button[aria-label="¿Cómo funciona VOY Project?"]').click();
    cy.get('[role="dialog"]').should('be.visible');
    cy.get('button[aria-label="Cerrar ayuda"]').click();
    cy.get('[role="dialog"]').should('not.exist');
  });
});
