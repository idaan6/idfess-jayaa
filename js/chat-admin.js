// Chat Admin Live - New System
let chatStatus = 'none'; // none, pending, active
let chatPollingInterval = null;
let lastMessageId = null;

document.addEventListener('DOMContentLoaded', async function() {
    // Check authentication
    const currentUser = await authAPI.getCurrentUser();
    if (!currentUser || !currentUser.success) {
        window.location.href = 'index.html';
        return;
    }

    // Load user info
    loadUserInfo();

    // Check chat status (don't auto-start chat)
    await checkChatStatus();

    // Start polling for new messages if chat is active
    if (chatStatus === 'active') {
        startChatPolling();
    }
});

async function loadUserInfo() {
    try {
        const user = await authAPI.getCurrentUser();
        if (user && user.success) {
            document.getElementById('navUsername').textContent = user.user.username;
            document.getElementById('userCoins').textContent = user.user.coins || 0;
        }
    } catch (error) {
        console.error('Error loading user info:', error);
    }
}

async function checkChatStatus() {
    try {
        const response = await chatAPI.getStatus();
        const messagesContainer = document.getElementById('chatMessages');
        const queueStatus = document.getElementById('queueStatus');
        const chatInputContainer = document.getElementById('chatInputContainer');
        const emptyChat = document.getElementById('emptyChat');

        if (!response.success) {
            showStartButton();
            return;
        }

        chatStatus = response.status;

        if (chatStatus === 'none') {
            // No chat - show start button
            showStartButton();
            queueStatus.style.display = 'none';
            chatInputContainer.style.display = 'none';
        } else if (chatStatus === 'pending') {
            // Pending - show queue status
            showQueueStatus(response.queuePosition || 1);
            chatInputContainer.style.display = 'none';
            // Load previous messages if any (don't clear history)
            await loadChatMessages();
            // Start polling for queue position updates
            startQueuePolling();
        } else if (chatStatus === 'active') {
            // Active - load messages and show input
            queueStatus.style.display = 'none';
            chatInputContainer.style.display = 'flex';
            await loadChatMessages();
            startChatPolling();
        }
    } catch (error) {
        console.error('Error checking chat status:', error);
        showStartButton();
    }
}

function showStartButton() {
    const messagesContainer = document.getElementById('chatMessages');
    const queueStatus = document.getElementById('queueStatus');
    const chatInputContainer = document.getElementById('chatInputContainer');

    messagesContainer.innerHTML = `
        <div class="empty-chat" id="emptyChat">
            <i class="fas fa-comments"></i>
            <p>Mulai percakapan dengan admin!</p>
            <p style="font-size: 14px; color: var(--text-secondary); margin: 10px 0;">Klik tombol di bawah untuk membuat antrian dan mengirim notifikasi ke admin</p>
            <button class="btn-start-chat" id="btnStartChat" onclick="startChatWithAdmin()">
                <i class="fas fa-list"></i> Membuat Antrian
            </button>
        </div>
    `;
    queueStatus.style.display = 'none';
    chatInputContainer.style.display = 'none';
}

function showQueueStatus(position) {
    const queueStatus = document.getElementById('queueStatus');
    const queuePosition = document.getElementById('queuePosition');
    const messagesContainer = document.getElementById('chatMessages');

    queuePosition.textContent = `#${position}`;
    queueStatus.style.display = 'block';
    
    // Add cancel button to queue status
    let cancelBtn = queueStatus.querySelector('.btn-cancel-queue');
    if (!cancelBtn) {
        cancelBtn = document.createElement('button');
        cancelBtn.className = 'btn-cancel-queue';
        cancelBtn.innerHTML = '<i class="fas fa-times"></i> Batalkan Antrian';
        cancelBtn.onclick = cancelQueue;
        cancelBtn.style.cssText = 'margin-top: 15px; padding: 10px 20px; background: rgba(255, 255, 255, 0.2); color: white; border: 1px solid rgba(255, 255, 255, 0.3); border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 600; transition: all 0.3s;';
        cancelBtn.onmouseover = function() {
            this.style.background = 'rgba(255, 255, 255, 0.3)';
        };
        cancelBtn.onmouseout = function() {
            this.style.background = 'rgba(255, 255, 255, 0.2)';
        };
        queueStatus.appendChild(cancelBtn);
    }
    
    messagesContainer.innerHTML = '';
}

