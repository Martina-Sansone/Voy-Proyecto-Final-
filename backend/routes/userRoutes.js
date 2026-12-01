const express = require('express');
const router = express.Router();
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
