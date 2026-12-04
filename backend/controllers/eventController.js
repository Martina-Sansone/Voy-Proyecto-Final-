const { connection, Types: { ObjectId } } = require('mongoose');
const Event = require('../models/Event');
const Order = require('../models/Order');
const { getProducerOrderMetrics } = require('../services/orderService');
const { saveEventImage } = require('../services/eventImageService');
const {
  fetchEventsWithFilter, findEventById, validateArtistLinks,
  validateEventSchedule, isUpcomingEvent
} = require('../services/eventService');

const getEvents = async (req, res) => {
  try {
    const eventos = await fetchEventsWithFilter(req.query);
    res.status(200).json(eventos);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener los eventos' });
  }
};

const getEventById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ mensaje: 'ID de evento inválido' });
    }

    const evento = await findEventById(id);
    if (!evento) {
      return res.status(404).json({ mensaje: 'Evento no encontrado' });
    }

    res.status(200).json({ ...evento.toJSON(), ventasCerradas: !isUpcomingEvent(evento) });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener el detalle del evento' });
  }
};

const addComment = async (req, res) => {
  try {
    const { id } = req.params;
    const { texto } = req.body;

    if (!texto || !texto.trim()) {
      return res.status(400).json({ mensaje: 'El texto del comentario no puede estar vacío' });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({ mensaje: 'Evento no encontrado' });
    }

    event.comentarios.push({
      usuario: req.user._id,
      texto: texto.trim()
    });

    await event.save();

    const updatedEvent = await Event.findById(id)
      .populate('creador', 'nombre username avatar')
      .populate('comentarios.usuario', 'nombre username avatar avatarUrl fotoPerfil avatarColor role rol');

    res.status(201).json(updatedEvent.comentarios);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al agregar el comentario' });
  }
};

const deleteComment = async (req, res) => {
  try {
    const { id, commentId } = req.params;

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({ mensaje: 'Evento no encontrado' });
    }

    const comment = event.comentarios.id(commentId);
    if (!comment) {
      return res.status(404).json({ mensaje: 'Comentario no encontrado' });
    }

    const isAuthor = comment.usuario.toString() === req.user._id.toString();
    const isEventOwner = event.creador.toString() === req.user._id.toString();

    if (!isAuthor && !isEventOwner) {
      return res.status(403).json({ mensaje: 'No tienes permiso para eliminar este comentario' });
    }

    comment.deleteOne();
    await event.save();

    res.json({ mensaje: 'Comentario eliminado correctamente', commentId });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al eliminar el comentario' });
  }
};

const getMyEvents = async (req, res) => {
  try {
    const events = await Event.find({ creador: req.user._id });
    res.json(events);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener tus eventos' });
  }
};

const getMyEventMetrics = async (req, res) => {
  res.json(await getProducerOrderMetrics(req.user._id));
};

const createEvent = async (req, res) => {
  const body = req.body ?? {};
  try {
    validateEventSchedule(body.fecha, body.hora);
  } catch (error) {
    return res.status(400).json({ mensaje: error.message });
  }

  try {
    
    // Parsear location y artistas que vienen como string desde el form (o ya como arrays si es JSON)
    const coordinates = typeof body.coordinates === 'string' ? JSON.parse(body.coordinates) : (body.coordinates || [0, 0]);
    const artistas = typeof body.artistas === 'string' ? JSON.parse(body.artistas) : (body.artistas || []);
    const generos = typeof body.generos === 'string' ? JSON.parse(body.generos) : (body.generos || []);
    await validateArtistLinks(artistas);

    const imagen = await saveEventImage(body.imagen || '', req.file);
    const nuevoEvento = await Event.create({
      ...body,
      creador: req.user._id,
      location: { type: 'Point', coordinates },
      artistas,
      generos,
      imagen
    });

    res.status(201).json(nuevoEvento);
  } catch (error) {
    res.status(400).json({ mensaje: 'Error al crear evento', error: error.message });
  }
};

const validateScheduleUpdate = (event, updates) => {
  const date = updates.fecha === undefined ? event.fecha : updates.fecha;
  const hour = updates.hora === undefined ? event.hora : updates.hora;
  const day = event.fecha.toISOString().slice(0, 10);
  const changedDate = updates.fecha !== undefined && date !== day && date !== event.fecha.toISOString();
  const changedHour = typeof hour !== 'string' || hour.padStart(5, '0') !== event.hora.padStart(5, '0');
  const reactivating = updates.estadoPublicacion === 'ACTIVO' && event.estadoPublicacion === 'PAUSADO';
  if (changedDate || changedHour || reactivating) validateEventSchedule(date, hour);
};

