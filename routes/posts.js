const express = require('express');
const router = express.Router();
const Post = require('../models/Post');
const User = require('../models/User');
const Settings = require('../models/Settings');
const Transaction = require('../models/Transaction');
const { verifyToken } = require('./auth');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// Multer setup for file uploads
// For Render.com, use /uploads/files (persistent disk mount)
// For local development, use ./uploads/files
// Check if RENDER_EXTERNAL_URL exists (Render sets this automatically)
const filesUploadPath = process.env.RENDER_EXTERNAL_URL ? '/uploads/files' : path.join(__dirname, '..', 'uploads', 'files');
const fileStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (!fs.existsSync(filesUploadPath)) {
            fs.mkdirSync(filesUploadPath, { recursive: true });
        }
        cb(null, filesUploadPath);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const fileExtension = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + fileExtension);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedMimeTypes = [
        'image/jpeg', 'image/jpg', 'image/png',
        'video/mp4', 'video/webm',
        'application/pdf',
        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .doc, .docx
        'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xls, .xlsx
        'text/plain'
    ];
    if (allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        req.fileValidationError = 'Tipe file tidak didukung! Hanya gambar, video, PDF, dokumen, spreadsheet, atau teks.';
        cb(null, false);
    }
};

const upload = multer({
    storage: fileStorage,
    fileFilter: fileFilter,
    limits: { fileSize: 50 * 1024 * 1024 } // 50 MB limit
});

