const express = require('express');
const router = express.Router();
const Announcement = require('../models/Announcement');
const User = require('../models/User');
const { verifyToken } = require('./auth');

// Get active announcement (for banner)
router.get('/', async (req, res) => {
    try {
        const announcement = await Announcement.findOne({ 
            isActive: true,
            isBanner: true 
        })
            .sort({ createdAt: -1 });
        
        res.json({ 
            success: true, 
            announcement: announcement || null 
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Get all announcements (for announcements page)
router.get('/all', async (req, res) => {
    try {
        // Get announcements that are not banners (isBanner: false or not set)
        const announcements = await Announcement.find({ 
            isActive: true,
            $or: [
                { isBanner: false },
                { isBanner: { $exists: false } }
            ]
        })
            .populate('userId', 'username _id')
            .populate('likes', 'username _id')
            .sort({ createdAt: -1 });
        
        res.json({ 
            success: true, 
            announcements 
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Create/Update announcement (Admin only)
router.post('/', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user || !user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        const { text, color, isBanner } = req.body;

        if (!text || !text.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Pesan announcement tidak boleh kosong!' 
            });
        }

        // If it's a banner announcement, deactivate all existing banner announcements
        if (isBanner) {
            await Announcement.updateMany({ isBanner: true }, { isActive: false });
        }

        // Create new announcement
        const announcement = await Announcement.create({
            text: text.trim(),
            color: color || '#ff6b6b',
            isActive: true,
            isBanner: isBanner || false,
            userId: user._id,
            username: user.username,
            likes: [],
            comments: []
        });

        res.json({
            success: true,
            message: 'Announcement berhasil dipublish!',
            announcement
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Remove all announcements (Admin only) - for banner removal
router.delete('/', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user || !user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        await Announcement.updateMany({}, { isActive: false });

        res.json({ 
            success: true, 
            message: 'Announcement berhasil dihapus!' 
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Delete specific announcement (Admin only)
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user || !user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        const announcement = await Announcement.findById(req.params.id);
        if (!announcement) {
            return res.status(404).json({ 
                success: false, 
                message: 'Announcement tidak ditemukan!' 
            });
        }

        // Delete the announcement
        await Announcement.findByIdAndDelete(req.params.id);

        res.json({ 
            success: true, 
            message: 'Pengumuman berhasil dihapus!' 
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Toggle like announcement
router.post('/:id/like', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const announcement = await Announcement.findById(req.params.id);
        if (!announcement) {
            return res.status(404).json({ 
                success: false, 
                message: 'Announcement tidak ditemukan!' 
            });
        }

        // Check if user already liked
        const likeIndex = announcement.likes.findIndex(
            likeId => likeId.toString() === user._id.toString()
        );

        if (likeIndex > -1) {
            // Unlike: remove user from likes
            announcement.likes.splice(likeIndex, 1);
        } else {
            // Like: add user to likes
            announcement.likes.push(user._id);
        }

        await announcement.save();

        res.json({
            success: true,
            isLiked: likeIndex === -1, // true if was not liked (now liked)
            likesCount: announcement.likes.length
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Add comment to announcement
router.post('/:id/comment', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const announcement = await Announcement.findById(req.params.id);
        if (!announcement) {
            return res.status(404).json({ 
                success: false, 
                message: 'Announcement tidak ditemukan!' 
            });
        }

        const { content, isAnonymous } = req.body;

        if (!content || !content.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Komentar tidak boleh kosong!' 
            });
        }

        // Add comment
        announcement.comments.push({
            userId: user._id,
            username: isAnonymous ? 'Anonymous' : user.username,
            content: content.trim(),
            isAnonymous: isAnonymous || false,
            createdAt: new Date()
        });

        await announcement.save();

        res.json({
            success: true,
            message: 'Komentar berhasil ditambahkan!',
            comment: announcement.comments[announcement.comments.length - 1]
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

