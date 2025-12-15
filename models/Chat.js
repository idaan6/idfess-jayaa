const mongoose = require('mongoose');

const chatSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    username: {
        type: String,
        required: true
    },
    message: {
        type: String,
        required: true
    },
    direction: {
        type: String,
        enum: ['user_to_admin', 'admin_to_user'],
        required: true
    },
    telegramMessageId: {
        type: Number,
        default: null
    },
    telegramChatId: {
        type: Number,
        default: null
    },
    isRead: {
        type: Boolean,
        default: false
    },
    readAt: {
        type: Date,
        default: null
    },
    // Queue system
    status: {
        type: String,
        enum: ['pending', 'active', 'ended'],
        default: 'pending'
    },
    acceptedAt: {
        type: Date,
        default: null
    },
    endedAt: {
        type: Date,
        default: null
    },
    acceptedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, {
    timestamps: true
});

// Index for faster queries
chatSchema.index({ userId: 1, createdAt: -1 });
chatSchema.index({ isRead: 1, direction: 1 });
chatSchema.index({ status: 1, createdAt: 1 });
chatSchema.index({ userId: 1, status: 1 });

module.exports = mongoose.model('Chat', chatSchema);

