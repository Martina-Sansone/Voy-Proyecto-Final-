const { connection, Types, isObjectIdOrHexString } = require('mongoose');
const Order = require('../models/Order');
const Event = require('../models/Event');
const { isUpcomingEvent } = require('../services/eventService');
const { fetchUserOrders, findOrderById } = require('../services/orderService');
const { validateCheckout, calculateOrderAmounts, validateCheckoutAttempt } = require('../services/checkoutService');

const directMethods = new Map([
  ['efectivo', 'efectivo'], ['Pago en Puerta', 'efectivo'],
  ['transferencia', 'transferencia'], ['Pago por QR', 'transferencia']
]);

const getMyOrders = async (req, res) => {
  try {
    res.json(await fetchUserOrders(req.user._id));
  } catch {
    res.status(500).json({ mensaje: 'Error al obtener las órdenes' });
  }
};

const getOrderById = async (req, res) => {
  const { id } = req.params;
  const orderNumber = /^VOY-(?:\d{5}|[0-9A-F]{24})$/i.test(id);
  if (!isObjectIdOrHexString(id) && !orderNumber) {
    return res.status(404).json({ mensaje: 'Orden no encontrada' });
  }
  try {
    const order = await findOrderById(id, req.user._id);
    if (!order) return res.status(404).json({ mensaje: 'Orden no encontrada' });
    res.json(order);
  } catch {
    res.status(500).json({ mensaje: 'Error al obtener la orden' });
  }
};

const createOrder = async (req, res) => {
  const body = req.body ?? {};
  const { eventId, eventoId, cantidad, datosComprador, metodoPago = 'efectivo' } = body;
  const id = eventId || eventoId;
  let attempt;
  try {
    const buyer = datosComprador ?? {
      nombre: body.nombre || req.user.nombre, apellido: body.apellido,
      email: body.email || req.user.email, dni: body.dni
    };
    const checkout = validateCheckout(id, cantidad, buyer);
    const checkoutAttemptId = validateCheckoutAttempt(body.checkoutAttemptId);
    if (checkoutAttemptId) attempt = { userId: req.user._id, eventId: id, checkoutAttemptId };
    const method = directMethods.get(metodoPago);
    if (!method) return res.status(400).json({ mensaje: 'Seleccioná un método de reserva válido.' });

    const orderId = new Types.ObjectId();
    const result = await connection.transaction(async session => {
      const existing = attempt && await Order.findOne(attempt).session(session);
      if (existing) return { order: existing, reused: true };
      const event = await Event.findById(id).session(session);
      if (!event) return { status: 404, mensaje: 'Evento no encontrado' };
      if (!isUpcomingEvent(event)) return { status: 409, mensaje: 'La venta de entradas de este evento está cerrada.' };

      const reserved = await Event.updateOne(
        { _id: id, stock: { $gte: checkout.cantidad } },
        { $inc: { stock: -checkout.cantidad } },
        { session }
      );
      if (!reserved.matchedCount) return { status: 400, mensaje: 'Stock insuficiente' };

      const { subtotal, total } = calculateOrderAmounts(event.precio, checkout.cantidad);
      const order = await new Order({
        _id: orderId,
        userId: req.user._id,
        eventId: id,
        checkoutAttemptId,
        ...checkout,
        subtotal,
        total,
        numeroOrden: 'VOY-' + orderId.toString().toUpperCase(),
        metodoPago: method,
        estadoPago: 'PENDIENTE'
      }).save({ session });
      return { order };
    });

    if (!result.order) return res.status(result.status).json({ mensaje: result.mensaje });
    res.status(result.reused ? 200 : 201).json(result.order);
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ mensaje: error.message });
    if (error.code === 11000 && attempt) {
      const existing = await Order.findOne(attempt);
      if (existing) return res.json(existing);
    }
    console.error('No se pudo crear la orden:', error.name);
    res.status(500).json({ mensaje: 'Error al crear la orden' });
  }
};

module.exports = { getMyOrders, createOrder, getOrderById };
