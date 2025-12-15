// Inbox Functions
let currentView = 'received';
let selectedMessage = null;

document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAuth();
    if (!auth) return;
    
    // Update user info in nav
    document.getElementById('navUsername').textContent = currentUser.username;
    document.getElementById('userCoins').textContent = currentUser.coins;
    
    // Load messages
    await loadMessages('received');
    
    // Load unread count
    await loadUnreadCount();
    
    // Global polling will handle unread count updates
    // No need for separate interval here
});

async function loadUnreadCount() {
    try {
        const response = await secretMessagesAPI.getUnreadCount();
        if (response.success) {
            const badge = document.getElementById('unreadBadge');
            if (response.count > 0) {
                badge.textContent = response.count;
                badge.style.display = 'inline-block';
            } else {
                badge.style.display = 'none';
            }
        }
    } catch (error) {
        console.error('Error loading unread count:', error);
    }
}

function showInbox(type) {
    currentView = type;
    
    // Update tabs
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    event.target.classList.add('active');
    
    // Show/hide lists
    document.getElementById('receivedMessages').style.display = type === 'received' ? 'block' : 'none';
    document.getElementById('sentMessages').style.display = type === 'sent' ? 'block' : 'none';
    
    // Load messages
    loadMessages(type);
}

async function loadMessages(type) {
    const listId = type === 'received' ? 'receivedMessages' : 'sentMessages';
    const list = document.getElementById(listId);
    
    try {
        const response = type === 'received' 
            ? await secretMessagesAPI.getInbox()
            : await secretMessagesAPI.getSent();
        
        if (!response.success || !response.messages || response.messages.length === 0) {
            list.innerHTML = '<div class="empty-state">Belum ada pesan</div>';
            return;
        }
        
        list.innerHTML = '';
        
        // Group messages by post
        const messagesByPost = {};
        response.messages.forEach(msg => {
            let postId = null;
            if (msg.postId) {
                postId = (msg.postId._id || msg.postId).toString();
            }
            if (!postId) return; // Skip if no postId
            
            if (!messagesByPost[postId]) {
                messagesByPost[postId] = {
                    post: msg.postId,
                    messages: []
                };
            }
            messagesByPost[postId].messages.push(msg);
        });
        
        // Display grouped messages
        Object.values(messagesByPost).forEach(group => {
            const messageCard = document.createElement('div');
            messageCard.className = 'message-card';
            
            const latestMessage = group.messages[0];
            const isUnread = type === 'received' && !latestMessage.isRead;
            const otherUser = type === 'received' 
                ? latestMessage.fromUsername 
                : latestMessage.toUsername;
            
            messageCard.className += isUnread ? ' unread' : '';
            
            const postPreview = group.post.content.substring(0, 50) + (group.post.content.length > 50 ? '...' : '');
            const messagePreview = latestMessage.message.substring(0, 100) + (latestMessage.message.length > 100 ? '...' : '');
            const timeAgo = getTimeAgo(new Date(latestMessage.createdAt));
            
            messageCard.innerHTML = `
                <div class="message-card-header">
                    <div class="message-card-info">
                        <h4>
                            <i class="fas fa-lock"></i> 
                            ${type === 'received' ? 'Dari' : 'Ke'}: ${escapeHtml(otherUser)}
                        </h4>
                        <p class="message-post-preview">Post: ${escapeHtml(postPreview)}</p>
                        <p class="message-preview">${escapeHtml(messagePreview)}</p>
                    </div>
                    <div class="message-card-meta">
                        <span class="message-time">${timeAgo}</span>
                        ${isUnread ? '<span class="unread-indicator"></span>' : ''}
                    </div>
                </div>
                <button class="btn btn-primary btn-sm" onclick="openMessageThread('${latestMessage._id}', '${(group.post._id || group.post).toString()}')">
                    Buka Pesan
                </button>
            `;
            
            list.appendChild(messageCard);
        });
    } catch (error) {
        console.error('Error loading messages:', error);
        list.innerHTML = '<div class="empty-state">Gagal memuat pesan</div>';
    }
}

async function openMessageThread(messageId, postId) {
    try {
        console.log('Opening message thread:', { messageId, postId });
        
        // Get conversation
        const response = await secretMessagesAPI.getConversation(postId);
        
        console.log('Conversation response:', response);
        
        if (!response.success) {
            if (typeof showNotification === 'function') {
                showNotification('error', 'Gagal memuat pesan! ' + (response.message || ''));
            } else {
                alert('Gagal memuat pesan! ' + (response.message || ''));
            }
            return;
        }
        
        if (!response.messages || response.messages.length === 0) {
            if (typeof showNotification === 'function') {
                showNotification('info', 'Belum ada pesan dalam percakapan ini!');
            } else {
                alert('Belum ada pesan dalam percakapan ini!');
            }
            return;
        }
        
        selectedMessage = { messageId, postId };
        
        // Find the specific message (handle both string and object ID)
        // But even if not found, we'll still display all messages in the conversation
        let message = null;
        const messageIdStr = messageId.toString();
        
        for (const m of response.messages) {
            const msgId = (m._id && m._id.toString()) || m._id;
            const msgIdStr = msgId ? msgId.toString() : '';
            if (msgIdStr === messageIdStr || msgId === messageId) {
                message = m;
                break;
            }
        }
        
        // If message not found, use first message (still show all messages)
        // This is OK because we want to show the whole conversation anyway
        if (!message && response.messages.length > 0) {
            message = response.messages[0];
            console.log('Message ID not found in conversation, using first message. Showing all messages in conversation.');
        }
        
        if (!message) {
            if (typeof showNotification === 'function') {
                showNotification('info', 'Tidak ada pesan dalam percakapan ini!');
            } else {
                alert('Tidak ada pesan dalam percakapan ini!');
            }
            return;
        }
        
        // Mark all unread messages as read
        const currentUserId = (currentUser.id || currentUser._id || '').toString();
        for (const m of response.messages) {
            const toUserId = (m.toUserId && (m.toUserId._id || m.toUserId)) || m.toUserId;
            if (toUserId && toUserId.toString() === currentUserId && !m.isRead) {
                try {
                    await secretMessagesAPI.markAsRead(m._id);
                } catch (err) {
                    console.error('Error marking as read:', err);
                }
            }
        }
        
        // Display thread
        displayMessageThread(response.messages, message);
        
        // Show modal
        const modal = document.getElementById('messageModal');
        if (modal) {
            modal.style.display = 'flex';
        }
        
        // Reload messages to update unread status
        await loadMessages(currentView);
        await loadUnreadCount();
    } catch (error) {
        console.error('Error opening message thread:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', 'Gagal membuka pesan! ' + (error.message || ''));
        } else {
            alert('Gagal membuka pesan! ' + (error.message || ''));
        }
    }
}

