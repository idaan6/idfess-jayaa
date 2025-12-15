const TelegramBot = require('node-telegram-bot-api');
const Chat = require('../models/Chat');
const User = require('../models/User');

let bot = null;
let adminChatId = null;
let isPolling = false;

// Stop bot polling
function stopBot() {
    if (bot && isPolling) {
        try {
            bot.stopPolling();
            isPolling = false;
            console.log('🛑 Telegram Bot polling stopped');
        } catch (error) {
            console.error('Error stopping bot:', error.message);
        }
    }
}

// Initialize Telegram Bot
function initializeBot() {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const adminChatIdEnv = process.env.TELEGRAM_ADMIN_CHAT_ID;
    
    if (!token) {
        console.log('⚠️  TELEGRAM_BOT_TOKEN tidak ditemukan di .env');
        console.log('   Chat admin live tidak akan berfungsi tanpa token Telegram bot.');
        return null;
    }
    
    // Stop existing bot if any
    if (bot) {
        stopBot();
        bot = null;
    }
    
    try {
        // Create bot instance with polling options
        bot = new TelegramBot(token, { 
            polling: {
                interval: 1000,
                autoStart: false,
                params: {
                    timeout: 10
                }
            }
        });
        
        adminChatId = adminChatIdEnv ? parseInt(adminChatIdEnv) : null;
        
        // Setup message handlers BEFORE starting polling
        setupBotHandlers();
        
        // Setup callback query handlers (for inline buttons)
        setupCallbackHandlers();
        
        // Setup error handlers
        setupErrorHandlers();
        
        // Start polling manually
        bot.startPolling().then(() => {
            isPolling = true;
            console.log('✅ Telegram Bot Connected and Polling Started');
        }).catch((error) => {
            console.error('❌ Error starting bot polling:', error.message);
            if (error.message.includes('409') || error.message.includes('Conflict')) {
                console.log('⚠️  Bot sudah berjalan di instance lain. Menghentikan polling...');
                // Try to stop and restart after a delay
                setTimeout(() => {
                    stopBot();
                    setTimeout(() => {
                        bot.startPolling().then(() => {
                            isPolling = true;
                            console.log('✅ Telegram Bot Reconnected');
                        }).catch((err) => {
                            console.error('❌ Failed to reconnect bot:', err.message);
                        });
                    }, 2000);
                }, 1000);
            }
        });
        
        return bot;
    } catch (error) {
        console.error('❌ Telegram Bot Error:', error.message);
        if (error.message.includes('409') || error.message.includes('Conflict')) {
            console.log('💡 Tips: Pastikan hanya satu instance server yang berjalan.');
            console.log('   Jika error tetap muncul, tunggu beberapa detik dan restart server.');
        }
        return null;
    }
}

// Setup error handlers
function setupErrorHandlers() {
    if (!bot) return;
    
    bot.on('polling_error', (error) => {
        console.error('❌ Telegram Bot Polling Error:', error.message);
        
        if (error.code === 'ETELEGRAM' && error.message.includes('409')) {
            console.log('⚠️  Conflict: Bot sudah berjalan di instance lain');
            console.log('💡 Solusi:');
            console.log('   1. Pastikan hanya satu instance server yang berjalan');
            console.log('   2. Jika menggunakan PM2/similar, pastikan hanya satu process');
            console.log('   3. Tunggu beberapa detik dan restart server');
            
            // Try to recover after delay
            setTimeout(() => {
                if (bot && !isPolling) {
                    console.log('🔄 Mencoba reconnect bot...');
                    bot.startPolling().then(() => {
                        isPolling = true;
                        console.log('✅ Bot reconnected successfully');
                    }).catch((err) => {
                        console.error('❌ Failed to reconnect:', err.message);
                    });
                }
            }, 5000);
        } else {
            console.error('Error details:', error);
        }
    });
    
    bot.on('error', (error) => {
        console.error('❌ Telegram Bot Error:', error.message);
    });
}

