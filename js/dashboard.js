// Dashboard Functions - Only for viewing posts

// Initialize Dashboard
let lastPostTimestamp = null;
let postsRefreshInterval = null;

// Toast notification is now in notifications.js

document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAuth();
    if (!auth) return;
    
    // Update user info in nav
    document.getElementById('navUsername').textContent = currentUser.username;
    document.getElementById('userCoins').textContent = currentUser.coins;
    
    // Load announcement
    await loadAnnouncement();
    
    // Load posts
    await loadPosts();
    
    // Load unread count
    await loadUnreadCount();
    
    // Global polling will handle updates
    // Keep posts refresh for dashboard-specific updates
    postsRefreshInterval = setInterval(async () => {
        await checkNewPosts();
    }, 10000); // Reduced to 10 seconds, global polling handles more frequent updates
});

async function loadAnnouncement() {
    try {
        const response = await announcementAPI.get();
        if (response.success && response.announcement) {
            const banner = document.getElementById('announcementBanner');
            const text = document.getElementById('announcementText');
            banner.style.display = 'block';
            banner.style.background = response.announcement.color || '#ff6b6b';
            text.textContent = response.announcement.text;
        }
    } catch (error) {
        console.error('Error loading announcement:', error);
    }
}

function closeAnnouncement() {
    document.getElementById('announcementBanner').style.display = 'none';
}

async function loadPosts(showNewIndicator = false) {
    try {
        const response = await postsAPI.getAll();
        const feed = document.getElementById('postsFeed');
        
        if (!response.success || !response.posts || response.posts.length === 0) {
            feed.innerHTML = '<div class="empty-state">Belum ada idFess. Jadilah yang pertama!</div>';
            lastPostTimestamp = null;
            return;
        }
        
        // Store latest post timestamp
        if (response.posts.length > 0) {
            const latestPost = response.posts[0];
            const latestTimestamp = new Date(latestPost.createdAt).getTime();
            
            // Check if there are new posts
            if (lastPostTimestamp && latestTimestamp > lastPostTimestamp && showNewIndicator) {
                showNewPostsIndicator();
            }
            
            lastPostTimestamp = latestTimestamp;
        }
        
        feed.innerHTML = '';
        
        for (const post of response.posts) {
            const postCard = await createPostCard(post);
            if (postCard) {
                feed.appendChild(postCard);
            }
        }
    } catch (error) {
        console.error('Error loading posts:', error);
        document.getElementById('postsFeed').innerHTML = '<div class="empty-state">Gagal memuat idFess</div>';
    }
}

// Check for new posts without full reload
async function checkNewPosts() {
    try {
        const response = await postsAPI.getAll();
        
        if (!response.success || !response.posts || response.posts.length === 0) {
            return;
        }
        
        // Always update existing posts (for likes/comments count)
        updateExistingPosts(response.posts);
        
        // Check if there are new posts
        if (response.posts.length > 0) {
            const latestPost = response.posts[0];
            const latestTimestamp = new Date(latestPost.createdAt).getTime();
            
            if (lastPostTimestamp && latestTimestamp > lastPostTimestamp) {
                // There are new posts, add them without full reload
                await addNewPosts(response.posts);
            } else if (!lastPostTimestamp) {
                // First load, just update timestamp
                lastPostTimestamp = latestTimestamp;
            } else {
                // No new posts, but update timestamp to latest
                lastPostTimestamp = latestTimestamp;
            }
        }
    } catch (error) {
        console.error('Error checking new posts:', error);
    }
}

