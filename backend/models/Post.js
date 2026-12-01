const mongoose = require('mongoose');

const REACTIONS = ['❤️', '🔥', '😍', '🎸', '😭', '💀'];
const MAX_POST_TEXT = 1000;

const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, default: '', trim: true, maxlength: MAX_POST_TEXT },
  images: [{ url: { type: String, required: true } }],
  reactions: [{
    _id: false,
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, enum: REACTIONS, required: true }
  }]
}, { timestamps: true });

postSchema.index({ author: 1, createdAt: -1, _id: -1 });
postSchema.index({ createdAt: -1, _id: -1 });

module.exports = { Post: mongoose.model('Post', postSchema), REACTIONS, MAX_POST_TEXT };
