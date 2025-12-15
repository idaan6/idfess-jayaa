const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { verifyToken } = require('./auth');

// Get all users (Admin only)
router.get('/', verifyToken, async (req, res) => {
    try {
        const currentUser = await User.findById(req.userId);
        if (!currentUser || !currentUser.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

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

// Update user avatar - MUST be before /:id route to avoid route conflict
router.put('/avatar', verifyToken, async (req, res) => {
    console.log('=== AVATAR ROUTE HANDLER CALLED ===');
    console.log('Request received at:', new Date().toISOString());
    console.log('Request body exists:', !!req.body);
    console.log('Request body keys:', req.body ? Object.keys(req.body) : 'no body');
    
    let userId = null;
    try {
        console.log('=== AVATAR UPDATE REQUEST START ===');
        userId = req.userId;
        console.log('User ID from token:', userId);
        
        if (!userId) {
            console.error('No user ID in token');
            return res.status(401).json({ 
                success: false, 
                message: 'Token tidak valid!' 
            });
        }
        
        const user = await User.findById(userId);
        if (!user) {
            console.error('User not found:', userId);
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        console.log('User found:', user.username);
        
        // Check if request body exists
        if (!req.body) {
            console.error('Request body is missing');
            return res.status(400).json({ 
                success: false, 
                message: 'Request body tidak ditemukan!' 
            });
        }
        
        const { avatar } = req.body;
        console.log('Avatar data type:', typeof avatar);
        console.log('Avatar is null:', avatar === null);
        console.log('Avatar is undefined:', avatar === undefined);
        console.log('Avatar data length:', avatar ? avatar.length : 0);

        // Validate avatar (should be base64 string or null/undefined)
        if (avatar !== null && avatar !== undefined && avatar !== '') {
            if (typeof avatar !== 'string') {
                console.error('Invalid avatar type:', typeof avatar);
                return res.status(400).json({ 
                    success: false, 
                    message: 'Format avatar tidak valid! Harus base64 image.' 
                });
            }

            // Check if it's a valid base64 image
            if (!avatar.startsWith('data:image/')) {
                console.error('Invalid avatar format, does not start with data:image/');
                return res.status(400).json({ 
                    success: false, 
                    message: 'Format avatar tidak valid! Harus base64 image dengan prefix data:image/.' 
                });
            }

            // Check file size (max 2MB for base64)
            // Remove data URL prefix for size calculation
            const base64Data = avatar.split(',')[1] || avatar;
            const base64Size = (base64Data.length * 3) / 4;
            const maxSize = 2 * 1024 * 1024; // 2MB
            console.log('Avatar size:', base64Size, 'bytes, max:', maxSize);
            
            if (base64Size > maxSize) {
                console.error('Avatar too large:', base64Size, 'bytes');
                return res.status(400).json({ 
                    success: false, 
                    message: 'Ukuran foto terlalu besar! Maksimal 2MB.' 
                });
            }
        }

        // Update avatar (set to null if empty string or undefined)
        const avatarValue = (avatar && avatar !== '') ? avatar : null;
        console.log('Setting avatar, value length:', avatarValue ? avatarValue.length : 0);
        
        // Use updateOne to avoid triggering password hash and hooks
        console.log('Updating user avatar in database...');
        
        // Try direct update using updateOne
        let updateResult;
        try {
            updateResult = await User.updateOne(
                { _id: userId },
                { $set: { avatar: avatarValue } }
            );
            console.log('Update result:', {
                matchedCount: updateResult.matchedCount,
                modifiedCount: updateResult.modifiedCount,
                acknowledged: updateResult.acknowledged
            });
        } catch (updateError) {
            console.error('=== ERROR IN updateOne ===');
            console.error('Error name:', updateError.name);
            console.error('Error message:', updateError.message);
            console.error('Error code:', updateError.code);
            if (updateError.name === 'ValidationError') {
                console.error('Validation errors:', updateError.errors);
            }
            return res.status(500).json({ 
                success: false, 
                message: 'Gagal menyimpan foto profile!', 
                error: updateError.message || 'Unknown error'
            });
        }
        
        if (updateResult.matchedCount === 0) {
            console.error('User not found for update');
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        
        // Get updated user
        let updatedUser;
        try {
            updatedUser = await User.findById(userId).select('-password');
        } catch (findError) {
            console.error('=== ERROR FINDING UPDATED USER ===');
            console.error('Error name:', findError.name);
            console.error('Error message:', findError.message);
            return res.status(500).json({ 
                success: false, 
                message: 'Gagal mengambil data user yang diupdate!', 
                error: findError.message || 'Unknown error'
            });
        }
        
        if (!updatedUser) {
            console.error('User not found after update');
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan setelah update!' 
            });
        }
        
        console.log('User avatar updated successfully');
        console.log('Updated user avatar exists:', !!updatedUser.avatar);
        console.log('Updated user avatar length:', updatedUser.avatar ? updatedUser.avatar.length : 0);
        
        res.json({ 
            success: true, 
            message: 'Foto profile berhasil diupdate!',
            user: updatedUser
        });
    } catch (error) {
        console.error('=== FATAL ERROR in avatar update ===');
        console.error('Error name:', error.name);
        console.error('Error message:', error.message);
        console.error('Error stack:', error.stack);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message || 'Unknown error'
        });
    }
});

// Get user by ID
router.get('/:id', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('-password');
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        res.json({ success: true, user });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Update user (Admin only for status changes)
router.put('/:id', verifyToken, async (req, res) => {
    console.log('=== PUT /:id ROUTE HANDLER CALLED ===');
    console.log('Request params id:', req.params.id);
    console.log('Request path:', req.path);
    
    // Check if this is actually an avatar request
    if (req.params.id === 'avatar') {
        console.error('ERROR: /avatar request caught by /:id route!');
        return res.status(400).json({ 
            success: false, 
            message: 'Route conflict detected! Avatar request should not reach /:id route.' 
        });
    }
    
    try {
        const currentUser = await User.findById(req.userId);
        const targetUser = await User.findById(req.params.id);

        if (!targetUser) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        // Only admin can change status, coins, or isAdmin
        if (req.body.status || req.body.coins !== undefined || req.body.isAdmin !== undefined) {
            if (!currentUser || !currentUser.isAdmin) {
                return res.status(403).json({ 
                    success: false, 
                    message: 'Akses ditolak!' 
                });
            }
        }

        // Update user
        Object.keys(req.body).forEach(key => {
            if (req.body[key] !== undefined) {
                targetUser[key] = req.body[key];
            }
        });

        await targetUser.save();

        res.json({ 
            success: true, 
            message: 'User berhasil diupdate!',
            user: await User.findById(req.params.id).select('-password')
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Transfer coins to another user
router.post('/transfer', verifyToken, async (req, res) => {
    try {
        const fromUser = await User.findById(req.userId);
        if (!fromUser) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const { toUsername, amount, note } = req.body;

        // Validate input
        if (!toUsername || !toUsername.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Username penerima harus diisi!' 
            });
        }

        if (!amount || amount <= 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Jumlah koin harus lebih dari 0!' 
            });
        }

        if (amount > fromUser.coins) {
            return res.status(400).json({ 
                success: false, 
                message: 'Koin tidak cukup!' 
            });
        }

        // Find recipient user
        const toUser = await User.findOne({ username: toUsername.trim() });
        if (!toUser) {
            return res.status(404).json({ 
                success: false, 
                message: 'User penerima tidak ditemukan!' 
            });
        }

        // Cannot transfer to self
        if (toUser._id.toString() === fromUser._id.toString()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Tidak dapat transfer koin ke diri sendiri!' 
            });
        }

        // Check if recipient is banned or timeout
        if (toUser.status === 'banned') {
            return res.status(403).json({ 
                success: false, 
                message: 'User penerima telah di-banned!' 
            });
        }

        // Transfer coins
        fromUser.coins -= amount;
        toUser.coins += amount;

        await fromUser.save();
        await toUser.save();

        // Create transaction records for both users
        const transferDescription = note ? `Transfer ke ${toUser.username}: ${note}` : `Transfer ke ${toUser.username}`;
        const receivedDescription = note ? `Transfer dari ${fromUser.username}: ${note}` : `Transfer dari ${fromUser.username}`;

        await Transaction.create({
            userId: fromUser._id,
            type: 'transfer',
            amount: -amount,
            description: transferDescription,
            status: 'paid',
            toUserId: toUser._id,
            fromUserId: fromUser._id
        });

        await Transaction.create({
            userId: toUser._id,
            type: 'received',
            amount: amount,
            description: receivedDescription,
            status: 'paid',
            toUserId: toUser._id,
            fromUserId: fromUser._id
        });

        // Get updated user
        const updatedFromUser = await User.findById(fromUser._id).select('_id username email coins isAdmin status');

        res.json({
            success: true,
            message: `Berhasil transfer ${amount} koin ke ${toUser.username}!`,
            user: {
                id: updatedFromUser._id,
                _id: updatedFromUser._id,
                username: updatedFromUser.username,
                email: updatedFromUser.email,
                coins: updatedFromUser.coins,
                isAdmin: updatedFromUser.isAdmin,
                status: updatedFromUser.status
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

// Delete user account (User can delete own account)
router.delete('/me', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }
        
        // Prevent admin from deleting themselves
        if (user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Admin tidak dapat menghapus akun sendiri!' 
            });
        }
        
        const userId = user._id;
        
        // Delete user's posts
        const Post = require('../models/Post');
        await Post.deleteMany({ userId: userId });
        
        // Delete user's transactions
        await Transaction.deleteMany({ userId: userId });
        
        // Delete user's chat messages
        const Chat = require('../models/Chat');
        await Chat.deleteMany({ userId: userId });
        
        // Delete user's secret messages
        const SecretMessage = require('../models/SecretMessage');
        await SecretMessage.deleteMany({ 
            $or: [
                { fromUserId: userId },
                { toUserId: userId }
            ]
        });
        
        // Delete user account
        await User.findByIdAndDelete(userId);
        
        res.json({ 
            success: true, 
            message: 'Akun berhasil dihapus!' 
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

