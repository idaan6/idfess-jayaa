// Chat Widget - Floating Widget
let chatWidgetInterval = null;
let lastMessageId = null;
let isWidgetOpen = false;
let isPolling = false;
let isSending = false;
let lastPollTime = 0;
const POLL_INTERVAL = 5000; // 5 detik
const MIN_POLL_INTERVAL = 3000; // Minimum 3 detik antara polling

document.addEventListener('DOMContentLoaded', async function() {
    // Check authentication
    const currentUser = await authAPI.getCurrentUser();
    if (!currentUser || !currentUser.success) {
        return; // Don't show widget if not logged in
    }
    
    // Create chat widget
    createChatWidget();
    
    // Check chat status first - if no active chat, show start button
    await checkChatStatusAndShowStartButton();
    
    // Start polling for new messages
    startChatPolling();
    
    // Check for unread messages periodically (lebih jarang)
    checkUnreadMessages();
    setInterval(checkUnreadMessages, 10000); // 10 detik untuk unread check
});

// Check chat status and show start button if needed
async function checkChatStatusAndShowStartButton() {
    try {
        const statusResponse = await chatAPI.getStatus();
        const messagesContainer = document.getElementById('chatWidgetMessages');
        if (!messagesContainer) {
            // Wait a bit and try again
            setTimeout(checkChatStatusAndShowStartButton, 500);
            return;
        }
        
        // Always clear existing content first
        messagesContainer.innerHTML = '';
        
        console.log('Chat status:', statusResponse);
        
        if (!statusResponse.success || statusResponse.status === 'none') {
            // No active chat - show start button
            messagesContainer.innerHTML = `
                <div class="empty-chat-widget" id="emptyChatWidget">
                    <i class="fas fa-comments"></i>
                    <p>Mulai percakapan dengan admin!</p>
                    <button class="btn-start-chat" id="btnStartChat" onclick="startChatWithAdmin()">
                        <i class="fas fa-comment-dots"></i> Memulai Chat Admin
                    </button>
                </div>
            `;
        } else if (statusResponse.status === 'pending') {
            // Show queue status - don't load old messages
            const queueInfo = document.createElement('div');
            queueInfo.className = 'queue-info';
            queueInfo.style.cssText = 'background: linear-gradient(135deg, #ff9800, #f57c00); color: white; padding: 20px; border-radius: 15px; margin-bottom: 15px; text-align: center; box-shadow: 0 4px 15px rgba(255, 152, 0, 0.3);';
            queueInfo.innerHTML = `
                <i class="fas fa-hourglass-half" style="font-size: 32px; margin-bottom: 12px; animation: pulse 2s infinite;"></i>
                <h4 style="margin: 0 0 8px; font-size: 16px; font-weight: 600;">⏳ Menunggu Admin Konfirmasi</h4>
                <p style="margin: 0 0 8px; font-size: 14px; opacity: 0.95;">Posisi antrian: <strong style="font-size: 18px;">#${statusResponse.queuePosition || 1}</strong></p>
                <p style="margin: 0; font-size: 12px; opacity: 0.9;">Admin akan segera menerima chat Anda</p>
            `;
            messagesContainer.appendChild(queueInfo);
        } else if (statusResponse.status === 'active') {
            // Active chat - load messages
            await loadChatMessages();
        }
    } catch (error) {
        console.error('Error checking chat status:', error);
        // Show start button on error
        const messagesContainer = document.getElementById('chatWidgetMessages');
        if (messagesContainer) {
            messagesContainer.innerHTML = `
                <div class="empty-chat-widget" id="emptyChatWidget">
                    <i class="fas fa-comments"></i>
                    <p>Mulai percakapan dengan admin!</p>
                    <button class="btn-start-chat" id="btnStartChat" onclick="startChatWithAdmin()">
                        <i class="fas fa-comment-dots"></i> Memulai Chat Admin
                    </button>
                </div>
            `;
        }
    }
}

