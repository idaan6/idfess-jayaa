// Announcements Page Functions
// currentUser is declared in auth.js, don't redeclare it here

let lastAnnouncementTimestamp = null;
let announcementsRefreshInterval = null;

document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAuth();
    if (!auth) return;
    
    // Get current user from API
    try {
        const userResponse = await authAPI.getCurrentUser();
        if (userResponse.success) {
            currentUser = userResponse.user;
            // Update user info in nav
            document.getElementById('navUsername').textContent = currentUser.username;
            document.getElementById('userCoins').textContent = currentUser.coins;
        } else {
            console.error('Failed to get current user');
            return;
        }
    } catch (error) {
        console.error('Error getting current user:', error);
        return;
    }
    
    // Load announcements
    await loadAnnouncements();
    
    // Load unread count
    await loadUnreadCount();
    
    // Refresh unread count every 30 seconds
    setInterval(loadUnreadCount, 30000);
    
    // Auto-refresh announcements every 5 seconds for better responsiveness
    announcementsRefreshInterval = setInterval(async () => {
        await checkNewAnnouncements();
    }, 5000);
});

async function loadUnreadCount() {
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
        console.error('Error loading unread count:', error);
    }
}

function escapeHtml(text) {
    if (typeof text !== 'string') return text;
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getTimeAgo(date) {
    const now = new Date();
    const diff = now - new Date(date);
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) return `${days} hari yang lalu`;
    if (hours > 0) return `${hours} jam yang lalu`;
    if (minutes > 0) return `${minutes} menit yang lalu`;
    return 'Baru saja';
}

async function loadAnnouncements() {
    const feed = document.getElementById('announcementsFeed');
    if (!feed) {
        console.error('Announcements feed element not found!');
        return;
    }
    
    try {
        feed.innerHTML = '<div class="loading">Memuat pengumuman...</div>';
        
        const response = await announcementAPI.getAll();
        
        if (!response.success) {
            feed.innerHTML = '<div class="empty-state">Gagal memuat pengumuman: ' + (response.message || 'Error') + '</div>';
            return;
        }
        
        if (!response.announcements || response.announcements.length === 0) {
            feed.innerHTML = '<div class="empty-state">Belum ada pengumuman</div>';
            lastAnnouncementTimestamp = null;
            return;
        }
        
        // Store latest announcement timestamp
        if (response.announcements.length > 0) {
            const latestAnnouncement = response.announcements[0];
            lastAnnouncementTimestamp = new Date(latestAnnouncement.createdAt).getTime();
        }
        
        feed.innerHTML = '';
        
        for (const announcement of response.announcements) {
            const announcementCard = await createAnnouncementCard(announcement);
            if (announcementCard) {
                feed.appendChild(announcementCard);
            }
        }
    } catch (error) {
        console.error('Error loading announcements:', error);
        const feed = document.getElementById('announcementsFeed');
        if (feed) {
            feed.innerHTML = '<div class="empty-state">Gagal memuat pengumuman</div>';
        }
    }
}

// Check for new announcements without full reload
async function checkNewAnnouncements() {
    try {
        const response = await announcementAPI.getAll();
        
        if (!response.success || !response.announcements || response.announcements.length === 0) {
            return;
        }
        
        // Always update existing announcements (for likes/comments count)
        updateExistingAnnouncements(response.announcements);
        
        // Check if there are new announcements
        if (response.announcements.length > 0) {
            const latestAnnouncement = response.announcements[0];
            const latestTimestamp = new Date(latestAnnouncement.createdAt).getTime();
            
            if (lastAnnouncementTimestamp && latestTimestamp > lastAnnouncementTimestamp) {
                // There are new announcements, add them without full reload
                await addNewAnnouncements(response.announcements);
            } else if (!lastAnnouncementTimestamp) {
                // First load, just update timestamp
                lastAnnouncementTimestamp = latestTimestamp;
            } else {
                // No new announcements, but update timestamp to latest
                lastAnnouncementTimestamp = latestTimestamp;
            }
        }
    } catch (error) {
        console.error('Error checking new announcements:', error);
    }
}

