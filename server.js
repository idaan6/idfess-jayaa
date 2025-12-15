const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

// Create uploads directories if they don't exist
// For Render.com, persistent disk is mounted at /uploads (as configured in render.yaml)
// For local development, use ./uploads
// Check if RENDER_EXTERNAL_URL exists (Render sets this automatically)
const uploadsDir = process.env.RENDER_EXTERNAL_URL ? '/uploads' : path.join(__dirname, 'uploads');
const audioDir = path.join(uploadsDir, 'audio');
const filesDir = path.join(uploadsDir, 'files');

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    console.log('✅ Created uploads directory');
}
if (!fs.existsSync(audioDir)) {
    fs.mkdirSync(audioDir, { recursive: true });
    console.log('✅ Created uploads/audio directory');
}
if (!fs.existsSync(filesDir)) {
    fs.mkdirSync(filesDir, { recursive: true });
    console.log('✅ Created uploads/files directory');
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());

// Request logging middleware
app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
        if (req.method === 'PUT' && req.path.includes('/avatar')) {
            console.log('=== AVATAR REQUEST DETECTED ===');
            console.log('Content-Type:', req.headers['content-type']);
            console.log('Content-Length:', req.headers['content-length']);
        }
    }
    next();
});

// Increase body size limit to 50MB for media uploads (base64 images/videos can be large)
app.use(express.json({ 
    limit: '50mb',
    verify: (req, res, buf) => {
        if (req.path.includes('/avatar')) {
            console.log('=== BODY PARSER VERIFY ===');
            console.log('Buffer length:', buf.length);
        }
    }
}));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Error handler for body parser
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        console.error('=== BODY PARSER ERROR ===');
        console.error('Error:', err.message);
        console.error('Request path:', req.path);
        return res.status(400).json({ 
            success: false, 
            message: 'Request body tidak valid!', 
            error: err.message 
        });
    }
    next(err);
});

// Log after body parser
app.use((req, res, next) => {
    if (req.method === 'PUT' && req.path.includes('/avatar')) {
        console.log('=== AFTER BODY PARSER ===');
        console.log('Request body exists:', !!req.body);
        console.log('Request body keys:', req.body ? Object.keys(req.body) : 'no body');
    }
    next();
});
// Serve static files
app.use(express.static(path.join(__dirname)));

// Serve uploaded audio files (use uploadsDir variable for Render persistent disk)
app.use('/uploads/audio', express.static(path.join(uploadsDir, 'audio')));
// Serve uploaded files (mp4, png, jpg, pdf, etc.)
app.use('/uploads/files', express.static(path.join(uploadsDir, 'files')));

// MongoDB Connection Configuration
const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/idfess';
const mongoOptions = {
    // SSL/TLS Configuration
    ssl: process.env.MONGODB_SSL === 'true' || mongoUri.includes('mongodb+srv://'),
    tls: process.env.MONGODB_TLS === 'true' || mongoUri.includes('mongodb+srv://'),
    tlsAllowInvalidCertificates: process.env.MONGODB_TLS_ALLOW_INVALID === 'true' || false,
    tlsAllowInvalidHostnames: process.env.MONGODB_TLS_ALLOW_INVALID === 'true' || false,
    // Connection options
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    // Retry options
    retryWrites: true,
    w: 'majority'
};

// Jika menggunakan MongoDB Atlas atau connection string dengan SSL
if (mongoUri.includes('mongodb+srv://') || mongoUri.includes('ssl=true')) {
    mongoOptions.ssl = true;
    mongoOptions.tls = true;
}

console.log('🔌 Connecting to MongoDB...');
if (mongoUri.includes('mongodb+srv://')) {
    console.log('📡 Using MongoDB Atlas (SSL enabled)');
} else if (mongoUri !== 'mongodb://localhost:27017/idfess') {
    console.log('🌐 Using custom MongoDB connection');
} else {
    console.log('💻 Using local MongoDB');
}

mongoose.connect(mongoUri, mongoOptions)
.then(() => {
    console.log('✅ MongoDB Connected successfully');
    // Initialize default admin user
    initializeAdmin();
    // Initialize Telegram Bot
    const { initializeBot } = require('./services/telegramBot');
    initializeBot();
    // Start coin reset scheduler
    startCoinResetScheduler();
})
.catch(err => {
    console.error('❌ MongoDB Connection Error:', err.message);
    console.error('Full error:', err);
    console.log('\n💡 Tips:');
    console.log('   1. Pastikan MongoDB sudah terinstall dan berjalan');
    console.log('   2. Atau gunakan MongoDB Atlas (cloud)');
    console.log('   3. Update MONGODB_URI di file .env');
    console.log('   4. Untuk MongoDB Atlas, pastikan connection string sudah benar');
    console.log('   5. Untuk SSL, set MONGODB_SSL=true di .env jika diperlukan\n');
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/transactions', require('./routes/transactions'));
app.use('/api/announcement', require('./routes/announcement'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/secret-messages', require('./routes/secretMessages'));
app.use('/api/chat', require('./routes/chat'));

// Global error handler (must be after routes)
app.use((err, req, res, next) => {
    console.error('=== GLOBAL ERROR HANDLER ===');
    console.error('Error:', err);
    console.error('Error message:', err.message);
    console.error('Error stack:', err.stack);
    console.error('Request method:', req.method);
    console.error('Request path:', req.path);
    console.error('Request URL:', req.url);
    res.status(500).json({ 
        success: false, 
        message: 'Server error', 
        error: err.message 
    });
});

// Handle favicon request
app.get('/favicon.ico', (req, res) => {
    res.status(204).end();
});

// Serve static files and SPA routing (must be last)
app.get('*', (req, res) => {
    // Don't serve HTML for API routes
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ 
            success: false, 
            message: 'API endpoint not found' 
        });
    }
    
    // Try to serve the requested file first
    const filePath = req.path === '/' ? 'index.html' : req.path;
    const fullPath = path.join(__dirname, filePath);
    
    // Check if file exists and is a file (not directory)
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        res.sendFile(fullPath);
    } else {
        // Fallback to index.html for SPA routing (dashboard.html, create-post.html, etc.)
        res.sendFile(path.join(__dirname, 'index.html'));
    }
});

