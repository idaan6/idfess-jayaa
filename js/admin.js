// Admin Functions
document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAdmin();
    if (!auth) return;
    
    await loadUsers();
    await loadPosts();
    await loadSettings();
    
    // Close mobile menu when clicking outside
    document.addEventListener('click', function(event) {
        const sidebar = document.getElementById('adminSidebar');
        const toggle = document.getElementById('mobileMenuToggle');
        const isClickInsideSidebar = sidebar && sidebar.contains(event.target);
        const isClickOnToggle = toggle && toggle.contains(event.target);
        
        if (window.innerWidth <= 768 && sidebar && sidebar.classList.contains('active')) {
            if (!isClickInsideSidebar && !isClickOnToggle) {
                toggleMobileMenu();
            }
        }
    });
});

// Toggle mobile menu
function toggleMobileMenu() {
    const sidebar = document.getElementById('adminSidebar');
    const toggle = document.getElementById('mobileMenuToggle');
    const icon = document.getElementById('mobileMenuIcon');
    
    if (sidebar && toggle && icon) {
        sidebar.classList.toggle('active');
        toggle.classList.toggle('active');
        
        // Toggle icon between bars and times
        if (sidebar.classList.contains('active')) {
            icon.className = 'fas fa-times';
        } else {
            icon.className = 'fas fa-bars';
        }
    }
}

function showAdminSection(section) {
    // Hide all sections
    document.querySelectorAll('.admin-section').forEach(s => {
        s.classList.remove('active');
    });
    
    // Hide all menu items
    document.querySelectorAll('.menu-item').forEach(m => {
        m.classList.remove('active');
    });
    
    // Show selected section
    document.getElementById(section + 'Section').classList.add('active');
    
    // Activate selected menu item
    if (event && event.target) {
        event.target.classList.add('active');
    }
    
    // Close mobile menu after selection
    if (window.innerWidth <= 768) {
        const sidebar = document.getElementById('adminSidebar');
        const toggle = document.getElementById('mobileMenuToggle');
        const icon = document.getElementById('mobileMenuIcon');
        if (sidebar && sidebar.classList.contains('active')) {
            toggleMobileMenu();
        }
    }
    
    // Reload data if needed
    if (section === 'users') {
        loadUsers();
    } else if (section === 'posts') {
        loadPosts();
    } else if (section === 'payments') {
        loadPendingTransactions();
    } else if (section === 'chat') {
        loadChats();
    }
}

// Announcement Management
async function handleAnnouncementSubmit(event) {
    event.preventDefault();
    
    const text = document.getElementById('announcementText').value.trim();
    const color = document.getElementById('announcementColor').value;
    const isBanner = document.getElementById('announcementIsBanner') ? document.getElementById('announcementIsBanner').checked : false;
    
    if (!text) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Pesan announcement tidak boleh kosong!');
        } else {
            alert('Pesan announcement tidak boleh kosong!');
        }
        return;
    }
    
    try {
        const response = await announcementAPI.create(text, color, isBanner);
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('success', 'Announcement berhasil dipublish!');
            } else {
                alert('Announcement berhasil dipublish!');
            }
            document.getElementById('announcementText').value = '';
            if (document.getElementById('announcementIsBanner')) {
                document.getElementById('announcementIsBanner').checked = false;
            }
        } else {
            throw new Error(response.message || 'Gagal membuat announcement!');
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal membuat announcement!');
        } else {
            alert(error.message || 'Gagal membuat announcement!');
        }
    }
}

async function removeAnnouncement() {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Hapus announcement?');
        if (confirmed) {
            try {
                const response = await announcementAPI.delete();
                if (response.success) {
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Announcement berhasil dihapus!');
                    }
                }
            } catch (error) {
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal menghapus announcement!');
                }
            }
        }
    } else {
        if (confirm('Hapus announcement?')) {
            try {
                const response = await announcementAPI.delete();
                if (response.success) {
                    alert('Announcement berhasil dihapus!');
                }
            } catch (error) {
                alert(error.message || 'Gagal menghapus announcement!');
            }
        }
    }
}

