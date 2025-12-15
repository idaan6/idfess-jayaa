// Chat Functions
let chatInterval = null;
let statusPollingInterval = null;
let lastMessageId = null;
let currentChatStatus = null; // Track current status

document.addEventListener('DOMContentLoaded', async function() {
    // Check authentication
    const currentUser = await authAPI.getCurrentUser();
    if (!currentUser || !currentUser.success) {
        window.location.href = 'index.html';
        return;
    }
    
    // Check chat status first
    await checkChatStatus();
    
    // Load messages
    await loadMessages();
    
    // Mark messages as read
    await chatAPI.markAsRead();
    
    // Start polling for new messages
    startPolling();
    
    // Start polling for status changes
    startStatusPolling();
    
    // Auto-resize textarea
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 100) + 'px';
        });
    }
});

// Check chat status and update banner
async function checkChatStatus() {
    try {
        const statusResponse = await chatAPI.getStatus();
        if (statusResponse.success) {
            const newStatus = statusResponse.status;
            
            // Check if status changed from active/pending to ended
            if ((currentChatStatus === 'active' || currentChatStatus === 'pending') && newStatus === 'ended') {
                // Clear chat messages when chat ends
                clearChatMessages();
                
                // Show notification
                if (typeof showNotification === 'function') {
                    showNotification('info', 'Percakapan telah berakhir. Riwayat chat telah dihapus.', 'Chat Berakhir');
                }
            }
            
            // Check if status changed from pending to active
            if (currentChatStatus === 'pending' && newStatus === 'active') {
                // Show notification that admin accepted the chat
                if (typeof showNotification === 'function') {
                    showNotification('success', 'Admin menerima chat kamu!', 'Chat Diterima');
                }
            }
            
            // Update status banner
            updateStatusBanner(newStatus);
            
            currentChatStatus = newStatus;
        }
    } catch (error) {
        console.error('Error checking chat status:', error);
    }
}

// Clear chat messages from UI
function clearChatMessages() {
    const messagesContainer = document.getElementById('chatMessages');
    if (messagesContainer) {
        messagesContainer.innerHTML = `
            <div class="empty-chat">
                <i class="fas fa-comments"></i>
                <p>Percakapan telah berakhir. Mulai percakapan baru dengan admin!</p>
            </div>
        `;
    }
    
    // Reset last message ID
    lastMessageId = null;
}

// Update status banner UI
function updateStatusBanner(status) {
    const statusBanner = document.getElementById('statusBanner');
    const statusBannerIcon = statusBanner.querySelector('.status-banner-icon');
    const statusBannerText = statusBanner.querySelector('.status-banner-text');
    
    if (!statusBanner) return;
    
    // Remove all status classes
    statusBanner.classList.remove('pending', 'active');
    
    if (status === 'pending') {
        statusBanner.style.display = 'block';
        statusBanner.classList.add('pending');
        statusBannerIcon.className = 'status-banner-icon fas fa-clock';
        statusBannerText.textContent = 'Menunggu admin menerima percakapan kamu';
    } else if (status === 'active') {
        statusBanner.style.display = 'block';
        statusBanner.classList.add('active');
        statusBannerIcon.className = 'status-banner-icon fas fa-check-circle';
        statusBannerText.textContent = 'Admin menerima chat kamu';
        
        // Hide banner after 5 seconds when active
        setTimeout(() => {
            if (statusBanner.classList.contains('active')) {
                statusBanner.style.display = 'none';
            }
        }, 5000);
    } else {
        // Hide banner for 'none' or 'ended' status
        statusBanner.style.display = 'none';
    }
}

// Start polling for status changes
function startStatusPolling() {
    // Poll for status changes every 3 seconds
    statusPollingInterval = setInterval(async () => {
        await checkChatStatus();
    }, 3000);
}

async function loadMessages() {
    try {
        const response = await chatAPI.getMessages();
        if (response.success) {
            const messagesContainer = document.getElementById('chatMessages');
            messagesContainer.innerHTML = '';
            
            // Update status from response if available
            if (response.status) {
                updateStatusBanner(response.status);
                currentChatStatus = response.status;
                
                // If status is 'ended' or 'none', don't show messages
                if (response.status === 'ended' || response.status === 'none') {
                    messagesContainer.innerHTML = `
                        <div class="empty-chat">
                            <i class="fas fa-comments"></i>
                            <p>Percakapan telah berakhir. Mulai percakapan baru dengan admin!</p>
                        </div>
                    `;
                    lastMessageId = null;
                    return;
                }
            }
            
            // Filter out messages with status 'ended'
            const activeMessages = response.messages ? response.messages.filter(msg => {
                return msg.status !== 'ended';
            }) : [];
            
            if (activeMessages.length === 0) {
                messagesContainer.innerHTML = `
                    <div class="empty-chat">
                        <i class="fas fa-comments"></i>
                        <p>Belum ada pesan. Mulai percakapan dengan admin!</p>
                    </div>
                `;
                lastMessageId = null;
                return;
            }
            
            activeMessages.forEach(message => {
                addMessageToUI(message, false);
            });
            
            // Scroll to bottom
            scrollToBottom();
            
            // Update last message ID
            if (activeMessages.length > 0) {
                const lastMsg = activeMessages[activeMessages.length - 1];
                lastMessageId = lastMsg._id || lastMsg.id;
            }
        }
    } catch (error) {
        console.error('Error loading messages:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', 'Gagal memuat pesan!');
        }
    }
}

