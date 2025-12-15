// Floating Chat Widget
let chatWidgetOpen = false;
let chatStatus = 'none';
let chatPollingInterval = null;
let lastMessageId = null;

// Initialize floating chat button
document.addEventListener('DOMContentLoaded', async function() {
    // Check authentication
    const auth = await checkAuth();
    if (!auth) return;
    
    // Create floating chat button
    createFloatingChatButton();
    
    // Check chat status
    await checkChatStatus();
});

function createFloatingChatButton() {
    // Remove existing button if any
    const existingBtn = document.getElementById('floatingChatBtn');
    if (existingBtn) existingBtn.remove();
    
    const btn = document.createElement('button');
    btn.id = 'floatingChatBtn';
    btn.className = 'floating-chat-btn';
    btn.innerHTML = '<i class="fas fa-headset"></i>';
    btn.onclick = toggleChatWidget;
    document.body.appendChild(btn);
}

function toggleChatWidget() {
    if (chatWidgetOpen) {
        closeChatWidget();
    } else {
        openChatWidget();
    }
}

function openChatWidget() {
    chatWidgetOpen = true;
    
    // Create chat widget
    const widget = document.createElement('div');
    widget.id = 'chatWidget';
    widget.className = 'chat-widget';
    widget.innerHTML = `
        <div class="chat-widget-header">
            <div class="chat-widget-title">
                <i class="fas fa-headset"></i>
                <span>Chat Admin Live</span>
            </div>
            <button class="chat-widget-close" onclick="closeChatWidget()">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <div class="chat-widget-body">
            <div id="chatWidgetMessages" class="chat-widget-messages">
                <div class="empty-chat">
                    <i class="fas fa-comments"></i>
                    <p>Mulai percakapan dengan admin</p>
                </div>
            </div>
            <div id="chatWidgetStatus" class="chat-widget-status"></div>
            <div id="chatWidgetInputContainer" class="chat-widget-input-container" style="display: none;">
                <input type="text" id="chatWidgetInput" class="chat-widget-input" placeholder="Ketik pesan..." onkeypress="handleChatWidgetKeyPress(event)">
                <button class="chat-widget-send" onclick="sendChatWidgetMessage()">
                    <i class="fas fa-paper-plane"></i>
                </button>
            </div>
            <div id="chatWidgetStartContainer" class="chat-widget-start-container">
                <button class="btn btn-primary" onclick="startChatWidget()">
                    <i class="fas fa-comment"></i> Mulai Chat
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(widget);
    
    // Update UI based on current status
    updateChatWidgetUI();
    
    // Start polling to check for status changes
    startChatPolling();
}

function closeChatWidget() {
    chatWidgetOpen = false;
    const widget = document.getElementById('chatWidget');
    if (widget) widget.remove();
    
    // Stop polling
    if (chatPollingInterval) {
        clearInterval(chatPollingInterval);
        chatPollingInterval = null;
    }
}

async function checkChatStatus() {
    try {
        const response = await chatAPI.getStatus();
        if (response.success) {
            const newStatus = response.status || 'none';
            const oldStatus = chatStatus;
            chatStatus = newStatus;
            
            // If status changed from pending to active, update UI
            if (oldStatus === 'pending' && newStatus === 'active') {
                if (typeof showNotification === 'function') {
                    showNotification('success', 'Admin menerima chat kamu!', 'Chat Diterima');
                }
            }
            
            if (chatWidgetOpen) {
                updateChatWidgetUI();
            }
        }
    } catch (error) {
        console.error('Error checking chat status:', error);
    }
}

async function startChatWidget() {
    try {
        const response = await chatAPI.start();
        if (response.success) {
            chatStatus = 'pending';
            updateChatWidgetUI();
            // Start polling to detect when admin accepts
            startChatPolling();
            if (typeof showNotification === 'function') {
                showNotification('info', 'Menunggu admin menerima percakapan kamu', 'Chat Dimulai');
            }
        } else {
            throw new Error(response.message || 'Gagal memulai chat!');
        }
    } catch (error) {
        console.error('Error starting chat:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal memulai chat!');
        }
    }
}

function updateChatWidgetUI() {
    const statusContainer = document.getElementById('chatWidgetStatus');
    const inputContainer = document.getElementById('chatWidgetInputContainer');
    const startContainer = document.getElementById('chatWidgetStartContainer');
    
    if (!statusContainer || !inputContainer || !startContainer) {
        // Elements not ready yet, try again after a short delay
        setTimeout(updateChatWidgetUI, 100);
        return;
    }
    
    // Update status banner
    updateChatWidgetStatus(chatStatus);
    
    if (chatStatus === 'active') {
        // Chat is active - show input and hide start button
        inputContainer.style.display = 'flex';
        startContainer.style.display = 'none';
        // Load messages
        loadChatWidgetMessages();
    } else if (chatStatus === 'pending') {
        // Chat is pending - hide input and start button
        inputContainer.style.display = 'none';
        startContainer.style.display = 'none';
        // Load messages if any
        loadChatWidgetMessages();
    } else {
        // No chat - show start button and hide input
        inputContainer.style.display = 'none';
        startContainer.style.display = 'block';
    }
}

function updateChatWidgetStatus(status) {
    const statusContainer = document.getElementById('chatWidgetStatus');
    if (!statusContainer) return;
    
    if (status === 'pending') {
        statusContainer.innerHTML = `
            <div class="status-banner pending">
                <i class="fas fa-clock"></i>
                <span>Menunggu admin menerima percakapan kamu</span>
            </div>
        `;
        statusContainer.style.display = 'block';
    } else if (status === 'active') {
        statusContainer.innerHTML = `
            <div class="status-banner active">
                <i class="fas fa-check-circle"></i>
                <span>Admin menerima chat kamu</span>
            </div>
        `;
        statusContainer.style.display = 'block';
    } else {
        statusContainer.style.display = 'none';
    }
}

async function loadChatWidgetMessages() {
    try {
        const response = await chatAPI.getMessages();
        const messagesContainer = document.getElementById('chatWidgetMessages');
        
        if (!response.success || !response.messages || response.messages.length === 0) {
            if (messagesContainer) {
                messagesContainer.innerHTML = `
                    <div class="empty-chat">
                        <i class="fas fa-comments"></i>
                        <p>Belum ada pesan</p>
                    </div>
                `;
            }
            return;
        }
        
        if (messagesContainer) {
            messagesContainer.innerHTML = '';
            response.messages.forEach(msg => {
                // Determine if message is from user or admin based on direction
                const isUserMessage = msg.direction === 'user_to_admin';
                const messageDiv = document.createElement('div');
                messageDiv.className = `chat-widget-message ${isUserMessage ? 'user' : 'admin'}`;
                messageDiv.innerHTML = `
                    <div class="message-content">${escapeHtml(msg.message)}</div>
                    <div class="message-time">${new Date(msg.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</div>
                `;
                messagesContainer.appendChild(messageDiv);
            });
            
            // Scroll to bottom
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        }
        
        // Update last message ID
        if (response.messages.length > 0) {
            lastMessageId = response.messages[response.messages.length - 1]._id;
        }
        
        // Update status if provided
        if (response.status) {
            chatStatus = response.status;
            updateChatWidgetStatus(response.status);
        }
    } catch (error) {
        console.error('Error loading messages:', error);
    }
}

function startChatPolling() {
    if (chatPollingInterval) {
        clearInterval(chatPollingInterval);
    }
    
    chatPollingInterval = setInterval(async () => {
        if (chatWidgetOpen) {
            // Always check status to detect changes from pending to active
            await checkChatStatus();
            
            // Load messages if chat is active
            if (chatStatus === 'active') {
                await loadChatWidgetMessages();
            }
        }
    }, 3000);
}

async function sendChatWidgetMessage() {
    const input = document.getElementById('chatWidgetInput');
    if (!input) return;
    
    const message = input.value.trim();
    if (!message) return;
    
    try {
        const response = await chatAPI.sendMessage(message);
        if (response.success) {
            input.value = '';
            
            // Update status if provided
            if (response.status) {
                const oldStatus = chatStatus;
                chatStatus = response.status;
                updateChatWidgetStatus(response.status);
                
                if (oldStatus === 'pending' && response.status === 'active') {
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Admin menerima chat kamu!', 'Chat Diterima');
                    }
                    updateChatWidgetUI();
                }
            }
            
            // Reload messages
            await loadChatWidgetMessages();
        } else {
            throw new Error(response.message || 'Gagal mengirim pesan!');
        }
    } catch (error) {
        console.error('Error sending message:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengirim pesan!');
        }
    }
}

function handleChatWidgetKeyPress(event) {
    if (event.key === 'Enter') {
        sendChatWidgetMessage();
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

