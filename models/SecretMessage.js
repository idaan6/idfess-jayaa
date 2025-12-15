const mongoose = require('mongoose');

const secretMessageSchema = new mongoose.Schema({
    postId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Post',
        required: true
    },
    fromUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    fromUsername: {
        type: String,
        required: true
    },
    toUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    toUsername: {
        type: String,
        required: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    isRead: {
        type: Boolean,
        default: false
    },
    parentMessageId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'SecretMessage',
        default: null
    },
    replies: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'SecretMessage'
    }]
}, {
    timestamps: true
});

// Index for faster queries
secretMessageSchema.index({ toUserId: 1, isRead: 1 });
secretMessageSchema.index({ postId: 1 });

module.exports = mongoose.model('SecretMessage', secretMessageSchema);

