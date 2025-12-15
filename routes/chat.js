const express = require('express');
const router = express.Router();
const Chat = require('../models/Chat');
const User = require('../models/User');
const { verifyToken } = require('./auth');
const { sendMessageToAdmin, notifyAdminNewChatRequest } = require('../services/telegramBot');

// Start chat with admin (send notification to Telegram)
router.post('/start', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        
        // Auto-end old pending chats (older than 2 hours) before checking
        const twoHoursAgo = new Date();
        twoHoursAgo.setHours(twoHoursAgo.getHours() - 2);
        
        await Chat.updateMany(
            {
                userId: userId,
                status: 'pending',
                createdAt: { $lt: twoHoursAgo }
            },
            {
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        // Check if user already has pending or active chat (recent ones)
        const existingChat = await Chat.findOne({
            userId: userId,
            status: { $in: ['pending', 'active'] },
            $or: [
                { status: 'active', createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
                { status: 'pending', createdAt: { $gte: twoHoursAgo } }
            ]
        });
        
        if (existingChat) {
            return res.status(400).json({ 
                success: false, 
                message: existingChat.status === 'pending' 
                    ? 'Anda sudah memiliki chat dalam antrian. Tunggu admin menerima chat Anda.' 
                    : 'Anda sudah memiliki chat aktif dengan admin.'
            });
        }
        
        // Create initial chat message with pending status
        const chatMessage = await Chat.create({
            userId: userId,
            username: user.username,
            message: 'User ingin memulai chat dengan admin',
            direction: 'user_to_admin',
            isRead: false,
            status: 'pending'
        });
        
        // Send notification to Telegram admin
        console.log(`📤 Sending chat request notification to Telegram for user: ${user.username}`);
        const notificationSent = await notifyAdminNewChatRequest(
            userId,
            user.username,
            chatMessage._id.toString()
        );
        
        if (notificationSent) {
            console.log(`✅ Notification sent to Telegram successfully`);
        } else {
            console.log(`⚠️ Failed to send notification to Telegram`);
        }
        
        res.json({
            success: true,
            message: 'Permintaan chat telah dikirim ke admin. Admin akan segera merespons.',
            chat: chatMessage,
            status: 'pending',
            notificationSent: !!notificationSent
        });
    } catch (error) {
        console.error('Error starting chat:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Send message from user to admin
router.post('/send', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        const { message } = req.body;
        
        if (!message || !message.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Pesan tidak boleh kosong!' 
            });
        }
        
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        
        // Check if user has active chat
        const activeChat = await Chat.findOne({
            userId: userId,
            status: 'active'
        });
        
        // If no active chat, create new one with pending status
        let chatMessage;
        if (!activeChat) {
            chatMessage = await Chat.create({
                userId: userId,
                username: user.username,
                message: message.trim(),
                direction: 'user_to_admin',
                isRead: false,
                status: 'pending'
            });
        } else {
            // If active chat exists, add message to existing conversation
            chatMessage = await Chat.create({
                userId: userId,
                username: user.username,
                message: message.trim(),
                direction: 'user_to_admin',
                isRead: false,
                status: 'active'
            });
        }
        
        // Send to Telegram admin only if chat is active
        if (activeChat || chatMessage.status === 'active') {
            const telegramMessageId = await sendMessageToAdmin(
                userId, 
                user.username, 
                message.trim()
            );
            
            // Update telegram message ID if sent successfully
            if (telegramMessageId) {
                chatMessage.telegramMessageId = telegramMessageId;
                await chatMessage.save();
            }
        }
        
        res.json({
            success: true,
            message: activeChat ? 'Pesan berhasil dikirim!' : 'Pesan Anda masuk ke antrian. Admin akan segera merespons.',
            chat: chatMessage,
            status: chatMessage.status
        });
    } catch (error) {
        console.error('Error sending chat message:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get chat status for current user
router.get('/status', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        
        // Auto-end old chats (older than 24 hours)
        const oneDayAgo = new Date();
        oneDayAgo.setHours(oneDayAgo.getHours() - 24);
        
        // Auto-end pending chats older than 2 hours (user can create new queue)
        const twoHoursAgo = new Date();
        twoHoursAgo.setHours(twoHoursAgo.getHours() - 2);
        
        // End old active/pending chats (older than 24 hours)
        await Chat.updateMany(
            {
                userId: userId,
                status: { $in: ['active', 'pending'] },
                createdAt: { $lt: oneDayAgo }
            },
            {
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        // Auto-end pending chats older than 2 hours (allow user to create new queue)
        await Chat.updateMany(
            {
                userId: userId,
                status: 'pending',
                createdAt: { $lt: twoHoursAgo }
            },
            {
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        // Check if user has active or pending chat (recent ones, within 2 hours for pending, 24 hours for active)
        const activeChat = await Chat.findOne({
            userId: userId,
            status: { $in: ['active', 'pending'] },
            $or: [
                { status: 'active', createdAt: { $gte: oneDayAgo } },
                { status: 'pending', createdAt: { $gte: twoHoursAgo } }
            ]
        }).sort({ createdAt: -1 });
        
        if (!activeChat) {
            return res.json({
                success: true,
                status: 'none',
                message: 'Tidak ada chat aktif'
            });
        }
        
        // Count pending chats before this user (only count unique users, not messages)
        // Get all unique user IDs with pending chats created before this user's chat
        const pendingChatsBefore = await Chat.distinct('userId', {
            status: 'pending',
            createdAt: { $lt: activeChat.createdAt, $gte: twoHoursAgo }
        });
        
        // Exclude current user from count
        const pendingBefore = pendingChatsBefore.filter(id => id.toString() !== userId.toString()).length;
        
        res.json({
            success: true,
            status: activeChat.status,
            queuePosition: activeChat.status === 'pending' ? pendingBefore + 1 : null,
            chatId: activeChat._id
        });
    } catch (error) {
        console.error('Error getting chat status:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Cancel queue (user cancels their pending chat)
router.post('/cancel', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        
        // Find user's pending chat
        const pendingChat = await Chat.findOne({
            userId: userId,
            status: 'pending'
        });
        
        if (!pendingChat) {
            return res.status(404).json({ 
                success: false, 
                message: 'Tidak ada antrian yang dapat dibatalkan!' 
            });
        }
        
        // Update all pending messages from this user to ended
        await Chat.updateMany(
            { 
                userId: userId, 
                status: 'pending' 
            },
            { 
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        res.json({
            success: true,
            message: 'Antrian berhasil dibatalkan!'
        });
    } catch (error) {
        console.error('Error canceling queue:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get chat messages for current user
router.get('/messages', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        
        // Get messages for user's active/pending chat session
        const activeChat = await Chat.findOne({
            userId: userId,
            status: { $in: ['active', 'pending'] }
        }).sort({ createdAt: -1 });
        
        if (!activeChat) {
            // If no active chat, return empty (don't show ended chat history)
            return res.json({
                success: true,
                messages: [],
                status: 'none'
            });
        }
        
        // Get all messages for this chat session (same userId and same day)
        // Only get messages that are NOT ended
        const chatStartDate = new Date(activeChat.createdAt);
        chatStartDate.setHours(0, 0, 0, 0);
        
        const messages = await Chat.find({
            userId: userId,
            status: { $ne: 'ended' }, // Exclude ended messages
            createdAt: { $gte: chatStartDate }
        })
            .sort({ createdAt: 1 })
            .limit(100);
        
        res.json({
            success: true,
            messages: messages,
            status: activeChat.status,
            queuePosition: activeChat.status === 'pending' ? await Chat.countDocuments({
                status: 'pending',
                createdAt: { $lt: activeChat.createdAt }
            }) + 1 : null
        });
    } catch (error) {
        console.error('Error getting chat messages:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get unread message count for user
router.get('/unread/count', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        
        const count = await Chat.countDocuments({
            userId: userId,
            direction: 'admin_to_user',
            isRead: false
        });
        
        res.json({
            success: true,
            count: count
        });
    } catch (error) {
        console.error('Error getting unread count:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Mark messages as read
router.put('/read', verifyToken, async (req, res) => {
    try {
        const userId = req.userId;
        
        await Chat.updateMany(
            { 
                userId: userId, 
                direction: 'admin_to_user',
                isRead: false 
            },
            { 
                isRead: true,
                readAt: new Date()
            }
        );
        
        res.json({
            success: true,
            message: 'Pesan ditandai sebagai sudah dibaca'
        });
    } catch (error) {
        console.error('Error marking messages as read:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

module.exports = router;

