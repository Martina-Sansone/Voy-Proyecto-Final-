import { api, fillBuyer, reset, visitAs } from './helpers';

describe('Regresiones de VOY', () => {
  beforeEach(reset);

  function buyerForm(events, fan) {
    visitAs('/events/' + events.paid + '/checkout', fan);
    cy.contains('button', /^CONTINUAR\s*$/).click();
  }

  function directOrder(events, fan) {
    return api('POST', '/orders', fan, {
      eventId: events.paid, cantidad: 1, metodoPago: 'Pago en Puerta',
      datosComprador: { nombre: 'Ana', apellido: 'Prueba', email: fan.email, dni: '12345678' }
    });
  }

  it('REG-01: el comprobante de transferencia refleja el estado pendiente y el importe de la orden', function () {
    const { users, events } = this.fixtures;
    buyerForm(events, users.fan);
    fillBuyer();
    cy.contains('button', 'CONTINUAR AL PAGO').click();
    cy.contains('button', 'Transferencia en puerta').click();
    cy.intercept('POST', '**/api/orders').as('order');
    cy.contains('button', 'CONFIRMAR RESERVA').click();
    cy.wait('@order').then(({ response }) => {
      expect(response.body).to.include({ estadoPago: 'PENDIENTE', subtotal: 1000, total: 1100 });
      cy.contains('h1', 'RESERVA CONFIRMADA').should('be.visible');
      cy.contains('span', /^TOTAL$/).parent()
        .should('contain.text', new Intl.NumberFormat('es-AR').format(response.body.total));
    });
  });

  it('REG-02: abre el comprobante por número de orden con los datos reales del evento', function () {
    const { users, events } = this.fixtures;
    directOrder(events, users.fan).then(({ body }) => {
      visitAs('/compra/confirmacion?orderId=' + body.numeroOrden, users.fan);
      cy.contains('h2', 'Festival QA').should('be.visible');
      visitAs('/compra/confirmacion?orderId=' + body.numeroOrden, users.other);
      cy.contains('h1', 'No pudimos verificar el comprobante').should('be.visible');
    });
  });

  it('separa las acciones del comprobante en móvil y escritorio y permite enfocarlas', function () {
    const { users, events } = this.fixtures;
    directOrder(events, users.fan).then(({ body }) => {
      visitAs('/compra/confirmacion?orderId=' + body.numeroOrden, users.fan);
      cy.viewport(360, 780);
      const history = () => cy.contains('a', 'IR A MI HISTORIAL');
      const catalogue = () => cy.contains('a', 'VER EVENTOS');
      history().then(link => {
        const first = link[0].getBoundingClientRect();
        catalogue().should(next => expect(next[0].getBoundingClientRect().top - first.bottom).to.be.at.least(12));
      });
      history().focus().should('be.focused');
      cy.press(Cypress.Keyboard.Keys.TAB);
      catalogue().should('be.focused');
      cy.viewport(1280, 800);
      history().then(link => {
        const first = link[0].getBoundingClientRect();
        catalogue().should(next => expect(next[0].getBoundingClientRect().left - first.right).to.be.at.least(12));
      });
    });
  });

  it('recupera la misma reserva al volver atrás y confirmar otra vez', function () {
    const { users, events } = this.fixtures;
    cy.intercept('POST', '**/api/orders').as('reserve');
    buyerForm(events, users.fan);
    fillBuyer();
    cy.contains('button', 'CONTINUAR AL PAGO').click();
    cy.contains('button', 'Pago en Puerta').click();
    cy.contains('button', 'CONFIRMAR RESERVA').click();
    cy.wait('@reserve').then(({ response }) => {
      expect(response.statusCode).to.eq(201);
      const order = response.body.numeroOrden;
      cy.location('search').should('include', order);
      cy.go('back');
      cy.location('pathname').should('match', /\/checkout\/datos$/);
      fillBuyer();
      cy.contains('button', 'CONTINUAR AL PAGO').click();
      cy.contains('button', 'Pago en Puerta').click();
      cy.contains('button', 'CONFIRMAR RESERVA').click();
      cy.wait('@reserve').then(retry => {
        expect(retry.response.statusCode).to.eq(200);
        expect(retry.response.body.numeroOrden).to.eq(order);
      });
      cy.reload();
      cy.contains('h1', 'RESERVA CONFIRMADA').should('be.visible');
      api('GET', '/orders/mis-ordenes', users.fan).its('body').should('have.length', 1);
      api('GET', '/events/' + events.paid).its('body.stock').should('eq', 4);
    });
  });

  it('REG-03: cancelar desde el panel conserva el evento y su orden', function () {
    const { users, events } = this.fixtures;
    directOrder(events, users.fan).then(({ body }) => {
      visitAs('/dashboard/producer', users.producer);
      cy.intercept('PATCH', '**/api/events/' + events.paid + '/cancel').as('cancel');
      cy.contains('h3', 'Festival QA').closest('[class*="eventCard"]').within(() => {
        cy.contains('button', /^Cancelar$/i).click();
      });
      cy.wait('@cancel');
      cy.contains('h3', 'Festival QA').closest('[class*="eventCard"]').should('contain.text', 'CANCELADO');
      api('GET', '/orders/' + body._id, users.fan).its('body.eventId.nombre').should('eq', 'Festival QA');
    });
  });

  it('REG-04a: permite enfocar la elección de rol con Tab', () => {
    cy.visit('/register');
    cy.contains('SOY FAN').should('be.visible');
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should('contain.text', 'SOY FAN');
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.contains('h1', 'Creá tu cuenta').should('be.visible');
  });

  it('REG-04b: permite elegir el método de pago con teclado', function () {
    const { users, events } = this.fixtures;
    buyerForm(events, users.fan);
    fillBuyer();
    cy.contains('button', 'CONTINUAR AL PAGO').click();
    cy.contains('MÉTODO DE PAGO').should('be.visible');
    cy.get('[aria-label="Volver atrás"]').focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should('contain.text', 'MercadoPago');
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.focused().should('have.attr', 'aria-pressed', 'true');
    cy.contains('button', 'CONTINUAR A MERCADO PAGO').should('be.enabled');
  });

  it('REG-05: después de ingresar vuelve al checkout del evento elegido', function () {
    const { users, events } = this.fixtures;
    cy.visit('/events/' + events.paid);
    cy.contains('button', 'COMPRAR ENTRADA').click();
    cy.location('pathname').should('eq', '/login');
    cy.get('input[type="email"]').type(users.fan.email);
    cy.get('input[type="password"]').type('ClaveQA123!');
    cy.contains('button', 'INGRESAR').click();
    cy.location('pathname').should('eq', '/events/' + events.paid + '/checkout');
  });

  it('REG-06: un DNI de tres dígitos impide continuar al pago', function () {
    const { users, events } = this.fixtures;
    buyerForm(events, users.fan);
    fillBuyer('123');
    cy.contains('button', 'CONTINUAR AL PAGO').should('be.disabled');
  });

  it('REG-07: una URL inexistente ofrece volver a la aplicación', () => {
    cy.visit('/ruta-inexistente-qa');
    cy.contains(/página no encontrada/i).should('be.visible');
    cy.contains('a', /inicio|eventos/i).should('be.visible');
  });

  it('REG-08: el favorito activo anuncia su estado', function () {
    const { users, events } = this.fixtures;
    visitAs('/events/' + events.paid, users.fan);
    cy.get('[aria-label="Guardar en favoritos"]').click();
    cy.get('[aria-label="Guardar en favoritos"]').should('have.attr', 'aria-pressed', 'true');
    cy.get('[aria-label="Guardar en favoritos"]').click().should('have.attr', 'aria-pressed', 'false');
  });

  it('REG-09: los controles de filtro tienen nombre accesible', () => {
    cy.visit('/events');
    cy.contains('option', 'Cualquier lugar').closest('select').parent().parent().parent()
      .find('select').should(selects => {
        expect(selects.length).to.be.at.least(5);
        for (const select of selects) {
          const labelledBy = select.getAttribute('aria-labelledby')?.split(/\s+/) || [];
          const names = [select.getAttribute('aria-label'),
            ...labelledBy.map(id => select.ownerDocument.getElementById(id)?.textContent),
            ...Array.from(select.labels, label => label.textContent)];
          expect(names.some(name => name?.trim()), 'nombre accesible de ' + select.options[0].text).to.eq(true);
        }
      });
  });

  it('REG-10: reservar en puerta ocupa inventario y mantiene los cobros en cero', function () {
    const { users, events } = this.fixtures;
    const metric = label => cy.contains('span', label).parent().parent().find('[class*="metricValue"]');
    const sold = 'ENTRADAS COBRADAS (ESTE MES)';
    const inventory = 'INVENTARIO COMPROMETIDO';
    const revenue = 'INGRESOS COBRADOS (HISTÓRICO)';
    visitAs('/dashboard/producer', users.producer);
    metric(sold).should('have.text', '0');
    metric(inventory).should('have.text', '20%');
    directOrder(events, users.fan).its('body.estadoPago').should('eq', 'PENDIENTE');
    api('GET', '/events/producer/metrics', users.producer)
      .its('body').should('deep.equal', { ingresosTotales: 0, ticketsVendidosMes: 0 });
    cy.reload();
    cy.contains('Incluye reservas pendientes que ocupan cupo.').should('be.visible');
    metric(inventory).should('have.text', '24%');
    metric(sold).should('have.text', '0');
    metric(revenue).should('have.text', '$ 0');
  });
});