// User Management
async function loadUsers() {
    try {
        const response = await adminAPI.getUsers();
        const list = document.getElementById('usersList');
        
        if (!response.success || !response.users) {
            list.innerHTML = '<p class="empty-state">Gagal memuat users</p>';
            return;
        }
        
        list.innerHTML = '';
        
        response.users.forEach(user => {
            const card = document.createElement('div');
            card.className = 'user-card';
            
            const statusBadge = user.status === 'active' ? 'Aktif' : 
                               user.status === 'banned' ? 'Banned' : 'Timeout';
            
            // Build badges display
            let badgesHTML = '';
            if (user.badges && user.badges.length > 0) {
                const badgeIcons = {
                    'verified': 'fa-check-circle',
                    'check': 'fa-check',
                    'cool': 'fa-fire',
                    'vip': 'fa-crown',
                    'premium': 'fa-star'
                };
                const badgeNames = {
                    'verified': 'Terverifikasi',
                    'check': 'Centang',
                    'cool': 'Keren',
                    'vip': 'VIP',
                    'premium': 'Premium'
                };
                badgesHTML = '<div class="user-badges-display" style="margin-top: 5px;">';
                user.badges.forEach(badge => {
                    if (badgeIcons[badge]) {
                        badgesHTML += `<span class="user-badge badge-${badge}" title="${badgeNames[badge]}" style="margin-right: 5px;">
                            <i class="fas ${badgeIcons[badge]}"></i> ${badgeNames[badge]}
                        </span>`;
                    }
                });
                badgesHTML += '</div>';
            }
            
            card.innerHTML = `
                <div class="user-info">
                    <h4>${escapeHtml(user.username)}</h4>
                    <p>${escapeHtml(user.email)} • ${statusBadge} • ${user.coins} Koin</p>
                    ${badgesHTML}
                </div>
                <div class="user-actions">
                    <button class="btn-action btn-coins" onclick="openGiveCoinsModal('${user._id}', '${escapeHtml(user.username)}')" title="Berikan Koin">
                        <i class="fas fa-coins"></i> Berikan Koin
                    </button>
                    <button class="btn-action btn-badge" onclick="openBadgeModal('${user._id}', '${escapeHtml(user.username)}', ${JSON.stringify(user.badges || []).replace(/"/g, '&quot;')})">
                        <i class="fas fa-award"></i> Badge
                    </button>
                    ${user.status === 'banned' ? 
                        `<button class="btn-action btn-unban" onclick="unbanUser('${user._id}')">Unban</button>` :
                        `<button class="btn-action btn-ban" onclick="banUser('${user._id}')">Ban</button>`
                    }
                    <button class="btn-action btn-timeout" onclick="timeoutUser('${user._id}')">Timeout</button>
                </div>
            `;
            
            list.appendChild(card);
        });
    } catch (error) {
        console.error('Error loading users:', error);
        document.getElementById('usersList').innerHTML = '<p class="empty-state">Gagal memuat users</p>';
    }
}

function searchUsers() {
    const searchTerm = document.getElementById('userSearch').value.toLowerCase();
    const cards = document.querySelectorAll('.user-card');
    
    cards.forEach(card => {
        const text = card.textContent.toLowerCase();
        card.style.display = text.includes(searchTerm) ? 'flex' : 'none';
    });
}

async function banUser(userId) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Ban user ini?');
        if (confirmed) {
            try {
                const response = await usersAPI.update(userId, { status: 'banned' });
                if (response.success) {
                    await loadUsers();
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'User berhasil di-banned!');
                    }
                }
            } catch (error) {
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal ban user!');
                }
            }
        }
    } else {
        if (confirm('Ban user ini?')) {
            try {
                const response = await usersAPI.update(userId, { status: 'banned' });
                if (response.success) {
                    await loadUsers();
                    alert('User berhasil di-banned!');
                }
            } catch (error) {
                alert(error.message || 'Gagal ban user!');
            }
        }
    }
}

async function unbanUser(userId) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Unban user ini?');
        if (confirmed) {
            try {
                const response = await usersAPI.update(userId, { status: 'active' });
                if (response.success) {
                    await loadUsers();
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'User berhasil di-unban!');
                    }
                }
            } catch (error) {
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal unban user!');
                }
            }
        }
    } else {
        if (confirm('Unban user ini?')) {
            try {
                const response = await usersAPI.update(userId, { status: 'active' });
                if (response.success) {
                    await loadUsers();
                    alert('User berhasil di-unban!');
                }
            } catch (error) {
                alert(error.message || 'Gagal unban user!');
            }
        }
    }
}