// Setup bot message handlers
function setupBotHandlers() {
    if (!bot) return;
    
    // Handle incoming messages from admin
    bot.on('message', async (msg) => {
        try {
            const chatId = msg.chat.id;
            const text = msg.text;
            
            // Only process messages from admin chat
            if (adminChatId && chatId !== adminChatId) {
                // If adminChatId is not set, set it to the first person who sends a message
                if (!adminChatId) {
                    adminChatId = chatId;
                    console.log(`📱 Admin Chat ID set to: ${chatId}`);
                } else {
                    return; // Ignore messages from non-admin
                }
            }
            
            // If this is a reply to a user message
            if (msg.reply_to_message) {
                const replyToMessageId = msg.reply_to_message.message_id;
                
                // Find the original chat message
                const originalChat = await Chat.findOne({ 
                    telegramMessageId: replyToMessageId 
                });
                
                if (originalChat && originalChat.direction === 'user_to_admin') {
                    // This is admin replying to user
                    const userId = originalChat.userId;
                    const user = await User.findById(userId);
                    
                    if (user) {
                        // Check if chat is active (not pending or ended)
                        const activeChat = await Chat.findOne({
                            userId: userId,
                            status: 'active'
                        });
                        
                        if (!activeChat) {
                            bot.sendMessage(chatId, `⚠️ Chat dengan ${user.username} tidak aktif. Terima chat dari antrian terlebih dahulu.`);
                            return;
                        }
                        
                        // Save admin reply to database
                        const adminReply = await Chat.create({
                            userId: userId,
                            username: 'Admin',
                            message: text,
                            direction: 'admin_to_user',
                            telegramMessageId: msg.message_id,
                            telegramChatId: chatId,
                            isRead: false,
                            status: 'active'
                        });
                        
                        // Send confirmation to admin
                        bot.sendMessage(chatId, `✅ Balasan terkirim ke ${user.username}`);
                        
                        console.log(`📤 Admin reply sent to user: ${user.username}`);
                    }
                }
            } else if (text && text.startsWith('/accept')) {
                // Accept chat from queue
                const chatIdParam = text.split(' ')[1];
                if (chatIdParam) {
                    await acceptChatFromTelegram(chatIdParam, chatId);
                } else {
                    bot.sendMessage(chatId, '❌ Format: /accept <chatId>\n\nGunakan tombol "Terima" pada notifikasi chat baru.');
                }
            } else if (text && text.startsWith('/end')) {
                // End chat from queue
                const chatIdParam = text.split(' ')[1];
                if (chatIdParam) {
                    await endChatFromTelegram(chatIdParam, chatId);
                } else {
                    bot.sendMessage(chatId, '❌ Format: /end <userId>\n\nGunakan tombol inline pada pesan untuk aksi cepat.');
                }
            } else if (text && text.startsWith('/start')) {
                // Welcome message
                bot.sendMessage(chatId, 
                    '👋 Selamat datang di Chat Admin Bot!\n\n' +
                    '📋 Perintah yang tersedia:\n' +
                    '• Balas (reply) pesan user untuk membalas chat\n' +
                    '• /accept <chatId> - Terima chat dari antrian\n' +
                    '• /end <chatId> - Akhiri chat\n\n' +
                    '💡 Gunakan tombol inline pada notifikasi untuk aksi cepat.'
                );
            }
        } catch (error) {
            console.error('Error handling Telegram message:', error);
        }
    });
}

// Send user message to Telegram admin
async function sendMessageToAdmin(userId, username, message) {
    if (!bot || !adminChatId) {
        console.log('⚠️  Telegram bot tidak tersedia atau admin chat ID belum di-set');
        return null;
    }
    
    try {
        // Check if user has active chat
        const activeChat = await Chat.findOne({
            userId: userId,
            status: 'active'
        });
        
        if (!activeChat) {
            // Don't send to Telegram if chat is pending
            console.log(`ℹ️  Chat dari ${username} masih dalam antrian, tidak dikirim ke Telegram`);
            return null;
        }
        
        const formattedMessage = `👤 <b>${username}</b>\n\n${message}`;
        
        const options = {
            parse_mode: 'HTML',
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '❌ Akhiri Chat', callback_data: `end_${userId}` }
                    ]
                ]
            }
        };
        
        const sentMessage = await bot.sendMessage(adminChatId, formattedMessage, options);
        return sentMessage.message_id;
    } catch (error) {
        console.error('Error sending message to Telegram:', error);
        return null;
    }
}

