const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Post = require('../models/Post');
const { verifyToken } = require('./auth');

// Middleware to check admin
const checkAdmin = async (req, res, next) => {
    try {
        const user = await User.findById(req.userId);
        if (!user || !user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }
        next();
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
};

// Get all users for admin
router.get('/users', verifyToken, checkAdmin, async (req, res) => {
    try {
        const users = await User.find({ username: { $ne: 'admin' } })
            .select('-password')
            .sort({ createdAt: -1 });
        
        res.json({ success: true, users });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get all posts for admin
router.get('/posts', verifyToken, checkAdmin, async (req, res) => {
    try {
        const posts = await Post.find()
            .populate('userId', 'username badges')
            .sort({ createdAt: -1 });
        
        res.json({ success: true, posts });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Update user badges
router.put('/users/:userId/badges', verifyToken, checkAdmin, async (req, res) => {
    try {
        const { badges } = req.body;
        const user = await User.findById(req.params.userId);
        
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        
        // Validate badges
        const validBadges = ['verified', 'check', 'cool', 'vip', 'premium'];
        const filteredBadges = badges.filter(badge => validBadges.includes(badge));
        
        user.badges = filteredBadges;
        await user.save();
        
        res.json({ 
            success: true, 
            message: 'Badge berhasil diperbarui!',
            user: {
                id: user._id,
                username: user.username,
                badges: user.badges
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

// Get chat queue (pending chats) - Admin only
router.get('/chats/queue', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Chat = require('../models/Chat');
        
        // Get unique pending chats (group by userId, get latest)
        const pendingChats = await Chat.aggregate([
            { $match: { status: 'pending' } },
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: '$userId',
                    latestChat: { $first: '$$ROOT' },
                    messageCount: { $sum: 1 }
                }
            },
            { $sort: { 'latestChat.createdAt': 1 } } // Oldest first (queue order)
        ]);
        
        // Populate user info
        const populatedChats = await Chat.populate(pendingChats, {
            path: 'latestChat.userId',
            select: 'username email'
        });
        
        res.json({ 
            success: true, 
            queue: populatedChats.map(item => ({
                ...item.latestChat,
                messageCount: item.messageCount
            }))
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get active chats - Admin only
router.get('/chats/active', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Chat = require('../models/Chat');
        
        // Get unique active chats
        const activeChats = await Chat.aggregate([
            { $match: { status: 'active' } },
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: '$userId',
                    latestChat: { $first: '$$ROOT' },
                    messageCount: { $sum: 1 }
                }
            },
            { $sort: { 'latestChat.acceptedAt': 1 } }
        ]);
        
        // Populate user info
        const populatedChats = await Chat.populate(activeChats, {
            path: 'latestChat.userId latestChat.acceptedBy',
            select: 'username email'
        });
        
        res.json({ 
            success: true, 
            active: populatedChats.map(item => ({
                ...item.latestChat,
                messageCount: item.messageCount
            }))
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get all chat messages (Admin only)
router.get('/chats', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Chat = require('../models/Chat');
        const chats = await Chat.find()
            .populate('userId', 'username email')
            .populate('acceptedBy', 'username')
            .sort({ createdAt: -1 })
            .limit(200);
        
        res.json({ success: true, chats });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Accept chat from queue - Admin only
router.post('/chats/:chatId/accept', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Chat = require('../models/Chat');
        const adminId = req.userId;
        
        // Find the chat (get latest message from this user)
        const chat = await Chat.findById(req.params.chatId);
        if (!chat) {
            return res.status(404).json({ 
                success: false, 
                message: 'Chat tidak ditemukan!' 
            });
        }
        
        if (chat.status !== 'pending') {
            return res.status(400).json({ 
                success: false, 
                message: 'Chat sudah tidak dalam antrian!' 
            });
        }
        
        // Update all pending messages from this user to active
        await Chat.updateMany(
            { 
                userId: chat.userId, 
                status: 'pending' 
            },
            { 
                status: 'active',
                acceptedAt: new Date(),
                acceptedBy: adminId
            }
        );
        
        // Send notification to Telegram
        const { sendMessageToAdmin } = require('../services/telegramBot');
        await sendMessageToAdmin(
            chat.userId,
            chat.username,
            '✅ Chat Anda telah diterima oleh admin. Silakan mulai percakapan!'
        );
        
        res.json({ 
            success: true, 
            message: 'Chat berhasil diterima!' 
        });
    } catch (error) {
        console.error('Error accepting chat:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// End chat - Admin only
router.post('/chats/:chatId/end', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Chat = require('../models/Chat');
        
        // Find the chat
        const chat = await Chat.findById(req.params.chatId);
        if (!chat) {
            return res.status(404).json({ 
                success: false, 
                message: 'Chat tidak ditemukan!' 
            });
        }
        
        if (chat.status !== 'active') {
            return res.status(400).json({ 
                success: false, 
                message: 'Chat tidak aktif!' 
            });
        }
        
        // Update all active messages from this user to ended
        await Chat.updateMany(
            { 
                userId: chat.userId, 
                status: 'active' 
            },
            { 
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        res.json({ 
            success: true, 
            message: 'Chat berhasil diakhiri!' 
        });
    } catch (error) {
        console.error('Error ending chat:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get chat messages for specific user (Admin only)
router.get('/chats/user/:userId', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Chat = require('../models/Chat');
        const chats = await Chat.find({ userId: req.params.userId })
            .populate('userId', 'username email')
            .populate('acceptedBy', 'username')
            .sort({ createdAt: 1 });
        
        res.json({ success: true, chats });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get pending transactions with payment proof (for admin)
router.get('/transactions/pending', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Transaction = require('../models/Transaction');
        const transactions = await Transaction.find({ 
            status: 'pending',
            type: 'topup'
        })
            .populate('userId', 'username email')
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

// Give coins to user (Admin only)
router.post('/users/:userId/give-coins', verifyToken, checkAdmin, async (req, res) => {
    try {
        const Transaction = require('../models/Transaction');
        const { amount, note } = req.body;
        
        // Validate input
        if (!amount || amount <= 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Jumlah koin harus lebih dari 0!' 
            });
        }
        
        // Find target user
        const targetUser = await User.findById(req.params.userId);
        if (!targetUser) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        
        // Get admin user
        const adminUser = await User.findById(req.userId);
        
        // Add coins to user
        targetUser.coins += amount;
        await targetUser.save();
        
        // Create transaction record
        const description = note ? `Koin dari admin: ${note}` : `Koin dari admin`;
        await Transaction.create({
            userId: targetUser._id,
            type: 'topup', // Using topup type for admin gift
            amount: amount,
            description: description,
            status: 'paid',
            confirmedBy: adminUser._id,
            confirmedAt: new Date()
        });
        
        // Get updated user
        const updatedUser = await User.findById(targetUser._id).select('-password');
        
        res.json({
            success: true,
            message: `Berhasil memberikan ${amount} koin ke ${targetUser.username}!`,
            user: updatedUser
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

