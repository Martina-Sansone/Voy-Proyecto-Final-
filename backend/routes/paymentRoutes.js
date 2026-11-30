const express = require('express');
const router = express.Router();
const { createPreference, receiveWebhook } = require('../controllers/paymentController');
const { protect } = require('../middlewares/authMiddleware');

// Ruta protegida (requiere token JWT del usuario)
router.post('/create-preference', protect, createPreference);

// La demo pública permite abrir el checkout. El webhook sigue desactivado
// hasta incorporar la verificación de firma y la actualización atómica de stock.
if (process.env.NODE_ENV !== 'production') router.post('/webhook', receiveWebhook);

module.exports = router;