// Notify admin about new chat request
async function notifyAdminNewChatRequest(userId, username, chatId) {
    console.log('📤 notifyAdminNewChatRequest called:', { userId, username, chatId });
    console.log('📤 Bot status:', { bot: !!bot, adminChatId });
    
    if (!bot) {
        console.log('⚠️  Telegram bot tidak tersedia');
        return false;
    }
    
    if (!adminChatId) {
        console.log('⚠️  Admin Chat ID belum di-set. Bot akan menunggu admin mengirim pesan pertama.');
        console.log('💡 Tips: Kirim pesan /start ke bot Telegram untuk set admin chat ID.');
        return false;
    }
    
    try {
        const user = await User.findById(userId);
        if (!user) {
            console.error('❌ User tidak ditemukan:', userId);
            return false;
        }
        
        const message = `🔔 <b>Chat Baru dari User</b>\n\n` +
            `👤 <b>Username:</b> ${username}\n` +
            `🆔 <b>User ID:</b> <code>${userId}</code>\n` +
            `📅 <b>Waktu:</b> ${new Date().toLocaleString('id-ID')}\n\n` +
            `Klik tombol di bawah untuk menerima chat:`;
        
        const options = {
            parse_mode: 'HTML',
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '✅ Terima Chat', callback_data: `accept_${chatId}` },
                        { text: '❌ Tolak', callback_data: `reject_${chatId}` }
                    ]
                ]
            }
        };
        
        console.log('📤 Sending message to Telegram admin:', adminChatId);
        const sentMessage = await bot.sendMessage(adminChatId, message, options);
        console.log('✅ Notification sent successfully, message ID:', sentMessage.message_id);
        return sentMessage.message_id;
    } catch (error) {
        console.error('❌ Error sending new chat notification to Telegram:', error);
        console.error('Error details:', error.message, error.stack);
        return false;
    }
}

// Handle callback queries (inline button clicks)
function setupCallbackHandlers() {
    if (!bot) return;
    
    bot.on('callback_query', async (query) => {
        try {
            const chatId = query.message.chat.id;
            const data = query.data;
            const messageId = query.message.message_id;
            
            // Only process from admin chat
            if (adminChatId && chatId !== adminChatId) {
                return;
            }
            
            if (data.startsWith('accept_')) {
                const chatIdToAccept = data.replace('accept_', '');
                await acceptChatFromTelegram(chatIdToAccept, chatId, messageId);
                bot.answerCallbackQuery(query.id, { text: 'Chat diterima!' });
            } else if (data.startsWith('reject_')) {
                const chatIdToReject = data.replace('reject_', '');
                await rejectChatFromTelegram(chatIdToReject, chatId, messageId);
                bot.answerCallbackQuery(query.id, { text: 'Chat ditolak' });
            } else if (data.startsWith('end_')) {
                const userIdToEnd = data.replace('end_', '');
                await endChatFromTelegram(userIdToEnd, chatId);
                bot.answerCallbackQuery(query.id, { text: 'Chat diakhiri' });
            }
        } catch (error) {
            console.error('Error handling callback query:', error);
            if (query) {
                bot.answerCallbackQuery(query.id, { text: 'Terjadi kesalahan' });
            }
        }
    });
}

