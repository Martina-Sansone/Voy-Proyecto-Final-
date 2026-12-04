const assert = require('node:assert/strict');
const request = require('supertest');
const { Payment, Preference } = require('mercadopago');
const cloudinary = require('cloudinary').v2;
const { startFixture, eventData, png, buyer } = require('./fixture.cjs');

describe('Integraciones con proveedores simulados', function () {
  this.timeout(30000);
  let fixture;
  let qa;
  let preference;
  let payment;
  let upload;
  const sandboxUrl = 'https://sandbox.mercadopago.com.ar/checkout/v1/redirect?pref_id=qa';

  before(async () => {
    preference = Preference.prototype.create;
    payment = Payment.prototype.get;
    upload = cloudinary.uploader.upload;
    // Bloquea el uso de red hacia proveedores en toda la corrida.
    Preference.prototype.create = Payment.prototype.get = cloudinary.uploader.upload = async () => {
      throw new Error('Respuesta de proveedor sin configurar para este caso');
    };
    fixture = await startFixture({ providerConfig: {
      MP_ACCESS_TOKEN: 'TEST-fixture', FRONTEND_URL: 'https://voy.example.invalid',
      CLOUDINARY_CLOUD_NAME: 'qa', CLOUDINARY_API_KEY: 'qa', CLOUDINARY_API_SECRET: 'qa'
    } });
  });

  beforeEach(async () => {
    qa = await fixture.reset();
  });

  after(async () => {
    Preference.prototype.create = preference;
    Payment.prototype.get = payment;
    cloudinary.uploader.upload = upload;
    await fixture?.close();
  });

  function call(method, route, role) {
    const req = request(fixture.url)[method]('/api' + route);
    return role ? req.auth(qa.users[role].token, { type: 'bearer' }) : req;
  }

  function preferenceFor(overrides = {}) {
    return call('post', '/payments/create-preference', 'fan').send({
      eventId: qa.events.paid._id, cantidad: 2, datosComprador: buyer, ...overrides
    });
  }

  async function stock() {
    const { body } = await call('get', '/events/' + qa.events.paid._id).expect(200);
    return body.stock;
  }

  it('construye preferencia sandbox, registra pendiente y actualiza la orden según la notificación', async () => {
    let orderId;
    Preference.prototype.create = async ({ body }) => {
      orderId = body.external_reference;
      assert.deepEqual(body.items, [{
        id: String(qa.events.paid._id), title: qa.events.paid.nombre,
        quantity: 2, unit_price: 1000, currency_id: 'ARS'
      }, { id: 'cargo-servicio', title: 'Cargo por servicio', quantity: 1, unit_price: 200, currency_id: 'ARS' }]);
      assert.equal(body.back_urls.success, 'https://voy.example.invalid/compra/confirmacion?external_reference=' + orderId);
      return { id: 'pref-qa', sandbox_init_point: sandboxUrl };
    };
    await preferenceFor().expect(200, { preferenceId: 'pref-qa', initPoint: sandboxUrl });
    const { body: created } = await call('get', '/orders/' + orderId, 'fan').expect(200);
    assert.equal(created.estadoPago, 'PENDIENTE');
    assert.equal(created.total, 2200);
    assert.equal(await stock(), 5);
    for (const [index, [status, expected, remaining]] of [
      ['in_process', 'EN_PROCESO', 5], ['rejected', 'RECHAZADA', 5],
      ['approved', 'PAGADA', 3], ['rejected', 'PAGADA', 3]
    ].entries()) {
      const paymentId = String(index + 1);
      Payment.prototype.get = async ({ id }) => {
        assert.equal(id, paymentId);
        return { live_mode: false, status, external_reference: orderId, currency_id: 'ARS', transaction_amount: 2200 };
      };
      await call('post', '/payments/webhook').send({ type: 'payment', data: { id: paymentId } }).expect(200);
      const { body: order } = await call('get', '/orders/' + orderId, 'fan').expect(200);
      assert.equal(order.estadoPago, expected);
      assert.equal(order.mpPaymentId, index >= 2 ? '3' : paymentId);
      assert.equal(await stock(), remaining);
    }
  });

  it('procesa aprobaciones concurrentes sin sobreventa y deja en revisión el pago sin entrada', async () => {
    const references = [];
    Preference.prototype.create = async ({ body }) => {
      references.push(body.external_reference);
      return { id: 'pref-qa', sandbox_init_point: sandboxUrl };
    };
    await preferenceFor({ cantidad: 5 }).expect(200);
    await preferenceFor({ cantidad: 5 }).expect(200);
    Payment.prototype.get = async ({ id }) => ({
      status: 'approved', live_mode: false, external_reference: references[Number(id) - 1],
      currency_id: 'ARS', transaction_amount: 5500
    });
    await Promise.all(['1', '1', '2'].map(id =>
      call('post', '/payments/webhook').send({ type: 'payment', data: { id } }).expect(200)
    ));
    const { body: history } = await call('get', '/orders/mis-ordenes', 'fan').expect(200);
    assert.equal(history.length, 2);
    assert.ok(history.every(order => order.estadoPago === 'PAGADA'));
    assert.equal(history.filter(order => order.requiereRevision).length, 1);
    assert.equal(await stock(), 0);
  });

  it('recupera el comprobante al reintentar un checkout de Mercado Pago sin abrir otro pago', async () => {
    let sdkCalls = 0;
    Preference.prototype.create = async () => {
      sdkCalls++;
      return { id: 'pref-qa', sandbox_init_point: sandboxUrl };
    };
    const checkoutAttemptId = 'ecfed49e-4ebb-485e-a515-dd0864b2ce01';
    await preferenceFor({ checkoutAttemptId }).expect(200, { preferenceId: 'pref-qa', initPoint: sandboxUrl });
    const { body: retry } = await preferenceFor({ checkoutAttemptId }).expect(200);
    const { body: orders } = await call('get', '/orders/mis-ordenes', 'fan').expect(200);
    assert.equal(sdkCalls, 1);
    assert.equal(orders.length, 1);
    assert.deepEqual(retry, { orderId: orders[0].numeroOrden });
    assert.equal(orders[0].estadoPago, 'PENDIENTE');
  });

  it('valida parámetros y stock y no crea una orden si el SDK rechaza o falta la URL sandbox', async () => {
    let sdkCalls = 0;
    Preference.prototype.create = async () => {
      sdkCalls++;
      return { id: 'pref-sin-url' };
    };
    for (const cantidad of [0, -1, 1.5]) await preferenceFor({ cantidad }).expect(400);
    await preferenceFor({ datosComprador: { ...buyer, dni: '123' } }).expect(400);
    await preferenceFor({ cantidad: 99 }).expect(400);
    await preferenceFor({ eventId: qa.events.past._id }).expect(409);
    assert.equal(sdkCalls, 0);
    await preferenceFor().expect(502);
    for (const sandbox_init_point of ['sin-url', 'https://www.mercadopago.com.ar/checkout/', 'https://usuario@sandbox.mercadopago.com.ar/checkout/']) {
      Preference.prototype.create = async () => ({ id: 'pref-invalida', sandbox_init_point });
      await preferenceFor().expect(502);
    }
    Preference.prototype.create = async () => {
      throw Object.assign(new Error('Credencial de prueba rechazada'), { status: 401 });
    };
    const { body } = await preferenceFor().expect(502);
    assert.match(body.mensaje, /rechazó el Access Token/);
    await call('get', '/orders/mis-ordenes', 'fan').expect(200, []);
    assert.equal(await stock(), 5);
  });

  it('persiste URLs de Cloudinary para eventos y publicaciones y propaga fallos de carga', async () => {
    const folders = [];
    const secure_url = 'https://res.cloudinary.com/qa/image/upload/fixture.png';
    const imagen = 'data:image/png;base64,' + png.toString('base64');
    cloudinary.uploader.upload = async (data, options) => {
      assert.equal(data, imagen);
      folders.push(options.folder);
      return { secure_url };
    };
    const { body: event } = await call('post', '/events', 'producer').send(eventData({ imagen })).expect(201);
    assert.equal(event.imagen, secure_url);
    const attach = () => call('post', '/posts', 'artist')
      .attach('images', png, { filename: 'fixture.png', contentType: 'image/png' });
    const { body: post } = await attach().expect(201);
    assert.equal(post.images[0].url, secure_url);
    assert.deepEqual(folders, ['voy-project/eventos', 'voy-project/publicaciones']);
    cloudinary.uploader.upload = async () => { throw new Error('Rechazo de prueba'); };
    await attach().expect(502);
    await call('put', '/events/' + event._id, 'producer').send({ imagen }).expect(400);
    const { body } = await call('get', '/events/' + event._id).expect(200);
    assert.equal(body.imagen, secure_url);
  });
});
