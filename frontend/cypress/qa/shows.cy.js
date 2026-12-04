import { api, fillBuyer, reset, testImage, visitAs } from './helpers';

describe('Eventos, entradas y panel de productor', () => {
  beforeEach(reset);

  for (const [key, method] of [['free', 'Pago en Puerta'], ['paid', 'Transferencia en puerta']]) {
    it('recorre el checkout de ' + method + ' y consulta la orden persistida', function () {
      const { users, events } = this.fixtures;
      cy.intercept('POST', '**/api/orders').as('order');
      visitAs('/events/' + events[key] + '/checkout', users.fan);
      cy.get('[aria-label="Reducir cantidad"]').should('be.disabled');
      cy.get('aside[aria-labelledby="checkout-summary-title"]').should('contain.text', 'Entrada General × 1');
      if (key === 'paid') {
        for (let index = 0; index < 4; index++) cy.get('[aria-label="Aumentar cantidad"]').click();
        cy.get('[aria-label="Aumentar cantidad"]').should('be.disabled');
        cy.get('[aria-label="Reducir cantidad"]').click();
        cy.get('aside[aria-labelledby="checkout-summary-title"]').should('contain.text', 'Entrada General × 4');
      }
      cy.contains('button', /^CONTINUAR\s*$/).click();
      cy.contains('button', 'CONTINUAR AL PAGO').should('be.disabled');
      fillBuyer();
      cy.contains('button', 'CONTINUAR AL PAGO').click();
      cy.contains('button', 'CONFIRMAR RESERVA').should('be.disabled');
      cy.contains(method).click();
      cy.contains('button', 'CONFIRMAR RESERVA').click();
      cy.wait('@order').its('response.statusCode').should('eq', 201);
      cy.location('pathname').should('eq', '/compra/confirmacion');
      cy.contains('ENTRADA DIGITAL').should('be.visible');
      cy.reload();
      cy.contains('ENTRADA DIGITAL').should('be.visible');
      api('GET', '/orders/mis-ordenes', users.fan).its('body').should(orders => {
        expect(orders).to.have.length(1);
        expect(orders[0]).to.include({ estadoPago: 'PENDIENTE', cantidad: key === 'paid' ? 4 : 1 });
        expect(orders[0].eventId._id).to.eq(events[key]);
      });
      cy.visit('/profile/me?tab=historial');
      cy.contains('h3', key === 'paid' ? 'Festival QA' : 'Show Gratis QA').should('be.visible');
      cy.contains('a', 'Ver comprobante').click();
      cy.contains('h1', 'RESERVA CONFIRMADA').should('be.visible');
    });
  }

  it('muestra el error de Mercado Pago sin configuración y conserva el paso de pago', function () {
    const { users, events } = this.fixtures;
    visitAs('/events/' + events.paid + '/checkout', users.fan);
    cy.contains('button', /^CONTINUAR\s*$/).click();
    fillBuyer();
    cy.contains('button', 'CONTINUAR AL PAGO').click();
    cy.contains('MercadoPago').click();
    cy.contains('button', 'CONTINUAR A MERCADO PAGO').click();
    cy.contains(/falta configurar el access token/i).should('be.visible');
    cy.location('pathname').should('match', /\/checkout\/pago$/);
  });

  it('guarda y quita un favorito al recargar', function () {
    const { users, events } = this.fixtures;
    cy.intercept('PUT', '**/api/users/favorites/*').as('favorite');
    visitAs('/events/' + events.paid, users.fan);
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.wait('@favorite').its('response.body.favoritos').should('deep.equal', [events.paid]);
    cy.reload();
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.wait('@favorite').its('response.body.favoritos').should('deep.equal', []);
  });

  it('oculta comentarios históricos y enlaza solo tarjetas con perfil público', function () {
    const { users, events } = this.fixtures;
    const url = '/events/' + events.paid;
    api('POST', url + '/comments', users.fan, { texto: 'Comentario histórico QA' });
    api('PUT', url, users.producer, {
      artistas: [
        { nombre: 'Banda QA', usuario: users.artist._id },
        { nombre: 'Artista privado QA', usuario: users.private._id },
        { nombre: 'Artista independiente QA' }
      ]
    });
    cy.visit(url);
    cy.contains('h1', 'Festival QA').should('be.visible');
    cy.contains('Comentario histórico QA').should('not.exist');
    cy.contains('h2', /^COMENTARIOS$/).should('not.exist');
    cy.contains('h3', 'Artista independiente QA').closest('a').should('not.exist');
    cy.contains('h3', 'Artista privado QA').closest('a').should('not.exist');
    cy.contains('h3', 'Banda QA').click();
    cy.location('pathname').should('eq', '/profile/id/' + users.artist._id);

    visitAs(url, users.fan);
    cy.contains('h1', 'Festival QA').should('be.visible');
    cy.contains('button', 'PUBLICAR COMENTARIO').should('not.exist');
    cy.get('textarea[placeholder="Escribe un comentario..."]').should('not.exist');
    api('GET', url).its('body.comentarios.0.texto').should('eq', 'Comentario histórico QA');
  });

  it('abre Guardados desde Inicio y conserva un evento fuera de cartelera al recargar', function () {
    const { users, events } = this.fixtures;
    cy.visit('/');
    cy.get('#featured-event-fav').click();
    cy.location('pathname').should('eq', '/login');

    cy.intercept('PUT', '**/api/users/favorites/*', { statusCode: 500 }).as('favoriteFailure');
    visitAs('/events/' + events.past, users.fan);
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.wait('@favoriteFailure');
    cy.contains('No se pudo actualizar el guardado.').should('be.visible');
    cy.get('[aria-label="Guardar en favoritos"]').should('have.attr', 'aria-pressed', 'false');

    cy.intercept('PUT', '**/api/users/favorites/*', req => req.continue()).as('save');
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.wait('@save').its('response.statusCode').should('eq', 200);
    cy.visit('/');
    cy.contains('a', 'GUARDADOS').click();
    cy.contains('Show Pasado QA').should('be.visible');
    cy.reload();
    cy.contains('Show Pasado QA').should('be.visible');
    cy.contains('button', 'VER MÁS').click();
    cy.get('[aria-label="Guardar en favoritos"]').should('have.attr', 'aria-pressed', 'true').click();
    cy.wait('@save').its('response.body.favoritos').should('deep.equal', []);
    cy.visit('/profile/me?tab=eventos%20guardados');
    cy.contains('TUS GUARDADOS ESTÁN VACÍOS').should('be.visible');
  });

  it('filtra por lugar y precio, restablece los filtros e impide comprar con la venta cerrada', function () {
    cy.visit('/events');
    cy.contains('option', /^Sala Sur$/).closest('select').select('Sala Sur');
    cy.contains('Show Gratis QA').should('be.visible');
    cy.contains('Festival QA').should('not.exist');
    cy.contains('button', 'Limpiar').click();
    cy.contains('option', 'Gratis (Entrada Libre)').closest('select').select('0');
    cy.contains('Show Gratis QA').should('be.visible');
    cy.contains('Festival QA').should('not.exist');
    cy.contains('button', 'Limpiar').click();
    cy.contains('Festival QA').should('be.visible');
    cy.visit('/events/' + this.fixtures.events.soldOut);
    cy.contains('button', 'AGOTADO').should('be.disabled');
    cy.visit('/events/' + this.fixtures.events.past);
    cy.contains('button', 'VENTA CERRADA').should('be.disabled');
  });

  it('filtra por los géneros del catálogo, los combina con lugar y permite quitarlos', () => {
    cy.visit('/events', {
      onBeforeLoad(window) {
        cy.spy(window.console, 'error').as('genreConsoleErrors');
      }
    });
    const genre = 'select[id$="-genre"]';
    cy.get(genre).select('PUNK');
    cy.contains('Show Gratis QA').should('be.visible');
    cy.contains('Festival QA').should('not.exist');
    cy.get(genre).select('ROCK');
    cy.contains('Festival QA').should('be.visible');
    cy.contains('Show Gratis QA').should('not.exist');
    cy.get('select[id$="-venue"]').select('Sala Sur');
    cy.contains('No encontramos eventos con esos filtros').should('be.visible');
    cy.get(genre).select('Cualquier género');
    cy.contains('Show Gratis QA').should('be.visible');
    cy.contains('button', 'Limpiar').click();
    cy.contains('Festival QA').should('be.visible');
    cy.get('@genreConsoleErrors').should('not.have.been.called');
  });

  it('comparte la URL del evento mediante el portapapeles', function () {
    const url = '/events/' + this.fixtures.events.paid;
    cy.visit(url, {
      onBeforeLoad(window) {
        Object.defineProperty(window.navigator, 'share', { value: undefined });
        cy.stub(window.navigator.clipboard, 'writeText').resolves().as('copied');
      }
    });
    cy.contains('button', 'COMPARTIR EVENTO').click();
    cy.get('@copied').should('have.been.calledWith', Cypress.config('baseUrl') + url);
    cy.contains('Enlace del evento copiado').should('be.visible');
  });

  it('valida el formulario, publica, edita, pausa y reactiva un evento', function () {
    const future = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    cy.intercept('POST', '**/api/events').as('createEvent');
    visitAs('/events/create', this.fixtures.users.producer, window => {
      // Cypress escribe fecha y hora sin abrir el selector nativo del sistema.
      cy.stub(window.HTMLInputElement.prototype, 'showPicker');
    });
    cy.contains('button', 'PUBLICAR EVENTO').click();
    cy.contains(/nombre del evento es obligatorio/i).should('be.visible');
    cy.get('input[name="nombre"]').type('Nuevo Festival QA');
    cy.get('input[name="fecha"]').type('2020-01-01');
    cy.get('input[name="hora"]').type('22:00');
    cy.contains('button', 'PUBLICAR EVENTO').click();
    cy.contains('Elegí la fecha de hoy o una posterior.').should('be.visible');
    cy.get('@createEvent.all').should('have.length', 0);
    cy.get('input[name="fecha"]').clear().type(future);
    cy.get('input[name="lugar"]').type('Sala de pruebas');
    cy.get('input[name="precio"]').clear().type('200');
    cy.get('input[name="capacidadTotal"]').clear().type('20');
    cy.get('input[placeholder="Nombre del artista / banda"]').first().type('Artista sin vincular');
    cy.contains('span', /^Punk$/i).click();
    cy.get('textarea[name="descripcion"]').type('Un festival para la suite de VOY.');
    cy.get('[aria-label="Así se va a ver tu fecha"]').should('contain.text', 'Nuevo Festival QA');
    cy.contains('button', 'Detalle del evento').click();
    cy.get('[aria-label="Así se va a ver tu fecha"]').should('contain.text', 'Artista sin vincular')
      .and('contain.text', 'Un festival para la suite de VOY.');
    const flyer = 'input[type="file"][aria-label="Flyer del show"]';
    cy.get(flyer).should('not.be.visible').selectFile(testImage(), { force: true });
    cy.get('img[alt="Vista previa del flyer"]').should('be.visible');
    cy.contains('button', 'Quitar flyer').click();
    cy.get('img[alt="Vista previa del flyer"]').should('not.exist');
    cy.get(flyer).selectFile(testImage(), { force: true });
    cy.get('img[alt="Vista previa del flyer"]').should('be.visible');
    cy.contains('button', 'PUBLICAR EVENTO').click();
    cy.wait('@createEvent').its('response.body._id').then(id => {
      cy.location('pathname').should('eq', '/dashboard/producer');
      cy.get('a[href="/events/edit/' + id + '"]').click();
      cy.get('input[name="nombre"]').clear().type('Festival QA Actualizado');
      cy.get('input[name="barConsumiciones"]').should('have.value', '').type('Agua y jugos');
      cy.get('input[name="estructura"]').should('have.value', '').type('Terraza');
      cy.get('select[name="reingreso"]').select('no_permitido');
      cy.contains('button', 'GUARDAR CAMBIOS').click();
      cy.contains('h3', 'Festival QA Actualizado').should('be.visible');
      cy.contains('h3', 'Festival QA Actualizado').closest('[class*="eventCard"]').within(() => {
        cy.contains('button', 'Pausar').click();
        cy.contains('button', 'Reactivar').click();
        cy.contains('button', 'Pausar').should('be.visible');
      });
      cy.visit('/events/' + id);
      cy.contains('h1', 'Festival QA Actualizado').should('be.visible');
      cy.contains('Agua y jugos').should('be.visible');
      cy.contains('Terraza').should('be.visible');
      cy.contains('No permitido').should('be.visible');
      cy.visit('/events/edit/' + id);
      cy.get('input[name="barConsumiciones"]').should('have.value', 'Agua y jugos').clear();
      cy.get('input[name="estructura"]').should('have.value', 'Terraza').clear();
      cy.get('select[name="reingreso"]').select('Sin especificar');
      cy.contains('button', 'GUARDAR CAMBIOS').click();
      cy.location('pathname').should('eq', '/dashboard/producer');
      cy.visit('/events/' + id);
      cy.contains('h2', 'INFO DEL EVENTO').should('be.visible');
      cy.contains('BAR / CONSUMICIONES').should('not.exist');
      cy.contains('PISOS / ESTRUCTURA').should('not.exist');
      cy.contains('REINGRESO').should('not.exist');
    });
  });

  it('publica dos eventos desde el panel y abre cada edición por separado', function () {
    const future = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    cy.intercept('POST', '**/api/events').as('publish');
    visitAs('/dashboard/producer', this.fixtures.users.rival, window => {
      cy.stub(window.HTMLInputElement.prototype, 'showPicker');
    });
    const published = [];
    for (const title of ['Primer show QA', 'Segundo show QA']) {
      cy.contains('a', 'Crear evento').click();
      cy.get('input[name="nombre"]').type(title);
      cy.get('input[name="fecha"]').type(future);
      cy.get('input[name="hora"]').type('23:00');
      cy.get('input[name="lugar"]').type('Sala QA');
      cy.get('input[name="precio"]').clear().type('200');
      cy.get('input[name="capacidadTotal"]').clear().type('20');
      cy.get('input[placeholder="Nombre del artista / banda"]').first().type('Banda QA');
      cy.contains('span', /^Punk$/i).click();
      cy.get('textarea[name="descripcion"]').type('Dos eventos independientes.');
      cy.get('input[type="file"][aria-label="Flyer del show"]').selectFile(testImage(), { force: true });
      cy.contains('button', 'PUBLICAR EVENTO').click();
      cy.wait('@publish').then(({ response }) => {
        expect(response.statusCode).to.eq(201);
        published.push({ id: response.body._id, title });
      });
      cy.location('pathname').should('eq', '/dashboard/producer');
      cy.contains('h3', title).should('be.visible');
    }
    cy.reload();
    cy.then(() => {
      expect(published[0].id).not.to.eq(published[1].id);
      for (const { id, title } of published) {
        cy.contains('h3', title).closest('[class*="eventCard"]').find('a').click();
        cy.location('pathname').should('eq', '/events/edit/' + id);
        cy.get('input[name="nombre"]').should('have.value', title);
        cy.go('back');
      }
    });
  });
});