// Accept chat from Telegram
async function acceptChatFromTelegram(chatIdToAccept, adminChatId, notificationMessageId) {
    try {
        const chat = await Chat.findById(chatIdToAccept);
        if (!chat) {
            bot.sendMessage(adminChatId, '❌ Chat tidak ditemukan!');
            return;
        }
        
        if (chat.status !== 'pending') {
            bot.sendMessage(adminChatId, `⚠️ Chat sudah tidak dalam antrian (status: ${chat.status})`);
            return;
        }
        
        // Update all pending messages from this user to active
        await Chat.updateMany(
            { 
                userId: chat.userId, 
                status: 'pending' 
            },
            { 
                status: 'active',
                acceptedAt: new Date()
            }
        );
        
        // Edit notification message
        if (notificationMessageId) {
            const user = await User.findById(chat.userId);
            bot.editMessageText(
                `✅ <b>Chat Diterima</b>\n\n` +
                `👤 User: ${user.username}\n` +
                `📅 Diterima: ${new Date().toLocaleString('id-ID')}\n\n` +
                `Balas pesan user untuk mulai chat.`,
                {
                    chat_id: adminChatId,
                    message_id: notificationMessageId,
                    parse_mode: 'HTML'
                }
            );
        }
        
        bot.sendMessage(adminChatId, `✅ Chat dengan ${chat.username} telah diterima! Balas pesan mereka untuk mulai chat.\n\nGunakan /end ${chat.userId} atau tombol inline untuk mengakhiri chat.`);
        console.log(`✅ Chat accepted from Telegram: ${chat.username}`);
    } catch (error) {
        console.error('Error accepting chat from Telegram:', error);
        bot.sendMessage(adminChatId, '❌ Gagal menerima chat. Silakan coba lagi.');
    }
}

// Reject chat from Telegram
async function rejectChatFromTelegram(chatIdToReject, adminChatId, notificationMessageId) {
    try {
        const chat = await Chat.findById(chatIdToReject);
        if (!chat) {
            bot.sendMessage(adminChatId, '❌ Chat tidak ditemukan!');
            return;
        }
        
        // Update chat status to ended
        await Chat.updateMany(
            { 
                userId: chat.userId, 
                status: 'pending' 
            },
            { 
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        // Edit notification message
        if (notificationMessageId) {
            bot.editMessageText(
                `❌ <b>Chat Ditolak</b>\n\n` +
                `👤 User: ${chat.username}\n` +
                `📅 Ditolak: ${new Date().toLocaleString('id-ID')}`,
                {
                    chat_id: adminChatId,
                    message_id: notificationMessageId,
                    parse_mode: 'HTML'
                }
            );
        }
        
        bot.sendMessage(adminChatId, `❌ Chat dengan ${chat.username} telah ditolak.`);
        console.log(`❌ Chat rejected from Telegram: ${chat.username}`);
    } catch (error) {
        console.error('Error rejecting chat from Telegram:', error);
        bot.sendMessage(adminChatId, '❌ Gagal menolak chat. Silakan coba lagi.');
    }
}

// End chat from Telegram (for active chats)
async function endChatFromTelegram(userIdToEnd, adminChatId) {
    try {
        // Find active chat for this user
        const activeChat = await Chat.findOne({
            userId: userIdToEnd,
            status: 'active'
        });
        
        if (!activeChat) {
            bot.sendMessage(adminChatId, '❌ Chat aktif tidak ditemukan untuk user ini!');
            return;
        }
        
        // Update all active messages from this user to ended
        await Chat.updateMany(
            { 
                userId: userIdToEnd, 
                status: 'active' 
            },
            { 
                status: 'ended',
                endedAt: new Date()
            }
        );
        
        bot.sendMessage(adminChatId, `✅ Chat dengan ${activeChat.username} telah diakhiri.`);
        console.log(`✅ Chat ended from Telegram: ${activeChat.username}`);
    } catch (error) {
        console.error('Error ending chat from Telegram:', error);
        bot.sendMessage(adminChatId, '❌ Gagal mengakhiri chat. Silakan coba lagi.');
    }
}

// Get bot instance
function getBot() {
    return bot;
}

// Get admin chat ID
function getAdminChatId() {
    return adminChatId;
}

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down gracefully...');
    stopBot();
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n🛑 Shutting down gracefully...');
    stopBot();
    process.exit(0);
});

module.exports = {
    initializeBot,
    stopBot,
    sendMessageToAdmin,
    notifyAdminNewChatRequest,
    getBot,
    getAdminChatId
};

