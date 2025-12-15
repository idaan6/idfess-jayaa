const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        required: true
    },
    coins: {
        type: Number,
        default: 0
    },
    isAdmin: {
        type: Boolean,
        default: false
    },
    status: {
        type: String,
        enum: ['active', 'banned', 'timeout'],
        default: 'active'
    },
    timeoutUntil: {
        type: Date,
        default: null
    },
    badges: {
        type: [String],
        default: [],
        enum: ['verified', 'check', 'cool', 'vip', 'premium']
    },
    avatar: {
        type: String,
        default: null
        // Removed maxlength to allow larger base64 strings
        // MongoDB can handle strings up to 16MB by default
    }
}, {
    timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function(next) {
    // Only hash password if it's been modified (and is not already hashed)
    if (!this.isModified('password')) return next();
    
    // Skip if password is already hashed (starts with $2a$ or $2b$)
    if (this.password && (this.password.startsWith('$2a$') || this.password.startsWith('$2b$'))) {
        return next();
    }
    
    try {
        this.password = await bcrypt.hash(this.password, 10);
        next();
    } catch (error) {
        next(error);
    }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);

