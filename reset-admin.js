// Script to reset admin password
// Run: node reset-admin.js

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

async function resetAdminPassword() {
    try {
        // MongoDB Connection Configuration
        const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/idfess';
        const mongoOptions = {
            // SSL/TLS Configuration
            ssl: process.env.MONGODB_SSL === 'true' || mongoUri.includes('mongodb+srv://'),
            tls: process.env.MONGODB_TLS === 'true' || mongoUri.includes('mongodb+srv://'),
            tlsAllowInvalidCertificates: process.env.MONGODB_TLS_ALLOW_INVALID === 'true' || false,
            tlsAllowInvalidHostnames: process.env.MONGODB_TLS_ALLOW_INVALID === 'true' || false,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
            retryWrites: true,
            w: 'majority'
        };

        // Jika menggunakan MongoDB Atlas atau connection string dengan SSL
        if (mongoUri.includes('mongodb+srv://') || mongoUri.includes('ssl=true')) {
            mongoOptions.ssl = true;
            mongoOptions.tls = true;
        }

        console.log('🔌 Connecting to MongoDB...');
        // Connect to MongoDB
        await mongoose.connect(mongoUri, mongoOptions);
        console.log('✅ Connected to MongoDB');

        // Get User model
        const User = require('./models/User');

        // Find admin user
        let admin = await User.findOne({ username: 'admin' });
        
        if (!admin) {
            console.log('❌ Admin user not found. Creating new admin...');
            // Hash password manually
            const hashedPassword = await bcrypt.hash('admin123', 10);
            // Create directly in database to bypass pre-save hook
            await User.collection.insertOne({
                username: 'admin',
                email: 'admin@idfess.com',
                password: hashedPassword,
                coins: 1000,
                isAdmin: true,
                status: 'active',
                createdAt: new Date(),
                updatedAt: new Date()
            });
            console.log('✅ Admin user created with password: admin123');
        } else {
            // Reset password - hash manually and update directly
            const hashedPassword = await bcrypt.hash('admin123', 10);
            // Update directly in database to bypass pre-save hook
            await User.collection.updateOne(
                { username: 'admin' },
                { 
                    $set: { 
                        password: hashedPassword,
                        updatedAt: new Date()
                    } 
                }
            );
            console.log('✅ Admin password reset to: admin123');
        }

        // Verify password
        admin = await User.findOne({ username: 'admin' });
        const testPassword = await admin.comparePassword('admin123');
        if (testPassword) {
            console.log('✅ Password verified successfully!');
        } else {
            console.log('⚠️  Warning: Password verification failed');
        }

        console.log('\n📝 Login credentials:');
        console.log('   Username: admin');
        console.log('   Password: admin123\n');

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
}

resetAdminPassword();