function createChatWidget() {
    // Create widget container
    const widget = document.createElement('div');
    widget.id = 'chatWidget';
    widget.innerHTML = `
        <div class="chat-widget-button" id="chatWidgetButton" onclick="toggleChatWidget()">
            <i class="fas fa-comments"></i>
            <span class="chat-widget-badge" id="chatWidgetBadge" style="display: none;">0</span>
        </div>
        <div class="chat-widget-container" id="chatWidgetContainer" style="display: none;">
            <div class="chat-widget-header">
                <div class="chat-widget-header-info">
                    <i class="fas fa-headset"></i>
                    <div>
                        <h3>Chat Admin</h3>
                        <p>Kami siap membantu Anda</p>
                    </div>
                </div>
                <button class="chat-widget-close" onclick="toggleChatWidget()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="chat-widget-messages" id="chatWidgetMessages">
                <div class="empty-chat-widget" id="emptyChatWidget">
                    <i class="fas fa-comments"></i>
                    <p>Belum ada pesan. Mulai percakapan dengan admin!</p>
                    <button class="btn-start-chat" id="btnStartChat" onclick="startChatWithAdmin()">
                        <i class="fas fa-comment-dots"></i> Memulai Chat Admin
                    </button>
                </div>
            </div>
            <div class="chat-widget-input-container">
                <form id="chatWidgetForm" onsubmit="sendChatMessage(event)">
                    <textarea 
                        id="chatWidgetInput" 
                        class="chat-widget-input" 
                        placeholder="Ketik pesan Anda..." 
                        rows="1"
                        required
                    ></textarea>
                    <button type="submit" class="chat-widget-send" id="chatWidgetSendBtn">
                        <i class="fas fa-paper-plane"></i>
                    </button>
                </form>
            </div>
        </div>
    `;
    
    document.body.appendChild(widget);
    
    // Auto-resize textarea
    const chatInput = document.getElementById('chatWidgetInput');
    if (chatInput) {
        chatInput.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 100) + 'px';
        });
    }
}

async function toggleChatWidget() {
    const container = document.getElementById('chatWidgetContainer');
    const button = document.getElementById('chatWidgetButton');
    
    if (!container || !button) return;
    
    isWidgetOpen = !isWidgetOpen;
    
    if (isWidgetOpen) {
        container.style.display = 'flex';
        button.classList.add('active');
        
        // Check status and show appropriate UI when opening
        await checkChatStatusAndShowStartButton();
        
        // Mark messages as read when opening
        chatAPI.markAsRead();
        // Hide badge
        const badge = document.getElementById('chatWidgetBadge');
        if (badge) badge.style.display = 'none';
    } else {
        container.style.display = 'none';
        button.classList.remove('active');
    }
}

