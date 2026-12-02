import { api, fillBuyer, reset, visitAs } from './helpers';

describe('Eventos, entradas y panel de productor', () => {
  beforeEach(reset);

  for (const [key, method] of [['free', 'Pago en Puerta'], ['paid', 'Transferencia en puerta']]) {
    it('recorre el checkout de ' + method + ' y consulta la orden persistida', function () {
      const { users, events } = this.fixtures;
      cy.intercept('POST', '**/api/orders').as('order');
      visitAs('/events/' + events[key] + '/checkout', users.fan);
      cy.get('[aria-label="Reducir cantidad"]').should('be.disabled');
      if (key === 'paid') {
        for (let index = 0; index < 4; index++) cy.get('[aria-label="Aumentar cantidad"]').click();
        cy.get('[aria-label="Aumentar cantidad"]').should('be.disabled');
        cy.get('[aria-label="Reducir cantidad"]').click();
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

  it('guarda y quita un favorito y crea un comentario visible al recargar', function () {
    const { users, events } = this.fixtures;
    cy.intercept('PUT', '**/api/users/favorites/*').as('favorite');
    visitAs('/events/' + events.paid, users.fan);
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.wait('@favorite').its('response.body.favoritos').should('deep.equal', [events.paid]);
    cy.get('textarea[placeholder="Escribe un comentario..."]').type('Nos vemos en el festival');
    cy.contains('button', 'PUBLICAR COMENTARIO').click();
    cy.contains('Nos vemos en el festival').should('be.visible');
    cy.reload();
    cy.contains('Nos vemos en el festival').should('be.visible');
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.wait('@favorite').its('response.body.favoritos').should('deep.equal', []);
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
    cy.get('input[name="fecha"]').type(future);
    cy.get('input[name="hora"]').type('22:00');
    cy.get('input[name="lugar"]').type('Sala de pruebas');
    cy.get('input[name="precio"]').clear().type('200');
    cy.get('input[name="capacidadTotal"]').clear().type('20');
    cy.get('input[placeholder="Nombre del artista / banda"]').first().type('Artista sin vincular');
    cy.contains('span', /^Punk$/i).click();
    cy.get('textarea[name="descripcion"]').type('Un festival para la suite de VOY.');
    cy.contains('button', 'PUBLICAR EVENTO').click();
    cy.wait('@createEvent').its('response.body._id').then(id => {
      cy.location('pathname').should('eq', '/dashboard/producer');
      cy.get('a[href="/events/edit/' + id + '"]').click();
      cy.get('input[name="nombre"]').clear().type('Festival QA Actualizado');
      cy.contains('button', 'GUARDAR CAMBIOS').click();
      cy.contains('h3', 'Festival QA Actualizado').should('be.visible');
      cy.contains('h3', 'Festival QA Actualizado').closest('[class*="eventCard"]').within(() => {
        cy.contains('button', 'Pausar').click();
        cy.contains('button', 'Reactivar').click();
        cy.contains('button', 'Pausar').should('be.visible');
      });
      cy.visit('/events/' + id);
      cy.contains('h1', 'Festival QA Actualizado').should('be.visible');
    });
  });
});