// Auto Reset Coins Function
async function resetCoinsForLowBalanceUsers() {
    try {
        const User = require('./models/User');
        const Transaction = require('./models/Transaction');
        
        // Find all users with coins < 150
        const usersToReset = await User.find({
            coins: { $lt: 150 },
            status: 'active' // Only reset for active users
        });
        
        if (usersToReset.length === 0) {
            console.log(`[${new Date().toLocaleString('id-ID')}] No users need coin reset (all have >= 150 coins)`);
            return;
        }
        
        let resetCount = 0;
        const resetAmount = 500;
        
        for (const user of usersToReset) {
            const oldCoins = user.coins;
            user.coins = resetAmount;
            await user.save();
            
            // Create transaction record
            await Transaction.create({
                userId: user._id,
                type: 'bonus',
                amount: resetAmount - oldCoins, // Net amount added
                description: `Auto reset koin (dari ${oldCoins} menjadi ${resetAmount})`
            });
            
            resetCount++;
            console.log(`✅ Reset coins for ${user.username}: ${oldCoins} → ${resetAmount}`);
        }
        
        console.log(`[${new Date().toLocaleString('id-ID')}] 🎉 Auto coin reset completed: ${resetCount} users reset to ${resetAmount} coins`);
    } catch (error) {
        console.error(`[${new Date().toLocaleString('id-ID')}] ❌ Error in auto coin reset:`, error);
    }
}

// Scheduler for auto coin reset (runs every day at 00:00)
let lastResetDate = null; // Track last reset date to prevent multiple resets

function startCoinResetScheduler() {
    console.log('🕐 Coin reset scheduler started. Will reset coins at 00:00 daily.');
    
    // Check every minute if it's 00:00
    setInterval(() => {
        const now = new Date();
        const hours = now.getHours();
        const minutes = now.getMinutes();
        const today = now.toDateString(); // Get date string (YYYY-MM-DD)
        
        // Reset at exactly 00:00 (midnight) and only once per day
        if (hours === 0 && minutes === 0 && lastResetDate !== today) {
            console.log(`[${now.toLocaleString('id-ID')}] ⏰ It's midnight! Starting auto coin reset...`);
            lastResetDate = today; // Mark that we've reset today
            resetCoinsForLowBalanceUsers();
        }
    }, 60000); // Check every minute (60000ms)
    
    // Also run immediately on server start to check if we're at 00:00
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const today = now.toDateString();
    
    if (hours === 0 && minutes === 0 && lastResetDate !== today) {
        console.log('⏰ Server started at 00:00, running initial coin reset check...');
        lastResetDate = today;
        resetCoinsForLowBalanceUsers();
    }
}

// Initialize Admin User
async function initializeAdmin() {
    const User = require('./models/User');
    
    try {
        let adminExists = await User.findOne({ username: 'admin' });
        if (!adminExists) {
            // Create new admin - password will be hashed by pre-save hook
            await User.create({
                username: 'admin',
                email: 'admin@idfess.com',
                password: 'admin123', // Will be hashed by pre-save hook
                coins: 1000,
                isAdmin: true,
                status: 'active'
            });
            console.log('✅ Admin user created');
        } else {
            // Reset admin password if it exists (in case it was double-hashed)
            // Only reset if password seems wrong (optional - comment out if not needed)
            // Uncomment below to reset admin password:
            /*
            const bcrypt = require('bcryptjs');
            const testPassword = await adminExists.comparePassword('admin123');
            if (!testPassword) {
                adminExists.password = 'admin123'; // Will be re-hashed by pre-save
                await adminExists.save();
                console.log('✅ Admin password reset');
            }
            */
        }
    } catch (error) {
        console.error('Error initializing admin:', error);
    }
}

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on port ${PORT}`);
    const publicUrl = process.env.RENDER_EXTERNAL_URL || process.env.RAILWAY_PUBLIC_DOMAIN || `http://localhost:${PORT}`;
    console.log(`🌐 Access your app at: ${publicUrl}`);
    console.log(`📁 Uploads directory: ${uploadsDir}`);
});