// Add new posts without full reload
async function addNewPosts(allPosts) {
    try {
        const feed = document.getElementById('postsFeed');
        if (!feed) return;
        
        // Get existing post IDs
        const existingPostIds = new Set();
        const existingPosts = feed.querySelectorAll('.post-card');
        existingPosts.forEach(postCard => {
            const postId = postCard.getAttribute('data-post-id');
            if (postId) {
                existingPostIds.add(postId);
            }
        });
        
        // Find new posts (not in existing posts)
        const newPosts = allPosts.filter(post => {
            const postId = (post._id || post.id || '').toString();
            return !existingPostIds.has(postId);
        });
        
        // Always update timestamp
        if (allPosts.length > 0) {
            const latestPost = allPosts[0];
            lastPostTimestamp = new Date(latestPost.createdAt).getTime();
        }
        
        if (newPosts.length === 0) {
            // No new posts, but still update existing posts
            updateExistingPosts(allPosts);
            return;
        }
        
        // Show notification for new posts
        if (typeof showNotification === 'function') {
            showNotification('info', `Ada ${newPosts.length} idFess baru!`, 'idFess Baru');
        }
        
        // Add new posts at the top
        const fragment = document.createDocumentFragment();
        
        for (const post of newPosts) {
            const postCard = await createPostCard(post);
            if (postCard) {
                fragment.appendChild(postCard);
            }
        }
        
        // Insert new posts at the top
        const firstChild = feed.firstChild;
        if (firstChild && firstChild.id === 'newPostsIndicator') {
            feed.insertBefore(fragment, firstChild.nextSibling);
        } else {
            feed.insertBefore(fragment, firstChild);
        }
        
        // Update existing posts (for likes/comments count)
        updateExistingPosts(allPosts);
        
    } catch (error) {
        console.error('Error adding new posts:', error);
    }
}

