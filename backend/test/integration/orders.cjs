const assert = require('node:assert/strict');
const { missingId, buyer } = require('../fixture.cjs');
const Order = require('../../models/Order');

module.exports = qa => describe('Entradas, inventario y órdenes', () => {
  const orderData = (key, extras = {}) => ({
    eventId: qa.events[key]._id, datosComprador: buyer, cantidad: 1, ...extras
  });

  for (const [key, method, storedMethod, total, stock] of [
    ['free', 'Pago en Puerta', 'efectivo', 0, 4],
    ['paid', 'Pago en Puerta', 'efectivo', 1100, 4],
    ['paid', 'Pago por QR', 'transferencia', 1100, 4]
  ]) {
    it('registra orden pendiente para ' + key + ' con ' + method, async () => {
      const { body: order } = await qa.call('post', '/orders', 'fan').send(orderData(key, { metodoPago: method })).expect(201);
      assert.equal(order.metodoPago, storedMethod);
      assert.equal(order.estadoPago, 'PENDIENTE');
      assert.equal(order.total, total);
      assert.match(order.numeroOrden, /^VOY-[0-9A-F]{24}$/);
      const { body: event } = await qa.call('get', '/events/' + order.eventId).expect(200);
      assert.equal(event.stock, stock);
      const { body: history } = await qa.call('get', '/orders/mis-ordenes', 'fan').expect(200);
      assert.equal(history[0].eventId._id, order.eventId);
      const { body: detail } = await qa.call('get', '/orders/' + order._id, 'fan').expect(200);
      assert.equal(detail.datosComprador.dni, buyer.dni);
      await qa.call('get', '/orders/' + order.numeroOrden, 'fan').expect(200);
      await qa.call('get', '/orders/' + order.numeroOrden, 'other').expect(404);
      await qa.call('get', '/orders/' + order._id, 'other').expect(404);
      await qa.call('get', '/orders/' + order._id).expect(401);
      await qa.call('get', '/orders/mis-ordenes', 'other').expect(200, []);
    });
  }

  it('impide comprar sin sesión, con stock insuficiente o venta cerrada', async () => {
    await qa.call('get', '/orders/mis-ordenes').expect(401);
    await qa.call('get', '/orders/invalida', 'fan').expect(404);
    await qa.call('post', '/orders').send(orderData('paid')).expect(401);
    await qa.call('post', '/orders', 'fan').send(orderData('paid', { eventId: missingId })).expect(404);
    await qa.call('post', '/orders', 'fan').send(orderData('paid', { cantidad: 6 })).expect(400);
    await qa.call('post', '/orders', 'fan').send(orderData('soldOut')).expect(400);
    for (const key of ['past', 'paused', 'free']) {
      if (key === 'free') await qa.call('patch', '/events/' + qa.events.free._id + '/cancel', 'producer').expect(200);
      await qa.call('post', '/orders', 'fan').send(orderData(key)).expect(409);
    }
    await qa.call('get', '/orders/mis-ordenes', 'fan').expect(200, []);
  });

  it('agota el inventario y rechaza la siguiente reserva', async () => {
    await qa.call('post', '/orders', 'fan').send(orderData('paid', { cantidad: 5 })).expect(201);
    const { body } = await qa.call('get', '/events/' + qa.events.paid._id).expect(200);
    assert.equal(body.stock, 0);
    assert.equal(body.estado, 'AGOTADO');
    await qa.call('post', '/orders', 'other').send(orderData('paid')).expect(400);
  });

  it('devuelve la misma reserva con reintentos simultáneos de un checkout', async () => {
    const checkoutAttemptId = 'ecfed49e-4ebb-485e-a515-dd0864b2ce01';
    const reserve = role => qa.call('post', '/orders', role)
      .send({ ...orderData('paid'), checkoutAttemptId });
    const responses = await Promise.all([reserve('fan'), reserve('fan')]);
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 201]);
    assert.equal(responses[0].body.numeroOrden, responses[1].body.numeroOrden);
    await reserve('other').expect(201);
    const { body: event } = await qa.call('get', '/events/' + qa.events.paid._id).expect(200);
    assert.equal(event.stock, 3);
  });

  it('permite que productor y artista compren y consulten su propio historial', async () => {
    for (const role of ['producer', 'artist']) {
      const { body: order } = await qa.call('post', '/orders', role).send(orderData('paid')).expect(201);
      const { body: history } = await qa.call('get', '/orders/mis-ordenes', role).expect(200);
      assert.deepEqual(history.map(item => item._id), [order._id]);
    }
  });

  it('REG-12: dos reservas simultáneas de la última entrada generan una sola orden', async () => {
    const eventId = String(qa.events.paid._id);
    await qa.call('put', '/events/' + eventId, 'producer').send({ stock: 1 }).expect(200);
    const results = await Promise.all(['fan', 'other'].map(role => qa.call('post', '/orders', role).send(orderData('paid'))));
    const { body: event } = await qa.call('get', '/events/' + eventId).expect(200);
    const statuses = results.map(result => result.status).sort();
    assert.equal(event.stock, 0, 'Estados HTTP de las dos reservas: ' + statuses.join(', '));
    assert.equal(statuses.filter(status => status === 201).length, 1);
    assert.ok(statuses.includes(400) || statuses.includes(409));
    assert.equal(await Order.countDocuments({ eventId }), 1);
  });

  it('restaura el stock si falla el guardado de la orden', async () => {
    const save = Order.prototype.save;
    Order.prototype.save = async () => { throw new Error('Fallo de persistencia simulado'); };
    try {
      await qa.call('post', '/orders', 'fan').send(orderData('paid')).expect(500);
    } finally {
      Order.prototype.save = save;
    }
    const { body: event } = await qa.call('get', '/events/' + qa.events.paid._id).expect(200);
    assert.equal(event.stock, 5);
    await qa.call('get', '/orders/mis-ordenes', 'fan').expect(200, []);
  });

  it('mantiene las entradas comprometidas al editar la capacidad', async () => {
    await qa.call('post', '/orders', 'fan').send(orderData('paid', { cantidad: 2 })).expect(201);
    const route = '/events/' + qa.events.paid._id;
    await qa.call('put', route, 'producer').send({ capacidadTotal: 1 }).expect(400);
    await qa.call('put', route, 'producer').send({ stock: 5 }).expect(409);
    const { body } = await qa.call('put', route, 'producer').send({ capacidadTotal: 8, stock: 8 }).expect(200);
    assert.equal(body.capacidadTotal, 8);
    assert.equal(body.stock, 6);
  });

  it('rechaza DNI incompleto y persiste DNI normalizado y el importe calculado por el servidor', async () => {
    for (const dni of ['123', '12x345678', '123456789']) {
      await qa.call('post', '/orders', 'fan').send(orderData('paid', { datosComprador: { ...buyer, dni } })).expect(400);
    }
    const { body } = await qa.call('post', '/orders', 'fan').send(orderData('paid', {
      datosComprador: { ...buyer, dni: '12.345.678' }, subtotal: 1, total: 1
    })).expect(201);
    assert.equal(body.datosComprador.dni, '12345678');
    assert.equal(body.subtotal, 1000);
    assert.equal(body.total, 1100);
  });

  it('puede leer el número de orden VOY de cinco dígitos de un registro anterior', async () => {
    const { body: order } = await qa.call('post', '/orders', 'fan').send(orderData('paid')).expect(201);
    await Order.updateOne({ _id: order._id }, { numeroOrden: 'VOY-12345' });
    const { body } = await qa.call('get', '/orders/voy-12345', 'fan').expect(200);
    assert.equal(body._id, order._id);
    await qa.call('get', '/orders/voy-12345', 'other').expect(404);
  });

  it('calcula las ventas del mes e ingresos históricos acreditados solo para eventos propios', async () => {
    const { body: current } = await qa.call('post', '/orders', 'fan').send(orderData('paid')).expect(201);
    const { body: past } = await qa.call('post', '/orders', 'fan').send(orderData('paid')).expect(201);
    await qa.call('post', '/orders', 'other').send(orderData('paid')).expect(201);
    await Order.updateOne({ _id: current._id }, { estadoPago: 'PAGADA', pagadaEn: new Date() });
    await Order.updateOne({ _id: past._id }, { estadoPago: 'PAGADA', pagadaEn: new Date('2020-01-01T12:00:00Z') });
    const route = '/events/producer/metrics';
    await qa.call('get', route, 'producer').expect(200, { ingresosTotales: 2200, ticketsVendidosMes: 1 });
    await qa.call('get', route, 'rival').expect(200, { ingresosTotales: 0, ticketsVendidosMes: 0 });
    await qa.call('get', route, 'fan').expect(403);
  });

  it('mantiene la orden y el evento al cancelar por la ruta de cancelación', async () => {
    const { body: order } = await qa.call('post', '/orders', 'fan').send(orderData('paid')).expect(201);
    await qa.call('delete', '/events/' + order.eventId, 'producer').expect(409);
    await qa.call('patch', '/events/' + order.eventId + '/cancel', 'producer').expect(200);
    const { body } = await qa.call('get', '/orders/' + order._id, 'fan').expect(200);
    assert.equal(body.eventId.nombre, qa.events.paid.nombre);
    assert.equal(body.eventId.estadoPublicacion, 'CANCELADO');
    await qa.call('put', '/events/' + order.eventId, 'producer').send({ estadoPublicacion: 'ACTIVO' }).expect(409);
  });

  it('informa que Mercado Pago está deshabilitado en el entorno sin token', async () => {
    await qa.call('post', '/payments/create-preference').send(orderData('paid')).expect(401);
    await qa.call('post', '/payments/create-preference', 'fan').send(orderData('paid')).expect(503);
    await qa.call('post', '/payments/webhook').send({}).expect(503);
    await qa.call('get', '/orders/mis-ordenes', 'fan').expect(200, []);
  });
});