async function cancelQueue() {
    if (typeof showConfirmModal === 'function') {
        showConfirmModal(
            'Apakah Anda yakin ingin membatalkan antrian?',
            async () => {
                try {
                    const response = await chatAPI.cancel();
                    
                    if (response.success) {
                        if (typeof showNotification === 'function') {
                            showNotification('success', '✅ Antrian berhasil dibatalkan!', 'Antrian Dibatalkan');
                        }
                        
                        // Update UI to show start button
                        await checkChatStatus();
                    } else {
                        throw new Error(response.message || 'Gagal membatalkan antrian');
                    }
                } catch (error) {
                    console.error('Error canceling queue:', error);
                    if (typeof showNotification === 'function') {
                        showNotification('error', error.message || 'Gagal membatalkan antrian!');
                    }
                }
            },
            () => {
                // User cancelled
            }
        );
    } else {
        // Fallback if showConfirmModal is not available
        if (confirm('Apakah Anda yakin ingin membatalkan antrian?')) {
            chatAPI.cancel().then(response => {
                if (response.success) {
                    alert('Antrian berhasil dibatalkan!');
                    checkChatStatus();
                } else {
                    alert('Gagal membatalkan antrian: ' + (response.message || ''));
                }
            }).catch(error => {
                console.error('Error canceling queue:', error);
                alert('Gagal membatalkan antrian!');
            });
        }
    }
}

async function startChatWithAdmin() {
    const btn = document.getElementById('btnStartChat');
    if (!btn) {
        console.error('Button not found');
        return;
    }
    
    // Disable button
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Membuat antrian...';
    
    try {
        console.log('📤 Creating queue and sending notification to admin...');
        const response = await chatAPI.start();
        console.log('📤 Response:', response);
        
        if (response.success) {
            if (typeof showNotification === 'function') {
                if (response.notificationSent) {
                    showNotification('success', '✅ Antrian berhasil dibuat! Notifikasi telah dikirim ke admin. Menunggu admin konfirmasi...', 'Antrian Dibuat');
                } else {
                    showNotification('warning', '⚠️ Antrian dibuat, tapi notifikasi ke Telegram gagal. Pastikan bot sudah dikonfigurasi.', 'Antrian Dibuat');
                }
            }
            
            // Update UI to show queue status
            await checkChatStatus();
        } else {
            throw new Error(response.message || 'Gagal membuat antrian');
        }
    } catch (error) {
        console.error('Error creating queue:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal membuat antrian!');
        }
        
        // Re-enable button
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-list"></i> Membuat Antrian';
    }
}

async function loadChatMessages() {
    try {
        const response = await chatAPI.getMessages();
        const messagesContainer = document.getElementById('chatMessages');
        if (!messagesContainer) return;

        // Check if there are existing messages in the container
        const existingMessages = messagesContainer.querySelectorAll('.chat-message').length;

        if (!response.success || !response.messages || response.messages.length === 0) {
            // Only show empty state if there are no existing messages
            if (existingMessages === 0) {
                const emptyState = messagesContainer.querySelector('.empty-chat');
                if (!emptyState) {
                    messagesContainer.innerHTML = `
                        <div class="empty-chat">
                            <i class="fas fa-comments"></i>
                            <p>Belum ada pesan. Mulai percakapan!</p>
                        </div>
                    `;
                }
            }
            return;
        }

        // Only clear if we're loading fresh (not appending)
        // Check if we need to clear by comparing message IDs
        const firstNewMsgId = response.messages[0]?._id || response.messages[0]?.id;
        const firstExistingMsg = messagesContainer.querySelector('.chat-message');
        const firstExistingMsgId = firstExistingMsg?.getAttribute('data-message-id');
        
        // Only clear if the first message is different (new conversation or refresh)
        // Or if there are no existing messages
        if (!firstExistingMsg || (firstExistingMsgId && firstExistingMsgId !== firstNewMsgId?.toString())) {
            messagesContainer.innerHTML = '';
        }

        // Remove empty state if exists
        const emptyState = messagesContainer.querySelector('.empty-chat');
        if (emptyState) {
            emptyState.remove();
        }

        // Add messages (will skip duplicates via addMessageToChat)
        response.messages.forEach(message => {
            addMessageToChat(message);
        });

        scrollChatToBottom();

        // Update last message ID
        if (response.messages.length > 0) {
            const lastMsg = response.messages[response.messages.length - 1];
            lastMessageId = lastMsg._id || lastMsg.id;
        }
    } catch (error) {
        console.error('Error loading chat messages:', error);
    }
}

