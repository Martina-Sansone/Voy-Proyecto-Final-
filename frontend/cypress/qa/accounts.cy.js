import { api, reset, testImage, visitAs } from './helpers';

describe('Navegación, cuentas y perfil', () => {
  beforeEach(reset);

  if (Cypress.expose('googleLayout')) {
    beforeEach(() => {
      cy.intercept('GET', 'https://accounts.google.com/gsi/client', {
        headers: { 'content-type': 'application/javascript' },
        body: `
          window.google = { accounts: { id: {
            initialize() {},
            renderButton(container, options) {
              const button = document.createElement('button');
              button.textContent = 'Iniciar sesión con Google';
              button.style.width = options.width + 'px';
              container.replaceChildren(button);
            }
          } } };
        `
      });
    });
    it('ajusta el ancho del botón de Google al contenedor real', () => {
      cy.viewport(360, 800);
      cy.visit('/login');
      const button = () => cy.contains('button', 'Iniciar sesión con Google');
      button().should(element => {
        const control = element[0];
        const box = control.parentElement.parentElement;
        expect(control.offsetWidth).to.be.at.most(box.clientWidth);
        expect(control.offsetWidth).to.be.lessThan(360);
      });
      cy.viewport(1280, 800);
      button().should('have.css', 'width', '400px');
    });
  }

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
    cy.contains('No encontramos eventos con esos filtros').should('be.visible');
    cy.get('body').should(body => expect(body[0].scrollWidth).to.be.at.most(488));
    cy.visit('/events/' + this.fixtures.events.paid);
    cy.contains('h1', 'Festival QA').should('be.visible');
    cy.contains('Banda QA').should('exist');
    cy.visit('/events/000000000000000000000001');
    cy.contains('Volver a eventos').should('be.visible');
  });

  for (const [role, destination] of [
    ['SOY FAN', '/onboarding'],
    ['SOY ARTISTA', '/onboarding/artista'],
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
        cy.intercept('PUT', '**/api/users/me').as('saveFanProfile');
        const avatar = 'input[type="file"][aria-label="Foto de perfil"]';
        const preview = 'aside[aria-label="Vista previa del perfil"] img[alt="Avatar"]';
        cy.get(avatar).should('not.be.visible').selectFile(testImage(), { force: true });
        cy.get(preview).should('be.visible');
        cy.contains('button', 'Quitar foto de perfil').click();
        cy.get(preview).should('not.exist');
        cy.get(avatar).selectFile(testImage(), { force: true });
        cy.get(preview).should(image => expect(image[0].naturalWidth).to.be.greaterThan(0));
        cy.get('@saveFanProfile.all').should('have.length', 0);
        cy.contains('button', 'CONFIRMAR Y FINALIZAR').click();
        cy.wait('@saveFanProfile').its('response.body.avatarUrl').should('include', 'data:image/png');
        cy.contains('button', 'VER MI PERFIL').click();
        cy.contains('Nos vemos en los recitales.').should('be.visible');
      }
      if (role === 'SOY ARTISTA') {
        cy.viewport(390, 844);
        cy.contains('h1', '¿Cómo se llama tu proyecto?').should('be.visible');
        cy.get('input[name="username"]').should('have.value', 'cuentanuevaqa');
        cy.contains('button', 'Siguiente').click();
        cy.contains('[role="alert"]', 'Ingresá el nombre de tu proyecto.').should('be.visible');
        cy.get('input[name="nombreArtistico"]').type('Banda del Norte');
        cy.get('aside[aria-label="Vista previa del perfil"]').should('contain.text', 'Banda del Norte');
        cy.get('input[name="username"]').clear().type('artist');
        cy.contains('button', 'Siguiente').click();
        cy.contains('[role="alert"]', 'Ese usuario ya está en uso.').should('be.visible');
        cy.get('input[name="username"]').clear().type('bandadelnorte');
        cy.get('input[name="ubicacion"]').type('Tucumán');
        cy.contains('button', 'Siguiente').click();
        cy.get('textarea').type('Somos una banda de rock independiente.');
        cy.get('input[name="lema"]').type('Guitarras del norte');
        cy.contains('button', /^ROCK$/).click();
        cy.contains('button', 'Atrás').click();
        cy.get('input[name="nombreArtistico"]').should('have.value', 'Banda del Norte');
        cy.contains('button', 'Siguiente').click();
        cy.get('textarea').should('have.value', 'Somos una banda de rock independiente.');
        cy.contains('button', 'Siguiente').click();
        const spotify = 'https://open.spotify.com/artist/0123456789abcdefghijAB';
        const linkInput = label => cy.contains('label', label).find('input');
        linkInput('Perfil de artista en Spotify').type(spotify.replace('/artist/', '/track/'));
        cy.contains('button', 'Siguiente').click();
        cy.contains('[role="alert"]', 'Pegá el enlace al perfil de artista').should('be.visible');
        linkInput('Perfil de artista en Spotify').clear().type(spotify + '?si=qa');
        linkInput('Instagram').type('@bandadelnorte');
        linkInput('YouTube').type('https://www.youtube.com/@bandadelnorte');
        linkInput('Sitio web').type('https://bandadelnorte.example');
        cy.contains('button', 'Siguiente').click();
        const image = testImage();
        const preview = 'aside[aria-label="Vista previa del perfil"]';
        const photoInput = 'input[type="file"][aria-label="Foto o logo"]';
        const coverInput = 'input[type="file"][aria-label="Portada"]';
        cy.get(preview).should('contain.text', 'Banda del Norte').and('contain.text', 'Tucumán');
        cy.get(photoInput).should('not.be.visible').then(([input]) => cy.stub(input, 'click').as('openPhotoPicker'));
        cy.contains('button', 'Foto o logo').click();
        cy.get('@openPhotoPicker').should('have.been.calledOnce');
        cy.get(photoInput).selectFile(image, { force: true });
        cy.get(preview).find('img[alt="Foto o logo del artista"]').should('be.visible');
        cy.get(coverInput).selectFile(image, { force: true });
        cy.get(preview).find('[role="img"][aria-label="Portada del artista"]').should('be.visible');
        cy.contains('button', 'Quitar portada').click();
        cy.get(preview).find('[aria-label="Portada del artista"]').should('not.exist');
        cy.get(coverInput).selectFile(image, { force: true });
        cy.get(preview).find('[aria-label="Portada del artista"]').should('be.visible');
        cy.get('body').should(body => expect(body[0].scrollWidth).to.be.at.most(390));
        cy.contains('button', 'Guardar y ver mi perfil').click();
        cy.location('pathname').should('eq', '/profile/me');
        cy.contains('h1', 'Banda del Norte').should('be.visible');
        cy.contains('button', 'MÚSICA').click();
        cy.contains('a', 'Abrir en Spotify').should('have.attr', 'href', spotify);
        cy.contains('a', 'EDITAR PERFIL').click();
        cy.get('#artist-name').should('have.value', 'Banda del Norte');
        cy.get('input[aria-label="Usuario público"]').should('have.value', 'bandadelnorte');
        cy.get('#profile-location').should('have.value', 'Tucumán');
        cy.get('#profile-tagline').should('have.value', 'Guitarras del norte');
        cy.get('#profile-bio').should('have.value', 'Somos una banda de rock independiente.');
        cy.contains('button', /^ROCK$/).should('have.attr', 'aria-pressed', 'true');
        cy.get('#profile-instagram').should('have.value', '@bandadelnorte');
        cy.get('#profile-youtube').should('have.value', 'https://www.youtube.com/@bandadelnorte');
        cy.get('#profile-web').should('have.value', 'https://bandadelnorte.example/');
        cy.get('#profile-spotify').should('have.value', spotify).clear();
        cy.get('aside[aria-label="Vista previa del perfil"]').should('not.contain.text', 'Música habilitada');
        cy.contains('button', 'GUARDAR').click();
        cy.location('pathname').should('eq', '/profile/bandadelnorte');
        cy.contains('button', 'MÚSICA').should('not.exist');
      }
      if (role === 'PRODUZCO EVENTOS') cy.contains('PANEL PRODUCTOR').should('be.visible');
    });
  }

  it('retoma el registro de artista al iniciar sesión y permite omitir los datos opcionales', () => {
    api('POST', '/auth/register', null, {
      nombre: 'Proyecto incompleto', email: 'pendiente@example.invalid', password: 'ClaveQA123!', role: 'artist'
    });
    cy.visit('/login');
    cy.get('input[type="email"]').type('pendiente@example.invalid');
    cy.get('input[type="password"]').type('ClaveQA123!');
    cy.contains('button', 'INGRESAR').click();
    cy.location('pathname').should('eq', '/onboarding/artista');
    cy.get('input[name="nombreArtistico"]').type('Nuevo Proyecto');
    for (let step = 0; step < 3; step++) cy.contains('button', 'Siguiente').click();
    cy.contains('button', 'Guardar y ver mi perfil').click();
    cy.contains('h1', 'Nuevo Proyecto').should('be.visible');
    cy.contains('button', 'MÚSICA').should('not.exist');
  });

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

  it('conserva foto y portada después de entrar y permite quitar solo la foto', function () {
    visitAs('/profile/edit', this.fixtures.users.fan);
    cy.get('input[type="file"]').should('have.length', 2);
    cy.get('input[type="file"][aria-label="Foto de perfil"]').selectFile(testImage(), { force: true });
    cy.get('button[aria-label="Cambiar foto desde la cabecera"] img').should('be.visible');
    cy.get('input[type="file"][aria-label="Portada"]').selectFile(testImage(), { force: true });
    cy.get('button[aria-label="Cambiar portada desde la cabecera"]')
      .should(button => expect(button[0].style.backgroundImage).to.include('data:image/png'));
    cy.get('textarea[placeholder*="historia"]').clear().type('Me gusta el rock de Tucumán.');
    cy.contains('button', 'GUARDAR').click();
    cy.location('pathname').should('eq', '/profile/fan');
    cy.reload();
    cy.contains('Me gusta el rock de Tucumán.').should('be.visible');
    cy.contains('button', 'CERRAR SESIÓN').click();
    cy.visit('/login');
    cy.get('input[type="email"]').type(this.fixtures.users.fan.email);
    cy.get('input[type="password"]').type('ClaveQA123!');
    cy.contains('button', 'INGRESAR').click();
    cy.location('pathname').should('eq', '/');
    cy.get('img[alt="Avatar"][src^="data:image/png"]').should('have.length.at.least', 1);

    cy.visit('/profile/edit');
    cy.contains('button', 'Quitar foto de perfil').click();
    cy.get('button[aria-label="Cambiar foto desde la cabecera"] img').should('not.exist');
    cy.get('button[aria-label="Cambiar portada desde la cabecera"]')
      .should(button => expect(button[0].style.backgroundImage).to.include('data:image/png'));
    cy.contains('button', 'GUARDAR').click();
    cy.location('pathname').should('eq', '/profile/fan');
    api('GET', '/users/me', this.fixtures.users.fan).its('body').should(profile => {
      expect([profile.avatar, profile.avatarUrl, profile.fotoPerfil]).to.deep.equal(['', '', '']);
      expect(profile.bannerImagen).to.include('data:image/png');
    });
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
