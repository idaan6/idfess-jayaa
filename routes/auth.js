const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Settings = require('../models/Settings');
const jwt = require('jsonwebtoken');

// Register
router.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // Check if user exists
        const existingUser = await User.findOne({
            $or: [{ username }, { email }]
        });

        if (existingUser) {
            return res.status(400).json({ 
                success: false, 
                message: 'Username atau email sudah digunakan!' 
            });
        }

        // Get welcome coins from settings
        const settings = await Settings.getSettings();
        const welcomeCoins = settings.welcomeCoins || 50;

        // Create user
        const user = await User.create({
            username,
            email,
            password,
            coins: welcomeCoins,
            isAdmin: false,
            status: 'active'
        });

        // Generate token
        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET || 'idfess_secret_key',
            { expiresIn: '7d' }
        );

        res.json({
            success: true,
            message: 'Registrasi berhasil!',
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                coins: user.coins,
                isAdmin: user.isAdmin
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

// Login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        // Find user
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(401).json({ 
                success: false, 
                message: 'Username tidak ditemukan!' 
            });
        }

        // Check password
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ 
                success: false, 
                message: 'Password salah!' 
            });
        }

        // Check status
        if (user.status === 'banned') {
            return res.status(403).json({ 
                success: false, 
                message: 'Akun Anda telah di-banned!' 
            });
        }

        if (user.status === 'timeout' && user.timeoutUntil) {
            const timeoutUntil = new Date(user.timeoutUntil);
            if (timeoutUntil > new Date()) {
                return res.status(403).json({ 
                    success: false, 
                    message: `Akun Anda dalam timeout hingga ${timeoutUntil.toLocaleString('id-ID')}` 
                });
            } else {
                // Timeout expired, reactivate
                user.status = 'active';
                user.timeoutUntil = null;
                await user.save();
            }
        }

        // Generate token
        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET || 'idfess_secret_key',
            { expiresIn: '7d' }
        );

        res.json({
            success: true,
            message: 'Login berhasil!',
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                coins: user.coins,
                isAdmin: user.isAdmin,
                status: user.status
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

// Verify token middleware
const verifyToken = (req, res, next) => {
    console.log('=== VERIFY TOKEN MIDDLEWARE ===');
    console.log('Method:', req.method, 'Path:', req.path, 'URL:', req.url);
    console.log('Has auth header:', !!req.headers.authorization);
    
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
        console.error('No token found');
        return res.status(401).json({ 
            success: false, 
            message: 'Token tidak ditemukan!' 
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'idfess_secret_key');
        req.userId = decoded.userId;
        console.log('Token verified, userId:', req.userId);
        next();
    } catch (error) {
        console.error('Token verification failed:', error.message);
        return res.status(401).json({ 
            success: false, 
            message: 'Token tidak valid!' 
        });
    }
};

// Get current user
router.get('/me', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId).select('-password');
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

module.exports = router;
module.exports.verifyToken = verifyToken;