// Add new announcements without full reload
async function addNewAnnouncements(allAnnouncements) {
    try {
        const feed = document.getElementById('announcementsFeed');
        if (!feed) return;
        
        // Get existing announcement IDs
        const existingAnnouncementIds = new Set();
        const existingAnnouncements = feed.querySelectorAll('.announcement-card');
        existingAnnouncements.forEach(announcementCard => {
            const announcementId = announcementCard.getAttribute('data-announcement-id');
            if (announcementId) {
                existingAnnouncementIds.add(announcementId);
            }
        });
        
        // Find new announcements (not in existing announcements)
        const newAnnouncements = allAnnouncements.filter(announcement => {
            const announcementId = (announcement._id || announcement.id || '').toString();
            return !existingAnnouncementIds.has(announcementId);
        });
        
        // Always update timestamp
        if (allAnnouncements.length > 0) {
            const latestAnnouncement = allAnnouncements[0];
            lastAnnouncementTimestamp = new Date(latestAnnouncement.createdAt).getTime();
        }
        
        if (newAnnouncements.length === 0) {
            // No new announcements, but still update existing announcements
            updateExistingAnnouncements(allAnnouncements);
            return;
        }
        
        // Show notification for new announcements
        if (typeof showNotification === 'function') {
            showNotification('info', `Ada ${newAnnouncements.length} pengumuman baru!`, 'Pengumuman Baru');
        }
        
        // Add new announcements at the top
        const fragment = document.createDocumentFragment();
        
        for (const announcement of newAnnouncements) {
            const announcementCard = await createAnnouncementCard(announcement);
            if (announcementCard) {
                fragment.appendChild(announcementCard);
            }
        }
        
        // Insert new announcements at the top
        const firstChild = feed.firstChild;
        feed.insertBefore(fragment, firstChild);
        
        // Update existing announcements (for likes/comments count)
        updateExistingAnnouncements(allAnnouncements);
        
    } catch (error) {
        console.error('Error adding new announcements:', error);
    }
}