function addMessageToChat(message) {
    const messagesContainer = document.getElementById('chatMessages');
    if (!messagesContainer) return;

    // Remove empty state
    const emptyChat = messagesContainer.querySelector('.empty-chat');
    if (emptyChat) {
        emptyChat.remove();
    }

    const msgId = message._id || message.id;

    // Check if message already exists
    const existingMsg = document.querySelector(`[data-message-id="${msgId}"]`);
    if (existingMsg) {
        return;
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message ${message.direction === 'user_to_admin' ? 'user' : 'admin'}`;
    messageDiv.setAttribute('data-message-id', msgId);

    const date = new Date(message.createdAt);
    const timeStr = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    messageDiv.innerHTML = `
        <div class="message-bubble">${escapeHtml(message.message)}</div>
        <div class="message-time">
            ${message.direction === 'user_to_admin' ? 'Anda' : 'Admin'} • ${timeStr}
        </div>
    `;

    messagesContainer.appendChild(messageDiv);
}

function scrollChatToBottom() {
    const messagesContainer = document.getElementById('chatMessages');
    if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

async function sendMessage() {
    const input = document.getElementById('chatInput');
    const btn = document.getElementById('btnSend');
    const message = input.value.trim();

    if (!message) {
        return;
    }

    if (chatStatus !== 'active') {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Chat belum aktif. Tunggu admin menerima chat Anda.', 'Chat Belum Aktif');
        }
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    try {
        const response = await chatAPI.send(message);

        if (response.success) {
            // Add message to UI immediately
            addMessageToChat({
                _id: response.chat._id,
                message: message,
                direction: 'user_to_admin',
                createdAt: new Date()
            });

            input.value = '';
            input.style.height = 'auto';
            scrollChatToBottom();

            // Update last message ID
            lastMessageId = response.chat._id;

            if (typeof showNotification === 'function') {
                showNotification('success', 'Pesan terkirim!');
            }
        } else {
            throw new Error(response.message || 'Gagal mengirim pesan');
        }
    } catch (error) {
        console.error('Error sending message:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengirim pesan!');
        }
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-paper-plane"></i> Kirim';
    }
}

function handleChatInputKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

let queuePollingInterval = null;

function startChatPolling() {
    // Clear existing interval
    if (chatPollingInterval) {
        clearInterval(chatPollingInterval);
    }

    // Poll for new messages every 3 seconds
    chatPollingInterval = setInterval(async () => {
        if (chatStatus !== 'active') {
            clearInterval(chatPollingInterval);
            return;
        }

        try {
            // Check status first
            const statusResponse = await chatAPI.getStatus();
            if (statusResponse.success) {
                if (statusResponse.status !== 'active') {
                    // Chat ended or pending
                    chatStatus = statusResponse.status;
                    await checkChatStatus();
                    clearInterval(chatPollingInterval);
                    return;
                }
            }

            // Load new messages
            const messagesResponse = await chatAPI.getMessages();
            if (messagesResponse.success && messagesResponse.messages && messagesResponse.messages.length > 0) {
                // Check for new messages
                const newMessages = messagesResponse.messages.filter(msg => {
                    const msgId = msg._id || msg.id;
                    const existingMsg = document.querySelector(`[data-message-id="${msgId}"]`);
                    return !existingMsg && (!lastMessageId || msgId !== lastMessageId);
                });

                if (newMessages.length > 0) {
                    newMessages.forEach(msg => {
                        addMessageToChat(msg);
                    });

                    scrollChatToBottom();

                    // Update last message ID
                    const lastMsg = messagesResponse.messages[messagesResponse.messages.length - 1];
                    lastMessageId = lastMsg._id || lastMsg.id;

                    // Mark as read
                    await chatAPI.markAsRead();
                }
            }
        } catch (error) {
            console.error('Error polling messages:', error);
        }
    }, 3000);
}

function startQueuePolling() {
    // Clear existing interval
    if (queuePollingInterval) {
        clearInterval(queuePollingInterval);
    }

    // Poll for queue position update every 5 seconds when pending
    queuePollingInterval = setInterval(async () => {
        if (chatStatus !== 'pending') {
            clearInterval(queuePollingInterval);
            return;
        }

        try {
            const statusResponse = await chatAPI.getStatus();
            if (statusResponse.success) {
                if (statusResponse.status === 'pending') {
                    // Update queue position
                    const queuePosition = document.getElementById('queuePosition');
                    if (queuePosition) {
                        queuePosition.textContent = `#${statusResponse.queuePosition || 1}`;
                    }
                } else if (statusResponse.status === 'active') {
                    // Chat accepted - switch to active mode
                    chatStatus = 'active';
                    await checkChatStatus();
                    clearInterval(queuePollingInterval);
                } else if (statusResponse.status === 'none' || statusResponse.status === 'ended') {
                    // Chat ended or reset
                    chatStatus = statusResponse.status;
                    await checkChatStatus();
                    clearInterval(queuePollingInterval);
                }
            }
        } catch (error) {
            console.error('Error polling queue status:', error);
        }
    }, 5000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Auto-resize textarea
document.addEventListener('DOMContentLoaded', function() {
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
        });
    }
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (chatPollingInterval) {
        clearInterval(chatPollingInterval);
    }
    if (queuePollingInterval) {
        clearInterval(queuePollingInterval);
    }
});

