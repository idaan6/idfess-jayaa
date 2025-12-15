// Script untuk mengecek status MongoDB
// Run: node check-mongodb.js

const mongoose = require('mongoose');
require('dotenv').config();

async function checkMongoDB() {
    console.log('🔍 Checking MongoDB Connection...\n');
    
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/idfess';
    
    console.log('📋 Connection Details:');
    console.log(`   URI: ${mongoUri.replace(/:[^:@]+@/, ':****@')}`); // Hide password
    console.log(`   Type: ${mongoUri.includes('mongodb+srv://') ? 'MongoDB Atlas (Cloud)' : 'Local MongoDB'}\n`);
    
    const mongoOptions = {
        ssl: process.env.MONGODB_SSL === 'true' || mongoUri.includes('mongodb+srv://'),
        tls: process.env.MONGODB_TLS === 'true' || mongoUri.includes('mongodb+srv://'),
        tlsAllowInvalidCertificates: process.env.MONGODB_TLS_ALLOW_INVALID === 'true' || false,
        tlsAllowInvalidHostnames: process.env.MONGODB_TLS_ALLOW_INVALID === 'true' || false,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        retryWrites: true,
        w: 'majority'
    };

    if (mongoUri.includes('mongodb+srv://') || mongoUri.includes('ssl=true')) {
        mongoOptions.ssl = true;
        mongoOptions.tls = true;
    }

    try {
        console.log('⏳ Attempting to connect...');
        await mongoose.connect(mongoUri, mongoOptions);
        console.log('✅ SUCCESS: MongoDB is connected!\n');
        
        // Test query
        const db = mongoose.connection.db;
        const collections = await db.listCollections().toArray();
        console.log(`📊 Database: ${db.databaseName}`);
        console.log(`📁 Collections: ${collections.length}`);
        if (collections.length > 0) {
            console.log('   Collections:', collections.map(c => c.name).join(', '));
        }
        
        await mongoose.disconnect();
        console.log('\n✅ Connection test completed successfully!');
        process.exit(0);
    } catch (error) {
        console.error('\n❌ ERROR: Failed to connect to MongoDB\n');
        console.error('Error details:', error.message);
        
        if (error.message.includes('ECONNREFUSED')) {
            console.log('\n💡 Solution:');
            if (mongoUri.includes('localhost') || mongoUri.includes('127.0.0.1')) {
                console.log('   MongoDB is not running locally.');
                console.log('   Option 1: Start MongoDB service');
                console.log('     - Open Services (Win+R → services.msc)');
                console.log('     - Find "MongoDB" service and start it');
                console.log('   Option 2: Use MongoDB Atlas (Cloud) - Recommended');
                console.log('     - See setup-mongodb.md for instructions');
                console.log('     - Free tier available at: https://www.mongodb.com/cloud/atlas');
            } else {
                console.log('   Cannot connect to MongoDB server.');
                console.log('   - Check if MongoDB Atlas cluster is running');
                console.log('   - Verify connection string is correct');
                console.log('   - Check network access settings in Atlas');
            }
        } else if (error.message.includes('authentication')) {
            console.log('\n💡 Solution:');
            console.log('   Authentication failed.');
            console.log('   - Check username and password in connection string');
            console.log('   - Verify database user exists in MongoDB Atlas');
        } else if (error.message.includes('SSL') || error.message.includes('TLS')) {
            console.log('\n💡 Solution:');
            console.log('   SSL/TLS connection issue.');
            console.log('   - For Atlas, ensure using mongodb+srv://');
            console.log('   - Check MONGODB_SSL and MONGODB_TLS in .env');
        }
        
        console.log('\n📖 For detailed setup instructions, see: setup-mongodb.md\n');
        process.exit(1);
    }
}

checkMongoDB();