function addMessageToUI(message, animate = true) {
    const messagesContainer = document.getElementById('chatMessages');
    
    // Remove empty state if exists
    const emptyState = messagesContainer.querySelector('.empty-chat');
    if (emptyState) {
        emptyState.remove();
    }
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.direction === 'user_to_admin' ? 'user' : 'admin'}`;
    messageDiv.setAttribute('data-message-id', message._id || message.id || '');
    if (animate) {
        messageDiv.style.animation = 'fadeIn 0.3s';
    }
    
    const date = new Date(message.createdAt);
    const timeStr = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    
    messageDiv.innerHTML = `
        <div class="message-bubble">${escapeHtml(message.message)}</div>
        <div class="message-info">
            ${message.direction === 'user_to_admin' ? 'Anda' : 'Admin'} • ${timeStr}
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
}

function scrollToBottom() {
    const messagesContainer = document.getElementById('chatMessages');
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

async function sendMessage(event) {
    event.preventDefault();
    
    const chatInput = document.getElementById('chatInput');
    const sendBtn = document.getElementById('sendBtn');
    const message = chatInput.value.trim();
    
    if (!message) {
        return;
    }
    
    // Disable button
    sendBtn.disabled = true;
    sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mengirim...';
    
    try {
        const response = await chatAPI.send(message);
        
        if (response.success) {
            // Add message to UI immediately
            addMessageToUI({
                _id: response.chat._id,
                message: message,
                direction: 'user_to_admin',
                createdAt: new Date()
            }, true);
            
            // Clear input
            chatInput.value = '';
            chatInput.style.height = 'auto';
            
            // Scroll to bottom
            scrollToBottom();
            
            // Update last message ID
            lastMessageId = response.chat._id;
            
            // Update status if changed
            if (response.status) {
                const oldStatus = currentChatStatus;
                currentChatStatus = response.status;
                updateStatusBanner(response.status);
                
                // If status changed from 'ended' or 'none' to 'pending' or 'active', reload messages
                if ((oldStatus === 'ended' || oldStatus === 'none') && (response.status === 'pending' || response.status === 'active')) {
                    // Reload messages to show new chat
                    await loadMessages();
                }
                
                // Show notification based on status
                if (response.status === 'pending') {
                    if (typeof showNotification === 'function') {
                        showNotification('info', 'Pesan terkirim! Menunggu admin menerima percakapan kamu.');
                    }
                } else if (response.status === 'active') {
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Pesan terkirim! Admin akan membalas melalui Telegram.');
                    }
                }
            } else {
                if (typeof showNotification === 'function') {
                    showNotification('success', 'Pesan terkirim! Admin akan membalas melalui Telegram.');
                }
            }
        } else {
            throw new Error(response.message || 'Gagal mengirim pesan');
        }
    } catch (error) {
        console.error('Error sending message:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengirim pesan!');
        } else {
            alert(error.message || 'Gagal mengirim pesan!');
        }
    } finally {
        // Re-enable button
        sendBtn.disabled = false;
        sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Kirim';
    }
}

function startPolling() {
    // Poll for new messages every 3 seconds
    chatInterval = setInterval(async () => {
        try {
            const response = await chatAPI.getMessages();
            if (response.success) {
                // Update status if changed
                if (response.status && response.status !== currentChatStatus) {
                    const oldStatus = currentChatStatus;
                    currentChatStatus = response.status;
                    updateStatusBanner(response.status);
                    
                    // Check if status changed to ended
                    if ((oldStatus === 'active' || oldStatus === 'pending') && response.status === 'ended') {
                        clearChatMessages();
                        if (typeof showNotification === 'function') {
                            showNotification('info', 'Percakapan telah berakhir. Riwayat chat telah dihapus.', 'Chat Berakhir');
                        }
                        return; // Stop polling for ended chats
                    }
                    
                    // Show notification when status changes from pending to active
                    if (oldStatus === 'pending' && response.status === 'active') {
                        if (typeof showNotification === 'function') {
                            showNotification('success', 'Admin menerima chat kamu!', 'Chat Diterima');
                        }
                    }
                }
                
                // Don't process messages if status is ended or none
                if (response.status === 'ended' || response.status === 'none') {
                    return;
                }
                
                // Filter out messages with status 'ended'
                const activeMessages = response.messages ? response.messages.filter(msg => {
                    return msg.status !== 'ended';
                }) : [];
                
                if (activeMessages.length > 0) {
                    // Check if there are new messages
                    const newMessages = activeMessages.filter(msg => {
                        const msgId = msg._id || msg.id;
                        return !lastMessageId || msgId !== lastMessageId;
                    });
                    
                    if (newMessages.length > 0) {
                        // Add new messages to UI
                        newMessages.forEach(msg => {
                            // Check if message already exists in UI
                            const existingMsg = document.querySelector(`[data-message-id="${msg._id || msg.id}"]`);
                            if (!existingMsg) {
                                addMessageToUI(msg, true);
                            }
                        });
                        
                        // Update last message ID
                        const lastMsg = activeMessages[activeMessages.length - 1];
                        lastMessageId = lastMsg._id || lastMsg.id;
                        
                        // Scroll to bottom
                        scrollToBottom();
                        
                        // Mark as read
                        await chatAPI.markAsRead();
                    }
                }
            }
        } catch (error) {
            console.error('Error polling messages:', error);
        }
    }, 3000);
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (chatInterval) {
        clearInterval(chatInterval);
    }
    if (statusPollingInterval) {
        clearInterval(statusPollingInterval);
    }
});

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

