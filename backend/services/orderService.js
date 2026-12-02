const Order = require('../models/Order');
const Event = require('../models/Event');

const fetchUserOrders = async (userId) => {
  return await Order.find({ userId })
    .populate('eventId', 'nombre fecha hora lugar imagen artistas')
    .sort({ createdAt: -1 });
};

const findOrderById = async (id, userId) => {
  const identifier = /^VOY-/i.test(id) ? { numeroOrden: id.toUpperCase() } : { _id: id };
  return await Order.findOne({ ...identifier, userId })
    .populate('eventId', 'nombre fecha hora lugar imagen artistas precio generos stock estadoPublicacion');
};

const getProducerOrderMetrics = async producer => {
  const eventIds = await Event.distinct('_id', { creador: producer });
  const [metrics] = await Order.aggregate([
    { $match: { eventId: { $in: eventIds }, estadoPago: 'PAGADA' } },
    { $group: {
      _id: null,
      ingresosTotales: { $sum: '$total' },
      ticketsVendidosMes: { $sum: { $cond: [
        { $and: [
          { $ne: [{ $ifNull: ['$requiereRevision', false] }, true] },
          { $gte: [
            { $ifNull: ['$pagadaEn', '$updatedAt'] },
            { $dateTrunc: { date: '$$NOW', unit: 'month', timezone: 'America/Argentina/Buenos_Aires' } }
          ] }
        ] },
        '$cantidad', 0
      ] } }
    } },
    { $project: { _id: 0 } }
  ]);
  return metrics ?? { ingresosTotales: 0, ticketsVendidosMes: 0 };
};

module.exports = {
  fetchUserOrders,
  findOrderById,
  getProducerOrderMetrics
};