// Create announcement card element (extracted from loadAnnouncements)
async function createAnnouncementCard(announcement) {
    try {
        const announcementCard = document.createElement('div');
        announcementCard.className = 'announcement-card';
        announcementCard.setAttribute('data-announcement-id', (announcement._id || announcement.id || '').toString());
        
        const announcementDate = new Date(announcement.createdAt);
        const timeAgo = getTimeAgo(announcementDate);
        
        const currentUserId = (currentUser && (currentUser.id || currentUser._id || '')).toString();
        const isLiked = announcement.likes && announcement.likes.some(like => {
            const likeId = typeof like === 'object' ? (like._id || like) : like;
            return likeId && likeId.toString() === currentUserId;
        });
        
        const likesCount = announcement.likes ? announcement.likes.length : 0;
        const commentsCount = announcement.comments ? announcement.comments.length : 0;
        
        // Check if current user is admin
        const isAdmin = currentUser && currentUser.isAdmin === true;
        
        announcementCard.innerHTML = `
            <div class="announcement-header">
                <div class="announcement-user-info">
                    <div class="announcement-avatar" style="background: ${announcement.color || '#ff6b6b'}">
                        <i class="fas fa-shield-alt"></i>
                    </div>
                    <div>
                        <div class="announcement-username">${escapeHtml(announcement.username || 'Admin')}</div>
                        <div class="announcement-time">${timeAgo}</div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div class="announcement-badge" style="background: ${announcement.color || '#ff6b6b'}">
                        <i class="fas fa-bullhorn"></i> Pengumuman
                    </div>
                    ${isAdmin ? `
                        <button class="btn-delete-announcement" onclick="deleteAnnouncement('${announcement._id}')" title="Hapus Pengumuman">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>
            </div>
            <div class="announcement-content">${escapeHtml(announcement.text)}</div>
            <div class="announcement-actions">
                <button class="action-btn ${isLiked ? 'liked' : ''}" onclick="toggleLike('${announcement._id}', this)">
                    <i class="fas fa-heart"></i>
                    <span class="like-count">${likesCount}</span>
                </button>
                <button class="action-btn" onclick="toggleComments('${announcement._id}')">
                    <i class="fas fa-comment"></i>
                    <span class="comment-count">${commentsCount}</span>
                </button>
            </div>
            <div id="commentsSection-${announcement._id}" class="comments-section" style="display: none;">
                <div id="commentsList-${announcement._id}" class="comments-list"></div>
                <div class="comment-input">
                    <textarea id="commentInput-${announcement._id}" placeholder="Tulis komentar..." rows="2"></textarea>
                    <div class="comment-options">
                        <label class="comment-anonymous">
                            <input type="checkbox" id="anonymousComment-${announcement._id}">
                            <span>Anonymous</span>
                        </label>
                        <button class="btn btn-primary btn-sm" onclick="addComment('${announcement._id}')">Kirim</button>
                    </div>
                </div>
            </div>
        `;
        
        // Load comments if any
        if (announcement.comments && announcement.comments.length > 0) {
            loadComments(announcement._id, announcement.comments);
        }
        
        return announcementCard;
    } catch (error) {
        console.error('Error creating announcement card:', error);
        return null;
    }
}

// Update existing announcements (for likes/comments count)
function updateExistingAnnouncements(allAnnouncements) {
    const feed = document.getElementById('announcementsFeed');
    if (!feed) return;
    
    allAnnouncements.forEach(announcement => {
        const announcementId = (announcement._id || announcement.id || '').toString();
        const announcementCard = feed.querySelector(`[data-announcement-id="${announcementId}"]`);
        
        if (announcementCard) {
            // Update like count
            const likeCountEl = announcementCard.querySelector('.like-count');
            if (likeCountEl) {
                const likesCount = announcement.likes ? announcement.likes.length : 0;
                likeCountEl.textContent = likesCount;
            }
            
            // Update comment count
            const commentCountEl = announcementCard.querySelector('.comment-count');
            if (commentCountEl) {
                const commentsCount = announcement.comments ? announcement.comments.length : 0;
                commentCountEl.textContent = commentsCount;
            }
            
            // Update like button state
            const currentUserId = (currentUser && (currentUser.id || currentUser._id || '')).toString();
            const isLiked = announcement.likes && announcement.likes.some(like => {
                const likeId = typeof like === 'object' ? (like._id || like.toString()) : like.toString();
                return likeId === currentUserId || likeId.toString() === currentUserId;
            });
            const likeBtn = announcementCard.querySelector('.action-btn');
            if (likeBtn) {
                if (isLiked) {
                    likeBtn.classList.add('liked');
                } else {
                    likeBtn.classList.remove('liked');
                }
            }
        }
    });
}

function loadComments(announcementId, comments) {
    const commentsList = document.getElementById(`commentsList-${announcementId}`);
    if (!commentsList) return;
    
    commentsList.innerHTML = '';
    
    if (!comments || comments.length === 0) {
        commentsList.innerHTML = '<div class="empty-comments">Belum ada komentar</div>';
        return;
    }
    
    comments.forEach(comment => {
        const commentItem = document.createElement('div');
        commentItem.className = 'comment-item';
        
        const commentDate = new Date(comment.createdAt);
        const timeAgo = getTimeAgo(commentDate);
        
        commentItem.innerHTML = `
            <div class="comment-header">
                <div class="comment-user">
                    <strong>${escapeHtml(comment.username)}</strong>
                    ${comment.isAnonymous ? '<span class="anonymous-badge">Anon</span>' : ''}
                </div>
                <span class="comment-time">${timeAgo}</span>
            </div>
            <div class="comment-content">${escapeHtml(comment.content)}</div>
        `;
        
        commentsList.appendChild(commentItem);
    });
}

async function toggleLike(announcementId, buttonElement) {
    try {
        const response = await announcementAPI.toggleLike(announcementId);
        
        if (response.success) {
            const likeCount = buttonElement.querySelector('.like-count');
            const isLiked = buttonElement.classList.contains('liked');
            
            if (isLiked) {
                buttonElement.classList.remove('liked');
                likeCount.textContent = parseInt(likeCount.textContent) - 1;
            } else {
                buttonElement.classList.add('liked');
                likeCount.textContent = parseInt(likeCount.textContent) + 1;
            }
        }
    } catch (error) {
        console.error('Error toggling like:', error);
        showNotification('error', 'Gagal like/unlike pengumuman!');
    }
}

function toggleComments(announcementId) {
    const commentsSection = document.getElementById(`commentsSection-${announcementId}`);
    if (!commentsSection) return;
    
    if (commentsSection.style.display === 'none') {
        commentsSection.style.display = 'block';
        // Focus on textarea
        setTimeout(() => {
            const textarea = document.getElementById(`commentInput-${announcementId}`);
            if (textarea) {
                textarea.focus();
            }
        }, 100);
    } else {
        commentsSection.style.display = 'none';
    }
}

async function addComment(announcementId) {
    try {
        const textarea = document.getElementById(`commentInput-${announcementId}`);
        const anonymousCheckbox = document.getElementById(`anonymousComment-${announcementId}`);
        
        if (!textarea) {
            showNotification('error', 'Input komentar tidak ditemukan!');
            return;
        }
        
        const content = textarea.value.trim();
        if (!content) {
            showNotification('warning', 'Komentar tidak boleh kosong!');
            textarea.focus();
            return;
        }
        
        const isAnonymous = anonymousCheckbox ? anonymousCheckbox.checked : false;
        
        const response = await announcementAPI.addComment(announcementId, content, isAnonymous);
        
        if (response.success) {
            // Clear input
            textarea.value = '';
            if (anonymousCheckbox) {
                anonymousCheckbox.checked = false;
            }
            
            // Update comment count
            const commentCountEl = document.querySelector(`[data-announcement-id="${announcementId}"] .comment-count`);
            if (commentCountEl) {
                const currentCount = parseInt(commentCountEl.textContent) || 0;
                commentCountEl.textContent = currentCount + 1;
            }
            
            // Add comment to comments section if visible
            const commentsSection = document.getElementById(`commentsSection-${announcementId}`);
            if (commentsSection && commentsSection.style.display !== 'none') {
                const commentsList = document.getElementById(`commentsList-${announcementId}`);
                if (commentsList) {
                    const commentItem = document.createElement('div');
                    commentItem.className = 'comment-item';
                    commentItem.innerHTML = `
                        <div class="comment-header">
                            <div class="comment-user">
                                <strong>${escapeHtml(isAnonymous ? 'Anonymous' : currentUser.username)}</strong>
                                ${isAnonymous ? '<span class="anonymous-badge">Anon</span>' : ''}
                            </div>
                            <span class="comment-time">Baru saja</span>
                        </div>
                        <div class="comment-content">${escapeHtml(content)}</div>
                    `;
                    
                    commentsList.appendChild(commentItem);
                }
            }
            
            // Show comments section
            toggleComments(announcementId);
            
            if (typeof showNotification === 'function') {
                showNotification('success', 'Komentar berhasil ditambahkan!');
            }
        } else {
            throw new Error(response.message || 'Gagal menambahkan komentar!');
        }
    } catch (error) {
        console.error('Error adding comment:', error);
        showNotification('error', error.message || 'Gagal menambahkan komentar!');
    }
}

// Delete announcement (Admin only)
async function deleteAnnouncement(announcementId) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Hapus pengumuman ini? Tindakan ini tidak dapat dibatalkan.');
        if (confirmed) {
            try {
                const response = await announcementAPI.deleteById(announcementId);
                
                if (response.success) {
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Pengumuman berhasil dihapus!');
                    }
                    // Reload announcements
                    await loadAnnouncements();
                } else {
                    throw new Error(response.message || 'Gagal menghapus pengumuman!');
                }
            } catch (error) {
                console.error('Error deleting announcement:', error);
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal menghapus pengumuman!');
                }
            }
        }
    } else {
        if (confirm('Hapus pengumuman ini? Tindakan ini tidak dapat dibatalkan.')) {
            try {
                const response = await announcementAPI.deleteById(announcementId);
                
                if (response.success) {
                    alert('Pengumuman berhasil dihapus!');
                    await loadAnnouncements();
                } else {
                    throw new Error(response.message || 'Gagal menghapus pengumuman!');
                }
            } catch (error) {
                console.error('Error deleting announcement:', error);
                alert(error.message || 'Gagal menghapus pengumuman!');
            }
        }
    }
}

