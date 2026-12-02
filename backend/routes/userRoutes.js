const express = require('express');
const router = express.Router();
const { isObjectIdOrHexString } = require('mongoose');
const User = require('../models/User');
const { pickArtistAvatar } = require('../services/artistAvatar');
const {
  getUserProfile,
  getAllArtists,
  getArtistDirectory,
  updateUserProfile,
  getPublicProfile,
  listArtistEvents,
  checkUsername,
  changeFollow,
  toggleFavorite
} = require('../controllers/userController');
const { protect, optionalAuth } = require('../middlewares/authMiddleware');

router.get('/artists/list', getAllArtists);
router.get('/artists', optionalAuth, getArtistDirectory);
router.get('/artists/:id/avatar', async (req, res) => {
  const { id } = req.params;
  const artist = isObjectIdOrHexString(id) && await User.findOne({
    _id: id, role: 'artist', perfilPublico: { $ne: false }, isSuspended: { $ne: true }
  }).select('avatarUrl fotoPerfil avatar').lean();
  const image = artist && /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(pickArtistAvatar(artist));
  if (!image) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=300');
  res.set('X-Content-Type-Options', 'nosniff');
  return res.type(image[1]).send(Buffer.from(image[2], 'base64'));
});
router.get('/artists/:id/events', optionalAuth, listArtistEvents);
router.get('/id/:id', getPublicProfile);

router.route('/me')
  .get(protect, getUserProfile)
  .put(protect, updateUserProfile);

router.get('/check-username/:username', protect, checkUsername);

router.put('/favorites/:eventId', protect, toggleFavorite);

router.route('/:id/follow')
  .post(protect, changeFollow)
  .delete(protect, changeFollow);

router.get('/:username', getPublicProfile);

module.exports = router;