function displayMessageThread(messages, currentMsg) {
    const thread = document.getElementById('messageThread');
    if (!thread) return;
    
    thread.innerHTML = '';
    
    // Get post info
    const post = messages[0].postId;
    let postOwnerName = 'Unknown';
    
    if (post && messages.length > 0) {
        // Find the other user (not current user)
        const currentUserId = (currentUser.id || currentUser._id || '').toString();
        const otherUserMsg = messages.find(m => {
            const fromId = (m.fromUserId._id || m.fromUserId || '').toString();
            return fromId !== currentUserId;
        });
        if (otherUserMsg) {
            postOwnerName = otherUserMsg.fromUsername;
        }
    }
    
    const modalTitle = document.getElementById('modalTitle');
    if (modalTitle) {
        modalTitle.innerHTML = `
            <i class="fas fa-lock"></i> Pesan Rahasia - ${escapeHtml(postOwnerName)}
        `;
    }
    
    // Show post context
    if (post && post.content) {
        const postContext = document.createElement('div');
        postContext.className = 'post-context';
        postContext.innerHTML = `
            <div class="post-context-header">
                <i class="fas fa-comments"></i> Konteks Post
            </div>
            <div class="post-context-content">${escapeHtml(post.content)}</div>
        `;
        thread.appendChild(postContext);
    }
    
    // Display messages in chronological order
    const currentUserId = (currentUser.id || currentUser._id || '').toString();
    messages.forEach(msg => {
        const fromUserId = (msg.fromUserId._id || msg.fromUserId || '').toString();
        const isFromCurrentUser = fromUserId === currentUserId;
        
        const messageEl = document.createElement('div');
        messageEl.className = `message-item ${isFromCurrentUser ? 'sent' : 'received'}`;
        
        const timeAgo = getTimeAgo(new Date(msg.createdAt));
        
        messageEl.innerHTML = `
            <div class="message-item-header">
                <strong>${escapeHtml(msg.fromUsername)}</strong>
                <span class="message-item-time">${timeAgo}</span>
            </div>
            <div class="message-item-content">${escapeHtml(msg.message)}</div>
        `;
        
        thread.appendChild(messageEl);
    });
    
    // Scroll to bottom
    setTimeout(() => {
        thread.scrollTop = thread.scrollHeight;
    }, 100);
}

async function sendReply() {
    if (!selectedMessage) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Tidak ada pesan yang dipilih!');
        } else {
            alert('Tidak ada pesan yang dipilih!');
        }
        return;
    }
    
    const replyInput = document.getElementById('replyInput');
    if (!replyInput) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Input balasan tidak ditemukan!');
        } else {
            alert('Input balasan tidak ditemukan!');
        }
        return;
    }
    
    const message = replyInput.value.trim();
    
    if (!message) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Pesan tidak boleh kosong!');
        } else {
            alert('Pesan tidak boleh kosong!');
        }
        replyInput.focus();
        return;
    }
    
    const sendButton = replyInput.nextElementSibling || document.querySelector('.reply-section .btn-primary');
    const originalButtonText = sendButton ? sendButton.textContent : 'Balas';
    
    if (sendButton) {
        sendButton.disabled = true;
        sendButton.textContent = 'Mengirim...';
    }
    
    try {
        const response = await secretMessagesAPI.reply(selectedMessage.messageId, message);
        
        if (response.success) {
            replyInput.value = '';
            // Reload thread
            await openMessageThread(selectedMessage.messageId, selectedMessage.postId);
            // Reload messages list
            await loadMessages(currentView);
            // Update unread count
            await loadUnreadCount();
        } else {
            throw new Error(response.message || 'Gagal mengirim balasan!');
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengirim balasan!');
        } else {
            alert(error.message || 'Gagal mengirim balasan!');
        }
        if (sendButton) {
            sendButton.disabled = false;
            sendButton.textContent = originalButtonText;
        }
    }
}

function closeMessageModal() {
    document.getElementById('messageModal').style.display = 'none';
    selectedMessage = null;
    document.getElementById('replyInput').value = '';
}

function getTimeAgo(date) {
    const now = new Date();
    const diff = now - date;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) return `${days} hari yang lalu`;
    if (hours > 0) return `${hours} jam yang lalu`;
    if (minutes > 0) return `${minutes} menit yang lalu`;
    return 'Baru saja';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

