const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    username: {
        type: String,
        required: true
    },
    content: {
        type: String,
        required: true,
        trim: true
    },
    isAnonymous: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

const postSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    username: {
        type: String,
        required: true
    },
    category: {
        type: String,
        enum: ['idfess', 'menfess', 'anon', 'random'],
        default: 'idfess'
    },
    content: {
        type: String,
        required: true,
        trim: true
    },
    media: {
        photo: {
            type: String,
            default: null
        },
        video: {
            type: String,
            default: null
        },
        audio: {
            type: String,
            default: null
        },
        file: {
            type: String,
            default: null
        },
        fileName: {
            type: String,
            default: null
        },
        fileType: {
            type: String,
            default: null
        }
    },
    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    comments: [commentSchema]
}, {
    timestamps: true
});

module.exports = mongoose.model('Post', postSchema);