async function timeoutUser(userId) {
    // Use prompt for now, but show notification after
    const hours = prompt('Timeout berapa jam?', '24');
    if (hours && !isNaN(hours) && hours > 0) {
        const timeoutUntil = new Date();
        timeoutUntil.setHours(timeoutUntil.getHours() + parseInt(hours));
        
        try {
            const response = await usersAPI.update(userId, {
                status: 'timeout',
                timeoutUntil: timeoutUntil.toISOString()
            });
            if (response.success) {
                await loadUsers();
                if (typeof showNotification === 'function') {
                    showNotification('success', `User di-timeout hingga ${timeoutUntil.toLocaleString('id-ID')}`);
                } else {
                    alert(`User di-timeout hingga ${timeoutUntil.toLocaleString('id-ID')}`);
                }
            }
        } catch (error) {
            if (typeof showNotification === 'function') {
                showNotification('error', error.message || 'Gagal timeout user!');
            } else {
                alert(error.message || 'Gagal timeout user!');
            }
        }
    }
}

// Post Management
async function loadPosts() {
    try {
        const response = await adminAPI.getPosts();
        const list = document.getElementById('adminPostsList');
        
        if (!response.success || !response.posts || response.posts.length === 0) {
            list.innerHTML = '<p class="empty-state">Belum ada post</p>';
            return;
        }
        
        list.innerHTML = '';
        
        response.posts.forEach(post => {
            const card = document.createElement('div');
            card.className = 'post-admin-card';
            
            const date = new Date(post.createdAt);
            const username = post.username || (post.userId && post.userId.username) || 'Unknown';
            
            card.innerHTML = `
                <div class="post-admin-info">
                    <h4>${escapeHtml(username)}</h4>
                    <p>${escapeHtml(post.content.substring(0, 100))}${post.content.length > 100 ? '...' : ''}</p>
                    <p style="color: var(--text-secondary); font-size: 12px; margin-top: 5px;">
                        ${date.toLocaleString('id-ID')}
                    </p>
                </div>
                <div class="post-admin-actions">
                    <button class="btn-action btn-delete" onclick="deletePost('${post._id}')">Hapus</button>
                </div>
            `;
            
            list.appendChild(card);
        });
    } catch (error) {
        console.error('Error loading posts:', error);
        document.getElementById('adminPostsList').innerHTML = '<p class="empty-state">Gagal memuat posts</p>';
    }
}

async function deletePost(postId) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Hapus post ini?');
        if (confirmed) {
            try {
                const response = await postsAPI.delete(postId);
                if (response.success) {
                    await loadPosts();
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Post berhasil dihapus!');
                    }
                }
            } catch (error) {
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal menghapus post!');
                }
            }
        }
    } else {
        if (confirm('Hapus post ini?')) {
            try {
                const response = await postsAPI.delete(postId);
                if (response.success) {
                    await loadPosts();
                    alert('Post berhasil dihapus!');
                }
            } catch (error) {
                alert(error.message || 'Gagal menghapus post!');
            }
        }
    }
}

