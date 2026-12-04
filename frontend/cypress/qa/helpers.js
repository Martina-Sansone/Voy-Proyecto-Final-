export function reset() {
  cy.task('voy:reset').as('fixtures');
}

export function testImage(fileName = 'imagen.png') {
  return {
    contents: Cypress.Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZigAAAAASUVORK5CYII=', 'base64'),
    fileName,
    mimeType: 'image/png'
  };
}

export function visitAs(path, user, prepare) {
  cy.visit(path, {
    onBeforeLoad(window) {
      const { token, ...profile } = user;
      window.localStorage.setItem('voy_token', token);
      window.localStorage.setItem('voy_user', JSON.stringify(profile));
      prepare?.(window);
    }
  });
}

export function api(method, route, user, body) {
  return cy.request({
    method,
    url: Cypress.expose('apiUrl') + route,
    headers: user ? { Authorization: 'Bearer ' + user.token } : {},
    body
  });
}

export function fillBuyer(dni = '12345678') {
  cy.get('input[placeholder="Ej. Ramiro"]').clear().type('Ana');
  cy.get('input[placeholder="Ej. Gómez"]').clear().type('Prueba');
  cy.get('input[placeholder="vos@email.com"]').clear().type('fan@example.invalid');
  cy.get('input[placeholder="12.345.678"]').clear().type(dni);
}