async function loadChatMessages() {
    try {
        // Check chat status first
        const statusResponse = await chatAPI.getStatus();
        const messagesResponse = await chatAPI.getMessages();
        
        const messagesContainer = document.getElementById('chatWidgetMessages');
        if (!messagesContainer) return;
        
        // Show queue status if pending
        if (statusResponse.success && statusResponse.status === 'pending') {
            // Remove existing queue info if any
            let existingQueueInfo = messagesContainer.querySelector('.queue-info');
            if (existingQueueInfo) {
                // Update position if exists
                const positionText = existingQueueInfo.querySelector('p strong');
                if (positionText && statusResponse.queuePosition) {
                    positionText.textContent = `#${statusResponse.queuePosition}`;
                }
            } else {
                // Create new queue info
                const queueInfo = document.createElement('div');
                queueInfo.className = 'queue-info';
                queueInfo.style.cssText = 'background: linear-gradient(135deg, #ff9800, #f57c00); color: white; padding: 20px; border-radius: 15px; margin-bottom: 15px; text-align: center; box-shadow: 0 4px 15px rgba(255, 152, 0, 0.3);';
                queueInfo.innerHTML = `
                    <i class="fas fa-hourglass-half" style="font-size: 32px; margin-bottom: 12px; animation: pulse 2s infinite;"></i>
                    <h4 style="margin: 0 0 8px; font-size: 16px; font-weight: 600;">⏳ Menunggu Admin Konfirmasi</h4>
                    <p style="margin: 0 0 8px; font-size: 14px; opacity: 0.95;">Posisi antrian: <strong style="font-size: 18px;">#${statusResponse.queuePosition || 1}</strong></p>
                    <p style="margin: 0; font-size: 12px; opacity: 0.9;">Admin akan segera menerima chat Anda</p>
                `;
                
                // Insert at the beginning
                if (messagesContainer.firstChild) {
                    messagesContainer.insertBefore(queueInfo, messagesContainer.firstChild);
                } else {
                    messagesContainer.appendChild(queueInfo);
                }
            }
        } else {
            // Remove queue info if status is not pending
            const existingQueueInfo = messagesContainer.querySelector('.queue-info');
            if (existingQueueInfo) {
                existingQueueInfo.remove();
            }
        }
        
        if (messagesResponse.success && messagesResponse.messages) {
            if (messagesResponse.messages.length === 0) {
                const queueInfo = messagesContainer.querySelector('.queue-info');
                if (!queueInfo) {
                    messagesContainer.innerHTML = `
                        <div class="empty-chat-widget">
                            <i class="fas fa-comments"></i>
                            <p>Belum ada pesan. Mulai percakapan dengan admin!</p>
                        </div>
                    `;
                }
                return;
            }
            
            // Don't clear if queue info exists, just add messages
            const queueInfo = messagesContainer.querySelector('.queue-info');
            if (!queueInfo) {
                messagesContainer.innerHTML = '';
            }
            
            messagesResponse.messages.forEach(message => {
                addMessageToWidget(message, false);
            });
            
            // Scroll to bottom
            scrollChatToBottom();
            
            // Update last message ID
            if (messagesResponse.messages.length > 0) {
                const lastMsg = messagesResponse.messages[messagesResponse.messages.length - 1];
                lastMessageId = lastMsg._id || lastMsg.id;
            }
        }
    } catch (error) {
        console.error('Error loading chat messages:', error);
    }
}

function addMessageToWidget(message, animate = true) {
    const messagesContainer = document.getElementById('chatWidgetMessages');
    if (!messagesContainer) return;
    
    const msgId = message._id || message.id;
    
    // Check if message already exists to prevent duplicates
    const existingMsg = document.querySelector(`[data-message-id="${msgId}"]`);
    if (existingMsg) {
        return; // Message already exists, skip
    }
    
    // Remove empty state if exists
    const emptyState = messagesContainer.querySelector('.empty-chat-widget');
    if (emptyState) {
        emptyState.remove();
    }
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-widget-message ${message.direction === 'user_to_admin' ? 'user' : 'admin'}`;
    messageDiv.setAttribute('data-message-id', msgId); // Add ID attribute to prevent duplicates
    if (animate) {
        messageDiv.style.animation = 'fadeInMessage 0.3s';
    }
    
    const date = new Date(message.createdAt);
    const timeStr = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    
    messageDiv.innerHTML = `
        <div class="chat-widget-message-bubble">${escapeHtml(message.message)}</div>
        <div class="chat-widget-message-time">
            ${message.direction === 'user_to_admin' ? 'Anda' : 'Admin'} • ${timeStr}
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
}

function scrollChatToBottom() {
    const messagesContainer = document.getElementById('chatWidgetMessages');
    if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
}

async function sendChatMessage(event) {
    event.preventDefault();
    
    // Prevent spam - check if already sending
    if (isSending) {
        return;
    }
    
    const chatInput = document.getElementById('chatWidgetInput');
    const sendBtn = document.getElementById('chatWidgetSendBtn');
    const message = chatInput.value.trim();
    
    if (!message) {
        return;
    }
    
    // Set sending flag
    isSending = true;
    
    // Disable button
    sendBtn.disabled = true;
    sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    
    try {
        const response = await chatAPI.send(message);
        
        if (response.success) {
            // Add message to UI immediately
            addMessageToWidget({
                _id: response.chat._id,
                message: message,
                direction: 'user_to_admin',
                createdAt: new Date()
            }, true);
            
            // Clear input
            chatInput.value = '';
            chatInput.style.height = 'auto';
            
            // Scroll to bottom
            scrollChatToBottom();
            
            // Update last message ID
            lastMessageId = response.chat._id;
            
            // Show notification based on status
            if (typeof showNotification === 'function') {
                if (response.status === 'pending') {
                    showNotification('warning', '⏳ Pesan masuk ke antrian. Menunggu admin konfirmasi...', 'Menunggu Admin');
                } else {
                    showNotification('success', 'Pesan terkirim!');
                }
            }
            
            // Reload messages to update queue status
            await loadChatMessages();
        } else {
            throw new Error(response.message || 'Gagal mengirim pesan');
        }
    } catch (error) {
        console.error('Error sending message:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengirim pesan!');
        }
    } finally {
        // Re-enable button and reset flag
        isSending = false;
        sendBtn.disabled = false;
        sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';
    }
}

