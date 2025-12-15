const express = require('express');
const router = express.Router();
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const { verifyToken } = require('./auth');

// Get user transactions
router.get('/user/:userId', verifyToken, async (req, res) => {
    try {
        const currentUser = await User.findById(req.userId);
        const targetUserId = req.params.userId;

        // User can only see their own transactions, unless admin
        if (targetUserId !== req.userId && (!currentUser || !currentUser.isAdmin)) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        const transactions = await Transaction.find({ userId: targetUserId })
            .sort({ createdAt: -1 });

        res.json({ success: true, transactions });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Create transaction (for topup)
router.post('/', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const { type, amount, price, method, description } = req.body;

        // Check time restriction for topup (if topup after 22:00, must wait until 10:00)
        if (type === 'topup') {
            const now = new Date();
            const currentHour = now.getHours();
            
            // Find last topup transaction (check last 24 hours)
            const last24Hours = new Date(now);
            last24Hours.setHours(last24Hours.getHours() - 24);
            
            const lastTopup = await Transaction.findOne({
                userId: user._id,
                type: 'topup',
                createdAt: { $gte: last24Hours }
            }).sort({ createdAt: -1 });
            
            if (lastTopup) {
                const topupTime = new Date(lastTopup.createdAt);
                const topupHour = topupTime.getHours();
                
                // If last topup was after 22:00 (22:00-23:59)
                if (topupHour >= 22) {
                    // Check if current time is before 10:00 (00:00-09:59)
                    if (currentHour < 10) {
                        // Calculate time difference
                        const timeDiff = now - topupTime;
                        const hoursDiff = timeDiff / (1000 * 60 * 60);
                        
                        // If within 12 hours window (22:00 to 10:00 next day)
                        if (hoursDiff < 12) {
                            const nextTopupTime = new Date(now);
                            nextTopupTime.setHours(10, 0, 0, 0);
                            nextTopupTime.setMinutes(0, 0, 0);
                            
                            // If we're past midnight, next topup is today at 10:00
                            // Otherwise it's tomorrow at 10:00
                            if (now.getDate() !== topupTime.getDate()) {
                                // Different day, can topup today at 10:00
                                nextTopupTime.setDate(now.getDate());
                            } else {
                                // Same day, can topup tomorrow at 10:00
                                nextTopupTime.setDate(now.getDate() + 1);
                            }
                            
                            return res.status(400).json({
                                success: false,
                                message: `Topup di jam 10 malam akan bisa kembali topup jam 10 pagi. Anda bisa topup lagi setelah pukul ${nextTopupTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
                            });
                        }
                    }
                }
            }
        }

        // Create transaction with pending status
        const transaction = await Transaction.create({
            userId: user._id,
            type: type || 'topup',
            amount,
            price: price || 0,
            method: method || null,
            description,
            status: type === 'topup' ? 'pending' : 'paid' // Topup needs payment confirmation
        });

        // Only update coins if not topup (topup needs payment confirmation)
        if (type !== 'topup' && amount > 0) {
            user.coins += amount;
            await user.save();
        }

        res.json({
            success: true,
            message: type === 'topup' ? 'Transaksi dibuat! Silakan lakukan pembayaran.' : 'Transaksi berhasil!',
            transaction,
            user: {
                id: user._id,
                coins: user.coins
            }
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Confirm payment (Admin only or user with proof)
router.put('/:id/confirm', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const transaction = await Transaction.findById(req.params.id);
        if (!transaction) {
            return res.status(404).json({ 
                success: false, 
                message: 'Transaksi tidak ditemukan!' 
            });
        }

        // Check if user is admin or transaction owner
        if (!user.isAdmin && transaction.userId.toString() !== req.userId) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        if (transaction.status !== 'pending') {
            return res.status(400).json({ 
                success: false, 
                message: 'Transaksi sudah dikonfirmasi atau dibatalkan!' 
            });
        }

        // Update transaction status
        transaction.status = 'paid';
        transaction.confirmedBy = user._id;
        transaction.confirmedAt = new Date();
        if (req.body.paymentProof) {
            transaction.paymentProof = req.body.paymentProof;
        }
        if (req.body.paymentNote) {
            transaction.paymentNote = req.body.paymentNote;
        }
        await transaction.save();

        // Update user coins if topup
        if (transaction.type === 'topup' && transaction.amount > 0) {
            const targetUser = await User.findById(transaction.userId);
            if (targetUser) {
                targetUser.coins += transaction.amount;
                await targetUser.save();
            }
        }

        res.json({
            success: true,
            message: 'Pembayaran berhasil dikonfirmasi!',
            transaction
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get pending transactions (for user)
router.get('/pending/user', verifyToken, async (req, res) => {
    try {
        const transactions = await Transaction.find({ 
            userId: req.userId,
            status: 'pending'
        }).sort({ createdAt: -1 });

        res.json({ success: true, transactions });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Update transaction (for user to submit payment proof)
router.put('/:id', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const transaction = await Transaction.findById(req.params.id);
        if (!transaction) {
            return res.status(404).json({ 
                success: false, 
                message: 'Transaksi tidak ditemukan!' 
            });
        }

        // Check if user owns this transaction OR is admin (for cancel)
        const isOwner = transaction.userId.toString() === req.userId;
        const isAdmin = user.isAdmin;
        
        if (!isOwner && !isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        // If admin is trying to cancel, allow it
        if (isAdmin && req.body.status === 'cancelled') {
            transaction.status = 'cancelled';
            await transaction.save();
            return res.json({
                success: true,
                message: 'Transaksi berhasil dibatalkan!',
                transaction
            });
        }

        // Only owner can update payment proof and note
        if (!isOwner) {
            return res.status(403).json({ 
                success: false, 
                message: 'Hanya pemilik transaksi yang dapat mengupdate bukti pembayaran!' 
            });
        }

        // Update transaction with payment proof and note
        if (req.body.paymentProof) {
            transaction.paymentProof = req.body.paymentProof;
        }
        if (req.body.paymentNote !== undefined) {
            transaction.paymentNote = req.body.paymentNote;
        }
        
        await transaction.save();

        res.json({
            success: true,
            message: 'Transaksi berhasil diperbarui!',
            transaction
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

module.exports = router;