// Get all posts
router.get('/', async (req, res) => {
    try {
        const posts = await Post.find()
            .populate('userId', 'username _id badges avatar')
            .select('userId username category content media likes comments createdAt')
            .sort({ createdAt: -1 });
        
        // Ensure userId is always available (even if not populated)
        const postsWithUserId = posts.map(post => {
            const postObj = post.toObject();
            // Ensure userId is always a string or object with _id
            if (!postObj.userId) {
                postObj.userId = post.userId;
            }
            return postObj;
        });
        
        res.json({ success: true, posts: postsWithUserId });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Create post (with file upload support)
router.post('/', verifyToken, (req, res, next) => {
    upload.single('file')(req, res, (err) => {
        if (err) {
            if (err instanceof multer.MulterError) {
                if (err.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).json({
                        success: false,
                        message: 'File terlalu besar! Maksimal 50MB.'
                    });
                }
            }
            return res.status(400).json({
                success: false,
                message: err.message || 'Error uploading file!'
            });
        }
        next();
    });
}, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        // Check user status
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
            }
        }

        // Get post cost from settings
        const settings = await Settings.getSettings();
        const postCost = settings.postCost || 10;

        // Check coins
        if (user.coins < postCost) {
            return res.status(400).json({ 
                success: false, 
                message: `Koin tidak cukup! Diperlukan ${postCost} koin.` 
            });
        }

        const { content, media, category } = req.body;

        if (!content || !content.trim()) {
            return res.status(400).json({ 
                success: false, 
                message: 'Konten tidak boleh kosong!' 
            });
        }

        // Block URLs in content
        const urlPattern = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}[^\s]*)/gi;
        if (urlPattern.test(content)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Posting URL tidak diperbolehkan! Silakan hapus URL dari konten Anda.' 
            });
        }

        // Validate category
        const validCategories = ['idfess', 'menfess', 'anon', 'random'];
        const postCategory = validCategories.includes(category) ? category : 'idfess';

        // Process media - handle file upload or base64
        let processedMedia = {};
        
        // Parse media if it's a string (from FormData)
        if (media) {
            try {
                processedMedia = typeof media === 'string' ? JSON.parse(media) : media;
            } catch (e) {
                console.error('Error parsing media:', e);
                processedMedia = {};
            }
        }
        
        // Handle uploaded file (mp4, png, jpg, pdf, etc.)
        if (req.file) {
            const filePath = `/uploads/files/${req.file.filename}`;
            const fileType = req.file.mimetype.split('/')[0]; // 'image', 'video', 'application', etc.
            
            if (fileType === 'image') {
                processedMedia.photo = filePath;
            } else if (fileType === 'video') {
                processedMedia.video = filePath;
            } else {
                // For PDF and other documents, store in a new 'file' field
                processedMedia.file = filePath;
                processedMedia.fileName = req.file.originalname;
                processedMedia.fileType = req.file.mimetype;
            }
        }
        
        // If audio is base64, save it as file
        if (processedMedia.audio && processedMedia.audio.startsWith('data:audio/')) {
            try {
                const audioPath = await saveAudioFile(processedMedia.audio, user._id.toString());
                processedMedia.audio = audioPath; // Store path instead of base64
            } catch (error) {
                console.error('Error saving audio file:', error);
                return res.status(500).json({
                    success: false,
                    message: 'Gagal menyimpan file audio!'
                });
            }
        }
        
        // Handle base64 photo/video (backward compatibility)
        if (processedMedia.photo && processedMedia.photo.startsWith('data:image/')) {
            // Keep base64 for now (can be converted to file if needed)
        }
        if (processedMedia.video && processedMedia.video.startsWith('data:video/')) {
            // Keep base64 for now (can be converted to file if needed)
        }

        // Create post
        const post = await Post.create({
            userId: user._id,
            username: user.username,
            category: postCategory,
            content: content.trim(),
            media: processedMedia
        });

        // Deduct coins
        user.coins -= postCost;
        await user.save();

        // Create transaction
        await Transaction.create({
            userId: user._id,
            type: 'post',
            amount: -postCost,
            description: 'Post idFess'
        });

        // Get updated user
        const updatedUser = await User.findById(user._id).select('_id username email coins isAdmin status');
        
        res.json({
            success: true,
            message: 'idFess berhasil diposting!',
            post: {
                _id: post._id,
                userId: post.userId,
                username: post.username,
                category: post.category,
                content: post.content,
                media: post.media,
                createdAt: post.createdAt
            },
            user: {
                id: updatedUser._id,
                _id: updatedUser._id,
                username: updatedUser.username,
                email: updatedUser.email,
                coins: updatedUser.coins,
                isAdmin: updatedUser.isAdmin,
                status: updatedUser.status
            }
        });
    } catch (error) {
        console.error('Error creating post:', error);
        console.error('Error stack:', error.stack);
        console.error('Request body:', req.body);
        console.error('Request file:', req.file);
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Delete post (User can delete own post with 500 coins cost, Admin can delete for free)
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const post = await Post.findById(req.params.id);
        if (!post) {
            return res.status(404).json({ 
                success: false, 
                message: 'Post tidak ditemukan!' 
            });
        }

        // Check if user is admin or post owner
        const isAdmin = user.isAdmin;
        const isPostOwner = post.userId.toString() === user._id.toString();

        if (!isAdmin && !isPostOwner) {
            return res.status(403).json({ 
                success: false, 
                message: 'Anda tidak memiliki akses untuk menghapus post ini!' 
            });
        }

        // If user is not admin, charge 500 coins
        if (!isAdmin) {
            const deleteCost = 500;
            
            // Check if user has enough coins
            if (user.coins < deleteCost) {
                return res.status(400).json({ 
                    success: false, 
                    message: `Koin tidak cukup! Diperlukan ${deleteCost} koin untuk menghapus post.` 
                });
            }

            // Deduct coins
            user.coins -= deleteCost;
            await user.save();

            // Create transaction record
            await Transaction.create({
                userId: user._id,
                type: 'post',
                amount: -deleteCost,
                description: 'Hapus idFess'
            });
        }

        // Delete post
        await Post.findByIdAndDelete(req.params.id);

        // Get updated user
        const updatedUser = await User.findById(user._id).select('_id username email coins isAdmin status');

        const deleteCost = isAdmin ? 0 : 500;
        
        res.json({ 
            success: true, 
            message: isAdmin ? 'Post berhasil dihapus!' : `Post berhasil dihapus! ${isAdmin ? '' : '500 koin telah dikurangi.'}`,
            coinsDeducted: deleteCost,
            user: {
                id: updatedUser._id,
                _id: updatedUser._id,
                username: updatedUser.username,
                email: updatedUser.email,
                coins: updatedUser.coins,
                isAdmin: updatedUser.isAdmin,
                status: updatedUser.status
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

// Like/Unlike post
router.post('/:id/like', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const post = await Post.findById(req.params.id);
        if (!post) {
            return res.status(404).json({ 
                success: false, 
                message: 'Post tidak ditemukan!' 
            });
        }

        const likeIndex = post.likes.indexOf(user._id);
        if (likeIndex > -1) {
            // Unlike
            post.likes.splice(likeIndex, 1);
        } else {
            // Like
            post.likes.push(user._id);
        }

        await post.save();

        res.json({
            success: true,
            message: likeIndex > -1 ? 'Post di-unlike' : 'Post di-like',
            likesCount: post.likes.length,
            isLiked: likeIndex === -1
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Add comment
router.post('/:id/comment', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        if (!user) {
            return res.status(404).json({ 
                success: false, 
                message: 'User tidak ditemukan!' 
            });
        }

        const post = await Post.findById(req.params.id);
        if (!post) {
            return res.status(404).json({ 
                success: false, 
                message: 'Post tidak ditemukan!' 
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
        post.comments.push({
            userId: user._id,
            username: isAnonymous ? 'Anonymous' : user.username,
            content: content.trim(),
            isAnonymous: isAnonymous || false
        });

        await post.save();

        const newComment = post.comments[post.comments.length - 1];

        res.json({
            success: true,
            message: 'Komentar berhasil ditambahkan!',
            comment: newComment
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Delete comment
router.delete('/:postId/comment/:commentId', verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId);
        const post = await Post.findById(req.params.postId);

        if (!post) {
            return res.status(404).json({ 
                success: false, 
                message: 'Post tidak ditemukan!' 
            });
        }

        const comment = post.comments.id(req.params.commentId);
        if (!comment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Komentar tidak ditemukan!' 
            });
        }

        // Check if user is comment owner or admin
        if (comment.userId.toString() !== user._id.toString() && !user.isAdmin) {
            return res.status(403).json({ 
                success: false, 
                message: 'Akses ditolak!' 
            });
        }

        post.comments.pull(req.params.commentId);
        await post.save();

        res.json({
            success: true,
            message: 'Komentar berhasil dihapus!'
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            message: 'Server error', 
            error: error.message 
        });
    }
});

// Helper function to save audio file
async function saveAudioFile(base64Audio, userId) {
    try {
        // Extract base64 data
        const matches = base64Audio.match(/^data:audio\/([^;]+);base64,(.+)$/);
        if (!matches) {
            throw new Error('Invalid audio format');
        }
        
        const audioType = matches[1] || 'webm';
        const base64Data = matches[2];
        
        // Convert base64 to buffer
        const audioBuffer = Buffer.from(base64Data, 'base64');
        
        // Create unique filename
        const timestamp = Date.now();
        const randomStr = Math.random().toString(36).substring(2, 9);
        const filename = `audio_${userId}_${timestamp}_${randomStr}.${audioType}`;
        
        // Ensure uploads/audio directory exists
        // For Render.com, use /uploads/audio (persistent disk mount)
        // For local development, use ./uploads/audio
        // Check if RENDER_EXTERNAL_URL exists (Render sets this automatically)
        const audioDir = process.env.RENDER_EXTERNAL_URL ? '/uploads/audio' : path.join(__dirname, '..', 'uploads', 'audio');
        if (!fs.existsSync(audioDir)) {
            fs.mkdirSync(audioDir, { recursive: true });
        }
        
        // Save file
        const filePath = path.join(audioDir, filename);
        fs.writeFileSync(filePath, audioBuffer);
        
        // Return relative path for database storage
        return `/uploads/audio/${filename}`;
    } catch (error) {
        console.error('Error in saveAudioFile:', error);
        throw error;
    }
}

module.exports = router;