// Give Coins Management
function openGiveCoinsModal(userId, username) {
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.style.zIndex = '10000';
    
    modal.innerHTML = `
        <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 500px;">
            <div class="modal-header">
                <h3><i class="fas fa-coins"></i> Berikan Koin: ${escapeHtml(username)}</h3>
                <button type="button" class="modal-close" onclick="this.closest('.modal').remove()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="modal-body">
                <div class="form-group">
                    <label>Jumlah Koin</label>
                    <input type="number" id="giveCoinsAmount" min="1" value="100" required style="width: 100%; padding: 10px; border: 1px solid var(--border-color); border-radius: 5px; background: var(--bg-secondary); color: var(--text-primary);">
                </div>
                <div class="form-group">
                    <label>Catatan (Opsional)</label>
                    <textarea id="giveCoinsNote" rows="3" placeholder="Contoh: Bonus event, hadiah, dll..." style="width: 100%; padding: 10px; border: 1px solid var(--border-color); border-radius: 5px; background: var(--bg-secondary); color: var(--text-primary); resize: vertical;"></textarea>
                </div>
            </div>
            <div class="modal-footer" style="display: flex; gap: 10px; justify-content: flex-end; padding: 15px; border-top: 1px solid var(--border-color);">
                <button type="button" class="btn btn-secondary" onclick="this.closest('.modal').remove()">Batal</button>
                <button type="button" class="btn btn-primary" onclick="giveCoinsToUser('${userId}', '${escapeHtml(username)}')">
                    <i class="fas fa-coins"></i> Berikan Koin
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Close on background click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    // Focus on amount input
    setTimeout(() => {
        const amountInput = document.getElementById('giveCoinsAmount');
        if (amountInput) {
            amountInput.focus();
            amountInput.select();
        }
    }, 100);
}

async function giveCoinsToUser(userId, username) {
    const amountInput = document.getElementById('giveCoinsAmount');
    const noteInput = document.getElementById('giveCoinsNote');
    
    if (!amountInput) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Modal tidak ditemukan!');
        }
        return;
    }
    
    const amount = parseInt(amountInput.value);
    const note = noteInput ? noteInput.value.trim() : '';
    
    if (!amount || amount <= 0) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Jumlah koin harus lebih dari 0!');
        } else {
            alert('Jumlah koin harus lebih dari 0!');
        }
        amountInput.focus();
        return;
    }
    
    // Confirm before giving coins
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal(`Berikan ${amount} koin ke ${username}?`);
        if (!confirmed) {
            return;
        }
    } else {
        if (!confirm(`Berikan ${amount} koin ke ${username}?`)) {
            return;
        }
    }
    
    try {
        const response = await adminAPI.giveCoins(userId, amount, note);
        if (response.success) {
            // Close modal
            const modal = document.querySelector('.modal.active');
            if (modal) {
                modal.remove();
            }
            
            // Reload users list
            await loadUsers();
            
            if (typeof showNotification === 'function') {
                showNotification('success', response.message || `Berhasil memberikan ${amount} koin ke ${username}!`);
            } else {
                alert(response.message || `Berhasil memberikan ${amount} koin ke ${username}!`);
            }
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal memberikan koin!');
        } else {
            alert(error.message || 'Gagal memberikan koin!');
        }
    }
}

// Badge Management
function openBadgeModal(userId, username, currentBadges) {
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.style.zIndex = '10000';
    
    const badgeOptions = [
        { value: 'verified', label: 'Terverifikasi', icon: 'fa-check-circle', color: '#1DA1F2' },
        { value: 'check', label: 'Centang', icon: 'fa-check', color: '#00C851' },
        { value: 'cool', label: 'Keren', icon: 'fa-fire', color: '#FF6B35' },
        { value: 'vip', label: 'VIP', icon: 'fa-crown', color: '#FFD700' },
        { value: 'premium', label: 'Premium', icon: 'fa-star', color: '#9B59B6' }
    ];
    
    let checkboxesHTML = '';
    badgeOptions.forEach(badge => {
        const isChecked = currentBadges.includes(badge.value);
        checkboxesHTML += `
            <label class="badge-option" style="display: flex; align-items: center; padding: 10px; margin: 5px 0; border: 1px solid var(--border-color); border-radius: 5px; cursor: pointer;">
                <input type="checkbox" value="${badge.value}" ${isChecked ? 'checked' : ''} style="margin-right: 10px;">
                <i class="fas ${badge.icon}" style="color: ${badge.color}; margin-right: 8px;"></i>
                <span>${badge.label}</span>
            </label>
        `;
    });
    
    modal.innerHTML = `
        <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 500px;">
            <div class="modal-header">
                <h3><i class="fas fa-award"></i> Kelola Badge: ${escapeHtml(username)}</h3>
                <button type="button" class="modal-close" onclick="this.closest('.modal').remove()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="modal-body">
                <div class="badge-selection">
                    ${checkboxesHTML}
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" onclick="this.closest('.modal').remove()">Batal</button>
                <button type="button" class="btn btn-primary" onclick="saveUserBadges('${userId}')">Simpan</button>
            </div>
        </div>
    `;
    
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    document.body.appendChild(modal);
    
    // Store modal for save function
    window.currentBadgeModal = modal;
    window.currentBadgeUserId = userId;
}

async function saveUserBadges(userId) {
    try {
        const checkboxes = window.currentBadgeModal.querySelectorAll('input[type="checkbox"]:checked');
        const selectedBadges = Array.from(checkboxes).map(cb => cb.value);
        
        const response = await adminAPI.updateUserBadges(userId, selectedBadges);
        
        if (response.success) {
            if (window.currentBadgeModal) {
                window.currentBadgeModal.remove();
            }
            if (typeof showNotification === 'function') {
                showNotification('success', 'Badge berhasil diperbarui!');
            } else {
                alert('Badge berhasil diperbarui!');
            }
            await loadUsers();
        }
    } catch (error) {
        console.error('Error saving badges:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal menyimpan badge!');
        } else {
            alert(error.message || 'Gagal menyimpan badge!');
        }
    }
}

// Chat Management
let currentChatTab = 'queue';

function showChatTab(tab) {
    currentChatTab = tab;
    
    // Update tab buttons
    document.querySelectorAll('.chat-tab').forEach(btn => btn.classList.remove('active'));
    if (tab === 'queue') {
        document.getElementById('queueTab').classList.add('active');
    } else {
        document.getElementById('activeTab').classList.add('active');
    }
    
    // Reload chats
    loadChats();
}

async function loadChats() {
    try {
        const list = document.getElementById('chatList');
        
        if (currentChatTab === 'queue') {
            // Load queue
            const response = await adminAPI.getChatQueue();
            
            if (!response.success || !response.queue) {
                list.innerHTML = '<p class="empty-state">Gagal memuat antrian</p>';
                return;
            }
            
            // Update queue count
            const queueCount = document.getElementById('queueCount');
            if (queueCount) {
                queueCount.textContent = response.queue.length;
            }
            
            if (response.queue.length === 0) {
                list.innerHTML = '<p class="empty-state">Tidak ada chat dalam antrian</p>';
                return;
            }
            
            list.innerHTML = '';
            
            response.queue.forEach((chat, index) => {
                const user = chat.userId || { username: chat.username, email: '' };
                const date = new Date(chat.createdAt);
                
                const card = document.createElement('div');
                card.className = 'user-card';
                
                card.innerHTML = `
                    <div class="user-info">
                        <h4>
                            ${escapeHtml(user.username || 'Unknown')}
                            <span style="background: var(--warning-color); color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px; margin-left: 10px;">
                                Antrian #${index + 1}
                            </span>
                        </h4>
                        <p>${escapeHtml(user.email || '')} • ${date.toLocaleString('id-ID')}</p>
                        <p style="color: var(--text-secondary); font-size: 13px; margin-top: 5px;">
                            ${escapeHtml(chat.message.substring(0, 50))}${chat.message.length > 50 ? '...' : ''}
                        </p>
                        <p style="color: var(--text-secondary); font-size: 12px; margin-top: 5px;">
                            <i class="fas fa-envelope"></i> ${chat.messageCount || 1} pesan
                        </p>
                    </div>
                    <div class="user-actions">
                        <button class="btn-action btn-accept" onclick="acceptChat('${chat._id}', '${escapeHtml(user.username)}')" style="background: var(--success-color); color: white;">
                            <i class="fas fa-check"></i> Terima
                        </button>
                        <button class="btn-action" onclick="openChatModal('${user._id || chat.userId}', ${JSON.stringify(user).replace(/"/g, '&quot;')}, [${JSON.stringify(chat).replace(/"/g, '&quot;')}])" style="background: var(--primary-color); color: white; margin-left: 5px;">
                            <i class="fas fa-eye"></i> Lihat
                        </button>
                    </div>
                `;
                
                list.appendChild(card);
            });
        } else {
            // Load active chats
            const response = await adminAPI.getActiveChats();
            
            if (!response.success || !response.active) {
                list.innerHTML = '<p class="empty-state">Gagal memuat chat aktif</p>';
                return;
            }
            
            // Update active count
            const activeCount = document.getElementById('activeCount');
            if (activeCount) {
                activeCount.textContent = response.active.length;
            }
            
            if (response.active.length === 0) {
                list.innerHTML = '<p class="empty-state">Tidak ada chat aktif</p>';
                return;
            }
            
            list.innerHTML = '';
            
            response.active.forEach(chat => {
                const user = chat.userId || { username: chat.username, email: '' };
                const date = new Date(chat.acceptedAt || chat.createdAt);
                const acceptedBy = chat.acceptedBy || { username: 'Admin' };
                
                const card = document.createElement('div');
                card.className = 'user-card';
                
                card.innerHTML = `
                    <div class="user-info">
                        <h4>
                            ${escapeHtml(user.username || 'Unknown')}
                            <span style="background: var(--success-color); color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px; margin-left: 10px;">
                                Aktif
                            </span>
                        </h4>
                        <p>${escapeHtml(user.email || '')} • Diterima: ${date.toLocaleString('id-ID')}</p>
                        <p style="color: var(--text-secondary); font-size: 12px; margin-top: 5px;">
                            <i class="fas fa-user-shield"></i> Diterima oleh: ${escapeHtml(acceptedBy.username || 'Admin')}
                        </p>
                    </div>
                    <div class="user-actions">
                        <button class="btn-action" onclick="openChatModal('${user._id || chat.userId}', ${JSON.stringify(user).replace(/"/g, '&quot;')}, [${JSON.stringify(chat).replace(/"/g, '&quot;')}])" style="background: var(--primary-color); color: white;">
                            <i class="fas fa-comments"></i> Buka Chat
                        </button>
                        <button class="btn-action btn-end" onclick="endChat('${chat._id}', '${escapeHtml(user.username)}')" style="background: var(--danger-color); color: white; margin-left: 5px;">
                            <i class="fas fa-times"></i> Akhiri
                        </button>
                    </div>
                `;
                
                list.appendChild(card);
            });
        }
    } catch (error) {
        console.error('Error loading chats:', error);
        document.getElementById('chatList').innerHTML = '<p class="empty-state">Gagal memuat chat</p>';
    }
}

async function acceptChat(chatId, username) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal(`Terima chat dari ${username}?`);
        if (!confirmed) return;
    } else {
        if (!confirm(`Terima chat dari ${username}?`)) return;
    }
    
    try {
        const response = await adminAPI.acceptChat(chatId);
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('success', 'Chat berhasil diterima!');
            }
            await loadChats();
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal menerima chat!');
        }
    }
}

async function endChat(chatId, username) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal(`Akhiri chat dengan ${username}?`);
        if (!confirmed) return;
    } else {
        if (!confirm(`Akhiri chat dengan ${username}?`)) return;
    }
    
    try {
        const response = await adminAPI.endChat(chatId);
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('success', 'Chat berhasil diakhiri!');
            }
            await loadChats();
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengakhiri chat!');
        }
    }
}

async function openChatModal(userId, user, chats) {
    // If chats is not an array, fetch from API
    let chatMessages = chats;
    if (!Array.isArray(chats)) {
        try {
            const response = await adminAPI.getChatsByUser(userId);
            if (response.success) {
                chatMessages = response.chats;
            }
        } catch (error) {
            console.error('Error fetching chat messages:', error);
            chatMessages = [];
        }
    }
    
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.style.zIndex = '10000';
    
    // Sort chats by date (oldest first)
    const sortedChats = Array.isArray(chatMessages) ? [...chatMessages].sort((a, b) => 
        new Date(a.createdAt) - new Date(b.createdAt)
    ) : [];
    
    let messagesHTML = '';
    sortedChats.forEach(chat => {
        const date = new Date(chat.createdAt);
        const timeStr = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const isUser = chat.direction === 'user_to_admin';
        
        messagesHTML += `
            <div style="display: flex; flex-direction: column; margin-bottom: 15px; align-items: ${isUser ? 'flex-end' : 'flex-start'};">
                <div style="
                    max-width: 70%;
                    padding: 12px 16px;
                    border-radius: 15px;
                    background: ${isUser ? 'linear-gradient(135deg, var(--primary-color), var(--secondary-color))' : 'var(--dark-bg)'};
                    color: ${isUser ? 'white' : 'var(--text-primary)'};
                    border-bottom-${isUser ? 'right' : 'left'}-radius: 5px;
                ">
                    ${escapeHtml(chat.message)}
                </div>
                <div style="font-size: 11px; color: var(--text-secondary); margin-top: 5px; padding: 0 5px;">
                    ${isUser ? 'User' : 'Admin'} • ${timeStr}
                </div>
            </div>
        `;
    });
    
    modal.innerHTML = `
        <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 600px; max-height: 80vh; display: flex; flex-direction: column;">
            <div class="modal-header" style="border-bottom: 1px solid var(--border-color); padding-bottom: 15px; margin-bottom: 15px;">
                <h3><i class="fas fa-comments"></i> Chat dengan ${escapeHtml(user.username || 'User')}</h3>
                <button type="button" class="modal-close" onclick="this.closest('.modal').remove()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div style="flex: 1; overflow-y: auto; padding: 15px; max-height: 400px; margin-bottom: 15px;">
                ${messagesHTML || '<p style="text-align: center; color: var(--text-secondary);">Belum ada pesan</p>'}
            </div>
            <div style="border-top: 1px solid var(--border-color); padding-top: 15px;">
                <p style="color: var(--text-secondary); font-size: 13px; margin: 0;">
                    <i class="fas fa-info-circle"></i> 
                    Balas pesan user melalui Telegram bot untuk mengirim balasan ke website.
                </p>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Close on background click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    });
}

// Payment Proof Management
async function loadPendingTransactions() {
    try {
        const response = await adminAPI.getPendingTransactions();
        const list = document.getElementById('paymentsList');
        
        if (!response.success || !response.transactions) {
            list.innerHTML = '<p class="empty-state">Gagal memuat transaksi</p>';
            return;
        }
        
        if (response.transactions.length === 0) {
            list.innerHTML = '<p class="empty-state">Tidak ada transaksi pending</p>';
            return;
        }
        
        list.innerHTML = '';
        
        response.transactions.forEach(transaction => {
            const card = document.createElement('div');
            card.className = 'payment-card';
            
            const date = new Date(transaction.createdAt);
            const user = transaction.userId || {};
            const hasProof = transaction.paymentProof && transaction.paymentProof.trim() !== '';
            
            card.innerHTML = `
                <div class="payment-info">
                    <h4>${escapeHtml(user.username || 'Unknown')}</h4>
                    <p><strong>Jumlah:</strong> ${transaction.amount} Koin</p>
                    <p><strong>Harga:</strong> Rp ${transaction.price.toLocaleString('id-ID')}</p>
                    <p><strong>Metode:</strong> ${transaction.method || '-'}</p>
                    <p><strong>Tanggal:</strong> ${date.toLocaleString('id-ID')}</p>
                    ${transaction.paymentNote ? `<p><strong>Catatan:</strong> ${escapeHtml(transaction.paymentNote)}</p>` : ''}
                    ${hasProof ? `
                        <div class="payment-proof-preview" style="margin-top: 10px;">
                            <p><strong>Bukti Pembayaran:</strong></p>
                            <img src="${transaction.paymentProof}" alt="Bukti Pembayaran" 
                                 onclick="openImageModal('${transaction.paymentProof}')" 
                                 style="max-width: 200px; max-height: 200px; cursor: pointer; border: 1px solid var(--border-color); border-radius: 5px; margin-top: 5px;">
                        </div>
                    ` : '<p style="color: var(--text-secondary);"><i class="fas fa-exclamation-circle"></i> Belum ada bukti pembayaran</p>'}
                </div>
                <div class="payment-actions">
                    <button class="btn-action btn-confirm" onclick="confirmTransaction('${transaction._id}')">
                        <i class="fas fa-check"></i> Konfirmasi
                    </button>
                    <button class="btn-action btn-cancel" onclick="cancelTransaction('${transaction._id}')">
                        <i class="fas fa-times"></i> Tolak
                    </button>
                </div>
            `;
            
            list.appendChild(card);
        });
    } catch (error) {
        console.error('Error loading pending transactions:', error);
        document.getElementById('paymentsList').innerHTML = '<p class="empty-state">Gagal memuat transaksi</p>';
    }
}

function openImageModal(imageSrc) {
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.style.zIndex = '10001';
    modal.style.background = 'rgba(0, 0, 0, 0.9)';
    
    modal.innerHTML = `
        <div class="modal-content" onclick="event.stopPropagation()" style="max-width: 90%; max-height: 90%; background: transparent; box-shadow: none;">
            <button type="button" class="modal-close" onclick="this.closest('.modal').remove()" style="position: absolute; top: 10px; right: 10px; z-index: 10002;">
                <i class="fas fa-times"></i>
            </button>
            <img src="${imageSrc}" alt="Bukti Pembayaran" style="max-width: 100%; max-height: 100%; border-radius: 10px;">
        </div>
    `;
    
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    document.body.appendChild(modal);
}

async function confirmTransaction(transactionId) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Konfirmasi pembayaran ini? Koin akan ditambahkan ke akun user.');
        if (confirmed) {
            try {
                const response = await transactionsAPI.adminConfirmPayment(transactionId);
                if (response.success) {
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Pembayaran berhasil dikonfirmasi!');
                    }
                    await loadPendingTransactions();
                } else {
                    throw new Error(response.message || 'Gagal mengonfirmasi pembayaran!');
                }
            } catch (error) {
                console.error('Error confirming transaction:', error);
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal mengonfirmasi pembayaran!');
                } else {
                    alert(error.message || 'Gagal mengonfirmasi pembayaran!');
                }
            }
        }
    } else {
        if (confirm('Konfirmasi pembayaran ini? Koin akan ditambahkan ke akun user.')) {
            try {
                const response = await transactionsAPI.adminConfirmPayment(transactionId);
                if (response.success) {
                    alert('Pembayaran berhasil dikonfirmasi!');
                    await loadPendingTransactions();
                } else {
                    throw new Error(response.message || 'Gagal mengonfirmasi pembayaran!');
                }
            } catch (error) {
                console.error('Error confirming transaction:', error);
                alert(error.message || 'Gagal mengonfirmasi pembayaran!');
            }
        }
    }
}