// Create post card element (extracted from loadPosts)
async function createPostCard(post) {
    try {
        const postCard = document.createElement('div');
        postCard.className = 'post-card';
        postCard.setAttribute('data-post-id', (post._id || post.id || '').toString());
        
        // Get category info
        const category = post.category || 'idfess';
        const categoryNames = {
            'idfess': 'idFess',
            'menfess': 'idFess', // backward compatibility
            'anon': 'Anon',
            'random': 'Random'
        };
        const categoryIcons = {
            'idfess': 'fa-comment',
            'menfess': 'fa-comment', // backward compatibility
            'anon': 'fa-user-secret',
            'random': 'fa-random'
        };
        
        const postDate = new Date(post.createdAt);
        const timeAgo = getTimeAgo(postDate);
        
        // Get current user ID (declare once)
        const currentUserId = (currentUser.id || currentUser._id || '').toString();
        
        // Check if user liked this post
        const isLiked = post.likes && post.likes.some(like => {
            const likeId = typeof like === 'object' ? (like._id || like.toString()) : like.toString();
            return likeId === currentUserId || likeId.toString() === currentUserId;
        });
        const likesCount = post.likes ? post.likes.length : 0;
        
        // Build comments HTML
        let commentsHTML = '';
        if (post.comments && post.comments.length > 0) {
            commentsHTML = '<div class="comments-section">';
            post.comments.forEach(comment => {
                const commentDate = new Date(comment.createdAt);
                commentsHTML += `
                    <div class="comment-item">
                        <div class="comment-author">
                            <strong>${escapeHtml(comment.username)}</strong>
                            <span class="comment-time">${getTimeAgo(commentDate)}</span>
                        </div>
                        <div class="comment-content">${escapeHtml(comment.content)}</div>
                    </div>
                `;
            });
            commentsHTML += '</div>';
        }
        
        // Check if current user is post owner
        let postUserId = null;
        if (post.userId) {
            if (typeof post.userId === 'object' && post.userId._id) {
                postUserId = post.userId._id.toString();
            } else if (typeof post.userId === 'object') {
                postUserId = post.userId.toString();
            } else {
                postUserId = post.userId.toString();
            }
        }
        const isPostOwner = postUserId && postUserId === currentUserId;
        
        // Show secret message button if category is 'anon' and user is NOT the owner
        const showSecretMessageBtn = category === 'anon' && !isPostOwner;
        
        // Get user badges
        let userBadges = [];
        if (post.userId && typeof post.userId === 'object' && post.userId.badges) {
            userBadges = post.userId.badges;
        }
        
        // Build badges HTML
        let badgesHTML = '';
        if (userBadges && userBadges.length > 0) {
            const badgeIcons = {
                'verified': 'fa-check-circle',
                'check': 'fa-check',
                'cool': 'fa-fire',
                'vip': 'fa-crown',
                'premium': 'fa-star'
            };
            const badgeColors = {
                'verified': '#1DA1F2',
                'check': '#00C851',
                'cool': '#FF6B35',
                'vip': '#FFD700',
                'premium': '#9B59B6'
            };
            const badgeNames = {
                'verified': 'Terverifikasi',
                'check': 'Centang',
                'cool': 'Keren',
                'vip': 'VIP',
                'premium': 'Premium'
            };
            
            userBadges.forEach(badge => {
                if (badgeIcons[badge]) {
                    badgesHTML += `<span class="user-badge badge-${badge}" title="${badgeNames[badge]}" style="color: ${badgeColors[badge]}; margin-left: 5px;">
                        <i class="fas ${badgeIcons[badge]}"></i>
                    </span>`;
                }
            });
        }
        
        // Get user avatar
        let userAvatar = null;
        if (post.userId && typeof post.userId === 'object' && post.userId.avatar) {
            userAvatar = post.userId.avatar;
        }
        
        const avatarHTML = userAvatar 
            ? `<img src="${escapeHtml(userAvatar)}" alt="${escapeHtml(post.username)}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">`
            : `<i class="fas fa-user-circle"></i>`;
        
        postCard.innerHTML = `
            <div class="post-header">
                <div class="post-author">
                    <div class="post-avatar" style="width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--dark-bg); overflow: hidden; flex-shrink: 0;">
                        ${avatarHTML}
                    </div>
                    <div class="post-author-info">
                        <h4>${escapeHtml(post.username)}${badgesHTML}</h4>
                        <span class="category-badge category-${category}">
                            <i class="fas ${categoryIcons[category]}"></i> ${categoryNames[category]}
                        </span>
                    </div>
                </div>
                <div class="post-time">${timeAgo}</div>
            </div>
            <div class="post-content">${escapeHtml(post.content)}</div>
            ${category === 'anon' && !isPostOwner ? `
                <div class="secret-message-btn-container">
                    <button class="btn-secret-message" onclick="toggleSecretMessageForm('${post._id || post.id}')">
                        <i class="fas fa-lock"></i> Kirim Pesan Rahasia
                    </button>
                </div>
                <div id="secretMessageForm-${post._id || post.id}" class="secret-message-form" style="display: none;">
                    <div class="secret-form-header">
                        <h4><i class="fas fa-lock"></i> Kirim Pesan Rahasia ke ${escapeHtml(post.username)}</h4>
                    </div>
                    <div class="secret-form-body">
                        <textarea id="secretMessageText-${post._id || post.id}" placeholder="Tulis pesan rahasia Anda di sini..." rows="3"></textarea>
                    </div>
                    <div class="secret-form-footer">
                        <button class="btn btn-secondary btn-sm" onclick="toggleSecretMessageForm('${post._id || post.id}')">Batal</button>
                        <button class="btn btn-primary btn-sm" onclick="sendSecretMessageFromForm('${post._id || post.id}')">Kirim</button>
                    </div>
                </div>
            ` : ''}
            ${post.media && post.media.photo ? `<div class="post-media"><img src="${post.media.photo.startsWith('data:') ? post.media.photo : '/' + post.media.photo}" alt="Photo" onclick="openMediaModal('${post.media.photo.startsWith('data:') ? post.media.photo : '/' + post.media.photo}', 'image')" style="cursor: pointer;" title="Klik untuk memperbesar"></div>` : ''}
            ${post.media && post.media.video ? `<div class="post-media"><video src="${post.media.video.startsWith('data:') ? post.media.video : '/' + post.media.video}" controls style="cursor: pointer;" onclick="openMediaModal('${post.media.video.startsWith('data:') ? post.media.video : '/' + post.media.video}', 'video')" title="Klik untuk memperbesar"></video></div>` : ''}
            ${post.media && post.media.file ? `
                <div class="post-media post-file">
                    <a href="/${post.media.file}" target="_blank" class="file-download-link">
                        <i class="${getFileIconForPost(post.media.fileName || post.media.file)}"></i>
                        <span>${escapeHtml(post.media.fileName || 'Download File')}</span>
                        <i class="fas fa-download"></i>
                    </a>
                </div>
            ` : ''}
            ${post.media && post.media.audio ? `
                <div class="post-media">
                    <audio src="${post.media.audio.startsWith('data:') ? post.media.audio : (post.media.audio.startsWith('/') ? post.media.audio : '/' + post.media.audio)}" controls></audio>
                </div>
            ` : ''}
            <div class="post-footer">
                <div class="post-actions-btns">
                    <button class="action-btn ${isLiked ? 'liked' : ''}" onclick="toggleLike('${post._id}', this)">
                        <i class="fas fa-heart"></i> <span class="like-count">${likesCount}</span>
                    </button>
                    <button class="action-btn" onclick="toggleCommentSection('${post._id}')">
                        <i class="fas fa-comment"></i> <span class="comment-count">${post.comments ? post.comments.length : 0}</span>
                    </button>
                    ${isPostOwner ? `
                        <button class="action-btn btn-delete-post" onclick="deletePost('${post._id}')" title="Hapus Post (500 Koin)">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>
            </div>
            <div id="commentSection-${post._id}" class="comment-section" style="display: none;">
                <div class="comment-form">
                    <textarea id="commentInput-${post._id}" placeholder="Tulis komentar..." rows="2"></textarea>
                    <div class="comment-options">
                        <label class="comment-anon-option">
                            <input type="checkbox" id="commentAnon-${post._id}"> Anonymous
                        </label>
                        <button class="btn btn-primary btn-sm" onclick="addComment('${post._id}')">Kirim</button>
                    </div>
                </div>
                ${commentsHTML}
            </div>
        `;
        
        return postCard;
    } catch (error) {
        console.error('Error creating post card:', error);
        return null;
    }
}

// Update existing posts (for likes/comments count)
function updateExistingPosts(allPosts) {
    const feed = document.getElementById('postsFeed');
    if (!feed) return;
    
    allPosts.forEach(post => {
        const postId = (post._id || post.id || '').toString();
        const postCard = feed.querySelector(`[data-post-id="${postId}"]`);
        
        if (postCard) {
            // Update like count
            const likeCountEl = postCard.querySelector('.like-count');
            if (likeCountEl) {
                const likesCount = post.likes ? post.likes.length : 0;
                likeCountEl.textContent = likesCount;
            }
            
            // Update comment count
            const commentCountEl = postCard.querySelector('.comment-count');
            if (commentCountEl) {
                const commentsCount = post.comments ? post.comments.length : 0;
                commentCountEl.textContent = commentsCount;
            }
            
            // Update like button state
            const currentUserId = (currentUser.id || currentUser._id || '').toString();
            const isLiked = post.likes && post.likes.some(like => {
                const likeId = typeof like === 'object' ? (like._id || like.toString()) : like.toString();
                return likeId === currentUserId || likeId.toString() === currentUserId;
            });
            const likeBtn = postCard.querySelector('.action-btn');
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

// Show indicator for new posts
function showNewPostsIndicator() {
    const feed = document.getElementById('postsFeed');
    const existingIndicator = document.getElementById('newPostsIndicator');
    
    if (existingIndicator) {
        existingIndicator.remove();
    }
    
    const indicator = document.createElement('div');
    indicator.id = 'newPostsIndicator';
    indicator.className = 'new-posts-indicator';
    indicator.innerHTML = `
        <i class="fas fa-sync-alt"></i> 
        <span>Ada idFess baru! Halaman akan di-refresh...</span>
    `;
    
    feed.insertBefore(indicator, feed.firstChild);
    
    // Auto remove after 3 seconds
    setTimeout(() => {
        if (indicator.parentNode) {
            indicator.remove();
        }
    }, 3000);
}

async function toggleLike(postId, buttonElement) {
    try {
        const response = await postsAPI.toggleLike(postId);
        if (response.success) {
            const likeCountEl = buttonElement.querySelector('.like-count');
            likeCountEl.textContent = response.likesCount;
            
            if (response.isLiked) {
                buttonElement.classList.add('liked');
            } else {
                buttonElement.classList.remove('liked');
            }
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal like/unlike post!');
        } else {
            alert(error.message || 'Gagal like/unlike post!');
        }
    }
}

function toggleCommentSection(postId) {
    const commentSection = document.getElementById(`commentSection-${postId}`);
    if (commentSection.style.display === 'none') {
        commentSection.style.display = 'block';
    } else {
        commentSection.style.display = 'none';
    }
}

async function addComment(postId) {
    const commentInput = document.getElementById(`commentInput-${postId}`);
    const commentAnon = document.getElementById(`commentAnon-${postId}`);
    const content = commentInput.value.trim();
    
    if (!content) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Komentar tidak boleh kosong!');
        } else {
            alert('Komentar tidak boleh kosong!');
        }
        return;
    }
    
    try {
        const response = await postsAPI.addComment(postId, content, commentAnon.checked);
        if (response.success) {
            commentInput.value = '';
            commentAnon.checked = false;
            
            // Update comment count
            const commentCountEl = document.querySelector(`[data-post-id="${postId}"] .comment-count`);
            if (commentCountEl) {
                const currentCount = parseInt(commentCountEl.textContent) || 0;
                commentCountEl.textContent = currentCount + 1;
            }
            
            // Add comment to comments section if visible
            const commentSection = document.getElementById(`commentSection-${postId}`);
            if (commentSection && commentSection.style.display !== 'none') {
                let commentsSection = commentSection.querySelector('.comments-section');
                if (!commentsSection) {
                    // Create comments section if doesn't exist
                    commentsSection = document.createElement('div');
                    commentsSection.className = 'comments-section';
                    commentSection.appendChild(commentsSection);
                }
                
                const commentItem = document.createElement('div');
                commentItem.className = 'comment-item';
                commentItem.innerHTML = `
                    <div class="comment-author">
                        <strong>${escapeHtml(commentAnon.checked ? 'Anonymous' : currentUser.username)}</strong>
                        <span class="comment-time">Baru saja</span>
                    </div>
                    <div class="comment-content">${escapeHtml(content)}</div>
                `;
                
                commentsSection.appendChild(commentItem);
            }
            
            if (typeof showNotification === 'function') {
                showNotification('success', 'Komentar berhasil ditambahkan!');
            }
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal menambahkan komentar!');
        } else {
            alert(error.message || 'Gagal menambahkan komentar!');
        }
    }
}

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

// Toggle secret message form
function toggleSecretMessageForm(postId) {
    const form = document.getElementById(`secretMessageForm-${postId}`);
    if (!form) return;
    
    if (form.style.display === 'none') {
        form.style.display = 'block';
        // Focus on textarea
        setTimeout(() => {
            const textarea = document.getElementById(`secretMessageText-${postId}`);
            if (textarea) {
                textarea.focus();
            }
        }, 100);
    } else {
        form.style.display = 'none';
        // Clear textarea
        const textarea = document.getElementById(`secretMessageText-${postId}`);
        if (textarea) {
            textarea.value = '';
        }
    }
}

// Send secret message from form
async function sendSecretMessageFromForm(postId) {
    const textarea = document.getElementById(`secretMessageText-${postId}`);
    if (!textarea) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Input pesan tidak ditemukan!');
        } else {
            alert('Input pesan tidak ditemukan!');
        }
        return;
    }
    
    const message = textarea.value.trim();
    
    if (!message) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Pesan tidak boleh kosong!');
        } else {
            alert('Pesan tidak boleh kosong!');
        }
        textarea.focus();
        return;
    }
    
    const sendBtn = event.target;
    sendBtn.disabled = true;
    const originalText = sendBtn.textContent;
    sendBtn.textContent = 'Mengirim...';
    
    try {
        const response = await secretMessagesAPI.send(postId, message);
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('success', 'Pesan rahasia berhasil dikirim!');
            } else {
                alert('Pesan rahasia berhasil dikirim!');
            }
            // Hide form and clear textarea
            toggleSecretMessageForm(postId);
            // Update unread count
            await loadUnreadCount();
        } else {
            throw new Error(response.message || 'Gagal mengirim pesan rahasia!');
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengirim pesan rahasia!');
        } else {
            alert(error.message || 'Gagal mengirim pesan rahasia!');
        }
        sendBtn.disabled = false;
        sendBtn.textContent = originalText;
    }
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

async function deletePost(postId) {
    // Check if user has enough coins (500 coins required)
    const deleteCost = 500;
    
    if (currentUser.coins < deleteCost) {
        if (typeof showNotification === 'function') {
            showNotification('error', `Koin tidak cukup! Diperlukan ${deleteCost} koin untuk menghapus post.`);
        } else {
            alert(`Koin tidak cukup! Diperlukan ${deleteCost} koin untuk menghapus post.`);
        }
        return;
    }

    // Confirmation modal
    if (typeof showConfirmModal === 'function') {
        showConfirmModal(
            `Apakah Anda yakin ingin menghapus post ini? Biaya: ${deleteCost} koin`,
            async () => {
                try {
                    const response = await postsAPI.delete(postId);
                    
                    if (response.success) {
                        // Update current user coins
                        if (response.user) {
                            currentUser.coins = response.user.coins;
                            document.getElementById('userCoins').textContent = currentUser.coins;
                        }
                        
                        // Remove post from DOM
                        const postCard = document.querySelector(`[data-post-id="${postId}"]`);
                        if (postCard) {
                            postCard.style.transition = 'opacity 0.3s';
                            postCard.style.opacity = '0';
                            setTimeout(() => {
                                postCard.remove();
                            }, 300);
                        }
                        
                        // Show success notification with coin deduction info
                        if (typeof showNotification === 'function') {
                            const coinsDeducted = response.coinsDeducted || 500;
                            if (coinsDeducted > 0) {
                                showNotification('success', `Post berhasil dihapus! Koin terpotong: ${coinsDeducted} koin`);
                            } else {
                                showNotification('success', 'Post berhasil dihapus!');
                            }
                        } else {
                            const coinsDeducted = response.coinsDeducted || 500;
                            if (coinsDeducted > 0) {
                                alert(`Post berhasil dihapus! Koin terpotong: ${coinsDeducted} koin`);
                            } else {
                                alert('Post berhasil dihapus!');
                            }
                        }
                    } else {
                        throw new Error(response.message || 'Gagal menghapus post!');
                    }
                } catch (error) {
                    console.error('Error deleting post:', error);
                    if (typeof showNotification === 'function') {
                        showNotification('error', error.message || 'Gagal menghapus post!');
                    } else {
                        alert(error.message || 'Gagal menghapus post!');
                    }
                }
            },
            () => {
                // Cancel - do nothing
            }
        );
    } else {
        // Fallback to native confirm
        if (confirm(`Apakah Anda yakin ingin menghapus post ini? Biaya: ${deleteCost} koin`)) {
            try {
                const response = await postsAPI.delete(postId);
                
                if (response.success) {
                    if (response.user) {
                        currentUser.coins = response.user.coins;
                        document.getElementById('userCoins').textContent = currentUser.coins;
                    }
                    
                    const postCard = document.querySelector(`[data-post-id="${postId}"]`);
                    if (postCard) {
                        postCard.style.transition = 'opacity 0.3s';
                        postCard.style.opacity = '0';
                        setTimeout(() => {
                            postCard.remove();
                        }, 300);
                    }
                    
                    // Show success notification
                    const coinsDeducted = response.coinsDeducted || 500;
                    if (typeof showNotification === 'function') {
                        if (coinsDeducted > 0) {
                            showNotification('success', `Post berhasil dihapus! Koin terpotong: ${coinsDeducted} koin`);
                        } else {
                            showNotification('success', 'Post berhasil dihapus!');
                        }
                    } else {
                        if (coinsDeducted > 0) {
                            alert(`Post berhasil dihapus! Koin terpotong: ${coinsDeducted} koin`);
                        } else {
                            alert('Post berhasil dihapus!');
                        }
                    }
                } else {
                    alert(response.message || 'Gagal menghapus post!');
                }
            } catch (error) {
                console.error('Error deleting post:', error);
                alert(error.message || 'Gagal menghapus post!');
            }
        }
    }
}

// Open media modal for full size view
function openMediaModal(mediaUrl, mediaType) {
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.onclick = function(e) {
        if (e.target === modal) {
            modal.remove();
        }
    };
    
    if (mediaType === 'image') {
        modal.innerHTML = `
            <div class="modal-content modal-media">
                <button onclick="this.closest('.modal').remove()" class="modal-close"><i class="fas fa-times"></i></button>
                <img src="${escapeHtml(mediaUrl)}" alt="Full size" style="max-width: 90vw; max-height: 90vh; border-radius: 10px;">
            </div>
        `;
    } else if (mediaType === 'video') {
        modal.innerHTML = `
            <div class="modal-content modal-media">
                <button onclick="this.closest('.modal').remove()" class="modal-close"><i class="fas fa-times"></i></button>
                <video src="${escapeHtml(mediaUrl)}" controls autoplay style="max-width: 90vw; max-height: 90vh; border-radius: 10px;"></video>
            </div>
        `;
    }
    
    document.body.appendChild(modal);
}

function getFileIconForPost(fileName) {
    if (!fileName) return 'fas fa-file';
    const ext = fileName.split('.').pop().toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
        return 'fas fa-image';
    } else if (['mp4', 'avi', 'mov', 'wmv'].includes(ext)) {
        return 'fas fa-video';
    } else if (ext === 'pdf') {
        return 'fas fa-file-pdf';
    } else if (['doc', 'docx'].includes(ext)) {
        return 'fas fa-file-word';
    } else if (['xls', 'xlsx'].includes(ext)) {
        return 'fas fa-file-excel';
    } else {
        return 'fas fa-file';
    }
}
