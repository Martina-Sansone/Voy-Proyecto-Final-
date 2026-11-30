const multer = require('multer');
const { MAX_IMAGE_BYTES } = require('../services/eventImageService');

module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
});