async function cancelTransaction(transactionId) {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal('Tolak pembayaran ini? Transaksi akan dibatalkan.');
        if (confirmed) {
            try {
                const response = await transactionsAPI.cancelTransaction(transactionId);
                
                if (response.success) {
                    if (typeof showNotification === 'function') {
                        showNotification('success', 'Transaksi berhasil dibatalkan!');
                    }
                    await loadPendingTransactions();
                } else {
                    throw new Error(response.message || 'Gagal membatalkan transaksi!');
                }
            } catch (error) {
                console.error('Error cancelling transaction:', error);
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal membatalkan transaksi!');
                } else {
                    alert(error.message || 'Gagal membatalkan transaksi!');
                }
            }
        }
    } else {
        if (confirm('Tolak pembayaran ini? Transaksi akan dibatalkan.')) {
            try {
                const response = await transactionsAPI.cancelTransaction(transactionId);
                
                if (response.success) {
                    alert('Transaksi berhasil dibatalkan!');
                    await loadPendingTransactions();
                } else {
                    throw new Error(response.message || 'Gagal membatalkan transaksi!');
                }
            } catch (error) {
                console.error('Error cancelling transaction:', error);
                alert(error.message || 'Gagal membatalkan transaksi!');
            }
        }
    }
}

// Settings Management
async function loadSettings() {
    try {
        const response = await settingsAPI.get();
        if (response.success && response.settings) {
            if (document.getElementById('postCost')) {
                document.getElementById('postCost').value = response.settings.postCost || 10;
            }
            if (document.getElementById('welcomeCoins')) {
                document.getElementById('welcomeCoins').value = response.settings.welcomeCoins || 50;
            }
        }
    } catch (error) {
        console.error('Error loading settings:', error);
    }
}

async function saveSettings() {
    const postCost = parseInt(document.getElementById('postCost').value);
    const welcomeCoins = parseInt(document.getElementById('welcomeCoins').value);
    
    if (isNaN(postCost) || postCost < 1) {
        alert('Biaya post harus minimal 1 koin!');
        return;
    }
    
    if (isNaN(welcomeCoins) || welcomeCoins < 0) {
        alert('Koin gratis harus 0 atau lebih!');
        return;
    }
    
    try {
        const response = await settingsAPI.update(postCost, welcomeCoins);
        if (response.success) {
            alert('Settings berhasil disimpan!');
        }
    } catch (error) {
        alert(error.message || 'Gagal menyimpan settings!');
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
