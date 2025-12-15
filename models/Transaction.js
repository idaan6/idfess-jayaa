const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    type: {
        type: String,
        enum: ['topup', 'post', 'refund', 'transfer', 'received', 'bonus'],
        required: true
    },
    amount: {
        type: Number,
        required: true
    },
    price: {
        type: Number,
        default: 0
    },
    method: {
        type: String,
        default: null
    },
    description: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'paid', 'cancelled'],
        default: 'pending'
    },
    paymentProof: {
        type: String,
        default: null
    },
    paymentNote: {
        type: String,
        default: null
    },
    confirmedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    confirmedAt: {
        type: Date,
        default: null
    },
    // For transfer transactions
    toUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    fromUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Transaction', transactionSchema);