function startChatPolling() {
    // Poll for new messages dengan interval yang lebih lama dan prevent spam
    chatWidgetInterval = setInterval(async () => {
        if (!isWidgetOpen) return; // Only poll when widget is open
        if (isPolling) return; // Prevent concurrent polling
        
        // Throttle - minimum interval between polls
        const now = Date.now();
        if (now - lastPollTime < MIN_POLL_INTERVAL) {
            return;
        }
        
        isPolling = true;
        lastPollTime = now;
        
        try {
            const response = await chatAPI.getMessages();
            if (response.success && response.messages && response.messages.length > 0) {
                // Check if there are new messages
                const newMessages = response.messages.filter(msg => {
                    const msgId = msg._id || msg.id;
                    // Check if message already exists in UI
                    const existingMsg = document.querySelector(`[data-message-id="${msgId}"]`);
                    return !existingMsg && (!lastMessageId || msgId !== lastMessageId);
                });
                
                if (newMessages.length > 0) {
                    // Add new messages to UI
                    newMessages.forEach(msg => {
                        addMessageToWidget(msg, true);
                    });
                    
                    // Update last message ID
                    const lastMsg = response.messages[response.messages.length - 1];
                    lastMessageId = lastMsg._id || lastMsg.id;
                    
                    // Scroll to bottom
                    scrollChatToBottom();
                    
                    // Mark as read
                    await chatAPI.markAsRead();
                }
            }
        } catch (error) {
            console.error('Error polling messages:', error);
        } finally {
            isPolling = false;
        }
    }, POLL_INTERVAL);
}

// Start chat with admin
async function startChatWithAdmin() {
    const btn = document.getElementById('btnStartChat');
    if (!btn) return;
    
    // Disable button
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Mengirim permintaan...';
    
    try {
        const response = await chatAPI.start();
        
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('success', '✅ Permintaan chat telah dikirim ke admin. Menunggu admin konfirmasi...', 'Chat Dimulai');
            }
            
            // Clear and show queue status
            await checkChatStatusAndShowStartButton();
        } else {
            throw new Error(response.message || 'Gagal memulai chat');
        }
    } catch (error) {
        console.error('Error starting chat:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal memulai chat!');
        }
        
        // Re-enable button
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-comment-dots"></i> Memulai Chat Admin';
    }
}

let lastUnreadCheck = 0;
const UNREAD_CHECK_INTERVAL = 10000; // 10 detik

async function checkUnreadMessages() {
    // Throttle unread check
    const now = Date.now();
    if (now - lastUnreadCheck < UNREAD_CHECK_INTERVAL) {
        return;
    }
    lastUnreadCheck = now;
    
    try {
        const response = await chatAPI.getUnreadCount();
        if (response.success && response.count > 0) {
            const badge = document.getElementById('chatWidgetBadge');
            if (badge) {
                badge.textContent = response.count > 99 ? '99+' : response.count;
                badge.style.display = 'flex';
            }
        } else {
            const badge = document.getElementById('chatWidgetBadge');
            if (badge && !isWidgetOpen) {
                badge.style.display = 'none';
            }
        }
    } catch (error) {
        console.error('Error checking unread messages:', error);
    }
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (chatWidgetInterval) {
        clearInterval(chatWidgetInterval);
    }
});

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