const updateEvent = async (req, res) => {
  try {
    let event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ mensaje: 'Evento no encontrado' });

    // Validación de autoría estricta
    if (event.creador.toString() !== req.user._id.toString()) {
      return res.status(403).json({ mensaje: 'No tienes permiso para editar este evento' });
    }

    const body = { ...req.body };
    validateScheduleUpdate(event, body);
    if (body.artistas !== undefined) await validateArtistLinks(body.artistas);
    if (body.coordinates) {
      body.location = { type: 'Point', coordinates: body.coordinates };
    }

    if (body.imagen !== undefined && body.imagen !== event.imagen) {
      body.imagen = await saveEventImage(body.imagen);
    }

    delete body.creador;
    const result = await connection.transaction(async session => {
      const current = await Event.findOne({ _id: req.params.id, creador: req.user._id }).session(session);
      if (!current) return { status: 404, mensaje: 'Evento no encontrado' };
      if (current.estadoPublicacion === 'CANCELADO' && body.estadoPublicacion && body.estadoPublicacion !== 'CANCELADO') {
        return { status: 409, mensaje: 'Un evento cancelado no puede reactivarse.' };
      }
      const updates = { ...body };
      validateScheduleUpdate(current, updates);
      if (updates.capacidadTotal !== undefined) {
        const capacity = Number(updates.capacidadTotal);
        const committed = Math.max(0, current.capacidadTotal - current.stock);
        if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity < committed) {
          return { status: 400, mensaje: 'La capacidad debe cubrir todas las entradas comprometidas.' };
        }
        updates.stock = capacity - committed;
      } else if (updates.stock !== undefined) {
        const stock = Number(updates.stock);
        if (!Number.isSafeInteger(stock) || stock < 0 || stock > current.capacidadTotal) {
          return { status: 400, mensaje: 'Stock inválido para la capacidad del evento.' };
        }
        if (stock > current.stock && await Order.exists({ eventId: current._id }).session(session)) {
          return { status: 409, mensaje: 'Para agregar entradas, aumentá la capacidad del evento.' };
        }
      }
      current.set(updates);
      return { event: await current.save({ session }) };
    });
    if (!result.event) return res.status(result.status).json({ mensaje: result.mensaje });
    res.json(result.event);
  } catch (error) {
    console.error("Error en updateEvent:", error);
    res.status(400).json({ mensaje: error.message || 'Error al actualizar evento' });
  }
};

const changeEventStatus = async (req, res, status) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ mensaje: 'Evento no encontrado' });

    if (event.creador.toString() !== req.user._id.toString()) {
      return res.status(403).json({ mensaje: 'No tienes permiso para modificar este evento' });
    }

    const criteria = { _id: event._id, creador: req.user._id };
    if (status === 'PAUSADO') criteria.estadoPublicacion = { $ne: 'CANCELADO' };
    const result = await Event.updateOne(criteria, { $set: { estadoPublicacion: status } });
    if (!result.matchedCount) return res.status(409).json({ mensaje: 'El evento ya no puede cambiar a ese estado.' });
    res.json({ mensaje: `Evento ${status.toLowerCase()}` });
  } catch (error) {
    res.status(400).json({ mensaje: 'Error al cambiar estado' });
  }
};

const pauseEvent = (req, res) => changeEventStatus(req, res, 'PAUSADO');
const cancelEvent = (req, res) => changeEventStatus(req, res, 'CANCELADO');

const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ mensaje: 'Evento no encontrado' });

    if (event.creador.toString() !== req.user._id.toString()) {
      return res.status(403).json({ mensaje: 'No tienes permiso para eliminar este evento' });
    }

    const deleted = await connection.transaction(async session => {
      if (await Order.exists({ eventId: event._id }).session(session)) return false;
      const result = await Event.deleteOne({ _id: event._id, creador: req.user._id }, { session });
      return result.deletedCount === 1;
    });
    if (!deleted) return res.status(409).json({ mensaje: 'El evento tiene órdenes asociadas o ya no está disponible. Usá Cancelar para mantener el historial.' });
    res.json({ mensaje: 'Evento eliminado' });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al eliminar evento' });
  }
};

module.exports = {
  getEvents,
  getEventById,
  getMyEvents,
  getMyEventMetrics,
  createEvent,
  updateEvent,
  pauseEvent,
  cancelEvent,
  deleteEvent,
  addComment,
  deleteComment
};
