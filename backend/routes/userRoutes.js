const express = require('express');
const router = express.Router();
const sharp = require('sharp');
const { Types: { ObjectId }, isObjectIdOrHexString } = require('mongoose');
const User = require('../models/User');
const { artistAvatarSource } = require('../services/artistAvatar');
const {
  getUserProfile,
  getAllArtists,
  getArtistDirectory,
  updateUserProfile,
  getPublicProfile,
  listArtistEvents,
  checkUsername,
  changeFollow,
  listFavoriteEvents,
  toggleFavorite
} = require('../controllers/userController');
const { protect, optionalAuth } = require('../middlewares/authMiddleware');

router.get('/artists/list', getAllArtists);
router.get('/artists', optionalAuth, getArtistDirectory);
router.get('/artists/:id/avatar', async (req, res) => {
  const { id } = req.params;
  if (!isObjectIdOrHexString(id)) return res.sendStatus(404);
  const [artist] = await User.aggregate([
    { $match: { _id: new ObjectId(id), role: 'artist', perfilPublico: { $ne: false }, isSuspended: { $ne: true } } },
    { $project: { source: artistAvatarSource } }
  ]);
  const image = artist && /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(artist.source);
  if (!image) return res.sendStatus(404);
  let thumbnail;
  try {
    thumbnail = await sharp(Buffer.from(image[2], 'base64'), { limitInputPixels: 25_000_000 })
      .autoOrient()
      .resize(128, 128, { fit: 'cover' })
      .webp({ quality: 78 })
      .toBuffer();
  } catch {
    return res.sendStatus(404);
  }
  res.set('Cache-Control', 'public, max-age=300');
  res.set('X-Content-Type-Options', 'nosniff');
  return res.type('image/webp').send(thumbnail);
});
router.get('/artists/:id/events', optionalAuth, listArtistEvents);
router.get('/id/:id', getPublicProfile);

router.route('/me')
  .get(protect, getUserProfile)
  .put(protect, updateUserProfile);

router.get('/check-username/:username', protect, checkUsername);

router.get('/me/favorites', protect, listFavoriteEvents);
router.put('/favorites/:eventId', protect, toggleFavorite);

router.route('/:id/follow')
  .post(protect, changeFollow)
  .delete(protect, changeFollow);

router.get('/:username', getPublicProfile);

module.exports = router;
