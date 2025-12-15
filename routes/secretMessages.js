const express = require('express');
const router = express.Router();
const SecretMessage = require('../models/SecretMessage');
const Post = require('../models/Post');
const User = require('../models/User');
const { verifyToken } = require('./auth');

// Get inbox (messages received by user)
router.get('/inbox', verifyToken, async (req, res) => {
    try {
        const messages = await SecretMessage.find({ toUserId: req.userId })
            .populate('postId', 'content category userId')
            .populate('fromUserId', 'username _id')
            .populate('toUserId', 'username _id')
            .populate('parentMessageId')
            .populate('replies')
            .sort({ createdAt: -1 });

        res.json({ success: true, messages });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get sent messages
router.get('/sent', verifyToken, async (req, res) => {
    try {
        const messages = await SecretMessage.find({ fromUserId: req.userId })
            .populate('postId', 'content category userId')
            .populate('toUserId', 'username _id')
            .populate('fromUserId', 'username _id')
            .populate('parentMessageId')
            .populate('replies')
            .sort({ createdAt: -1 });

        res.json({ success: true, messages });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get conversation (messages between two users for a post)
router.get('/conversation/:postId', verifyToken, async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId);
        if (!post) {
            return res.status(404).json({ 
                success: false, 
                message: 'Post tidak ditemukan!' 
            });
        }

        // Get all messages for this post where current user is involved
        // Either as sender or receiver
        const messages = await SecretMessage.find({
            postId: req.params.postId,
            $or: [
                { fromUserId: req.userId },
                { toUserId: req.userId }
            ]
        })
        .populate('fromUserId', 'username _id')
        .populate('toUserId', 'username _id')
        .populate('parentMessageId')
        .populate('replies')
        .sort({ createdAt: 1 });

        res.json({ success: true, messages });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Send secret message
router.post('/send', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const { postId, message } = req.body;

        if (!postId || !message || !message.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Post ID dan pesan harus diisi!' 
            });
        }

        const post = await Post.findById(postId);
        if (!post) {
            return res.status(404).json({ 
                success: false, 
                message: 'Post tidak ditemukan!' 
            });
        }

        // Check if post is anon category
        if (post.category !== 'anon') {
            return res.status(400).json({ 
                success: false, 
                message: 'Hanya post anon yang bisa menerima pesan rahasia!' 
            });
        }

        // Check if user is trying to send message to themselves
        if (post.userId.toString() === req.userId.toString()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Anda tidak bisa mengirim pesan rahasia ke post Anda sendiri!' 
            });
        }

        const postOwner = await User.findById(post.userId);

        // Create secret message
        const secretMessage = await SecretMessage.create({
            postId: post._id,
            fromUserId: user._id,
            fromUsername: user.username,
            toUserId: post.userId,
            toUsername: postOwner.username,
            message: message.trim()
        });

        res.json({
            success: true,
            message: 'Pesan rahasia berhasil dikirim!',
            secretMessage
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Reply to secret message
router.post('/reply/:messageId', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const { message } = req.body;
        if (!message || !message.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Pesan tidak boleh kosong!' 
            });
        }

        const parentMessage = await SecretMessage.findById(req.params.messageId)
            .populate('postId');
        
        if (!parentMessage) {
            return res.status(404).json({ 
                success: false, 
                message: 'Pesan tidak ditemukan!' 
            });
        }

        // Check if user is part of this conversation
        const isSender = parentMessage.fromUserId.toString() === req.userId.toString();
        const isReceiver = parentMessage.toUserId.toString() === req.userId.toString();

        if (!isSender && !isReceiver) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        // Determine recipient (opposite of current user)
        const recipientId = isSender ? parentMessage.toUserId : parentMessage.fromUserId;
        const recipient = await User.findById(recipientId);

        // Create reply
        const reply = await SecretMessage.create({
            postId: parentMessage.postId._id,
            fromUserId: user._id,
            fromUsername: user.username,
            toUserId: recipientId,
            toUsername: recipient.username,
            message: message.trim(),
            parentMessageId: parentMessage._id
        });

        // Add reply to parent message
        parentMessage.replies.push(reply._id);
        await parentMessage.save();

        res.json({
            success: true,
            message: 'Balasan berhasil dikirim!',
            reply
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Mark message as read
router.put('/:id/read', verifyToken, async (req, res) => {
    try {
        const message = await SecretMessage.findById(req.params.id);
        
        if (!message) {
            return res.status(404).json({ 
                success: false, 
                message: 'Pesan tidak ditemukan!' 
            });
        }

        // Check if user is the recipient
        if (message.toUserId.toString() !== req.userId.toString()) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        message.isRead = true;
        await message.save();

        res.json({
            success: true,
            message: 'Pesan ditandai sebagai sudah dibaca'
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get unread count
router.get('/unread/count', verifyToken, async (req, res) => {
    try {
        const count = await SecretMessage.countDocuments({ 
            toUserId: req.userId, 
            isRead: false 
        });

        res.json({ success: true, count });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

module.exports = router;

