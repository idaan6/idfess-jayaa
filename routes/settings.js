const express = require('express');
const router = express.Router();
const Settings = require('../models/Settings');
const User = require('../models/User');
const { verifyToken } = require('./auth');

// Get settings
router.get('/', async (req, res) => {
    try {
        const settings = await Settings.getSettings();
        res.json({ success: true, settings });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Update settings (Admin only)
router.put('/', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user || !user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        const { postCost, welcomeCoins } = req.body;

        if (postCost !== undefined && (isNaN(postCost) || postCost < 1)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Biaya post harus minimal 1 koin!' 
            });
        }

        if (welcomeCoins !== undefined && (isNaN(welcomeCoins) || welcomeCoins < 0)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Koin gratis harus 0 atau lebih!' 
            });
        }

        const settings = await Settings.getSettings();
        
        if (postCost !== undefined) settings.postCost = postCost;
        if (welcomeCoins !== undefined) settings.welcomeCoins = welcomeCoins;

        await settings.save();

        res.json({
            success: true,
            message: 'Settings berhasil disimpan!',
            settings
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

