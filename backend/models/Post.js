const mongoose = require('mongoose');

const REACTIONS = ['❤️', '🔥', '😍', '🎸', '😭', '💀'];
const MAX_POST_TEXT = 1000;
const POLL_LIMITS = { minOptions: 2, maxOptions: 4, question: 180, option: 80 };

const pollSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true, maxlength: POLL_LIMITS.question },
  options: [{ type: String, required: true, trim: true, maxlength: POLL_LIMITS.option }],
  votes: [{
    _id: false,
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    option: { type: Number, required: true, min: 0, max: POLL_LIMITS.maxOptions - 1 }
  }]
}, { _id: false });

const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, default: '', trim: true, maxlength: MAX_POST_TEXT },
  images: [{ url: { type: String, required: true } }],
  poll: pollSchema,
  reactions: [{
    _id: false,
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, enum: REACTIONS, required: true }
  }]
}, { timestamps: true });

postSchema.index({ author: 1, createdAt: -1, _id: -1 });
postSchema.index({ createdAt: -1, _id: -1 });

module.exports = { Post: mongoose.model('Post', postSchema), REACTIONS, MAX_POST_TEXT, POLL_LIMITS };
