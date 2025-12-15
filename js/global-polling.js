// Global Polling System - Update messages and data across all pages
let globalPollingInterval = null;
let lastUnreadCheck = 0;
let lastPostCheck = 0;
let lastInboxCheck = 0;

// Initialize global polling
document.addEventListener('DOMContentLoaded', async function() {
    // Check authentication
    const auth = await checkAuth();
    if (!auth) return;
    
    // Start global polling
    startGlobalPolling();
});

function startGlobalPolling() {
    // Clear existing interval
    if (globalPollingInterval) {
        clearInterval(globalPollingInterval);
    }
    
    // Poll every 5 seconds for real-time updates
    globalPollingInterval = setInterval(async () => {
        await performGlobalUpdates();
    }, 5000);
    
    // Initial update
    performGlobalUpdates();
}

async function performGlobalUpdates() {
    const now = Date.now();
    
    // Update unread count (every 5 seconds)
    if (now - lastUnreadCheck >= 5000) {
        await updateUnreadCount();
        lastUnreadCheck = now;
    }
    
    // Update posts if on dashboard (every 10 seconds to reduce load)
    if (window.location.pathname.includes('dashboard.html') && now - lastPostCheck >= 10000) {
        await updateDashboardPosts();
        lastPostCheck = now;
    }
    
    // Update inbox messages if on inbox page (every 10 seconds)
    if (window.location.pathname.includes('inbox.html') && now - lastInboxCheck >= 10000) {
        await updateInboxMessages();
        lastInboxCheck = now;
    }
}

// Update unread count badge in navbar
async function updateUnreadCount() {
    try {
        const response = await secretMessagesAPI.getUnreadCount();
        if (response.success) {
            const badge = document.getElementById('unreadBadge');
            if (badge) {
                if (response.count > 0) {
                    badge.textContent = response.count;
                    badge.style.display = 'inline-block';
                } else {
                    badge.style.display = 'none';
                }
            }
        }
    } catch (error) {
        console.error('Error updating unread count:', error);
    }
}

// Update dashboard posts (check for new posts)
async function updateDashboardPosts() {
    try {
        // Only update if checkNewPosts function exists (from dashboard.js)
        if (typeof checkNewPosts === 'function') {
            await checkNewPosts();
        }
    } catch (error) {
        console.error('Error updating dashboard posts:', error);
    }
}

// Update inbox messages (reload if on inbox page)
async function updateInboxMessages() {
    try {
        // Only update if loadMessages function exists (from inbox.js)
        if (typeof loadMessages === 'function') {
            // Get current view from global scope or default to 'received'
            const view = (typeof currentView !== 'undefined' && currentView) ? currentView : 'received';
            
            // Always reload messages to get latest (not just when unread > 0)
            // This ensures new messages appear even if user already read some
            await loadMessages(view);
        }
    } catch (error) {
        console.error('Error updating inbox messages:', error);
    }
}

// Stop polling when page is hidden (to save resources)
document.addEventListener('visibilitychange', function() {
    if (document.hidden) {
        // Page is hidden, can reduce polling frequency
        if (globalPollingInterval) {
            clearInterval(globalPollingInterval);
            globalPollingInterval = null;
        }
    } else {
        // Page is visible, resume polling
        startGlobalPolling();
    }
});

// Cleanup on page unload
window.addEventListener('beforeunload', function() {
    if (globalPollingInterval) {
        clearInterval(globalPollingInterval);
        globalPollingInterval = null;
    }
});

