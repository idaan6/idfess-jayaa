// Profile Functions
document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAuth();
    if (!auth) return;
    
    // Update user info in nav
    document.getElementById('navUsername').textContent = currentUser.username;
    document.getElementById('userCoins').textContent = currentUser.coins;
    
    // Reload current user to get latest data including avatar
    try {
        const userResponse = await authAPI.getCurrentUser();
        if (userResponse.success) {
            currentUser = userResponse.user;
        }
    } catch (error) {
        console.error('Error getting current user:', error);
    }
    
    // Load profile data
    await loadProfile(currentUser);
    // Use _id or id for transactions
    const userId = currentUser._id || currentUser.id;
    await loadTransactions(userId);
    
    // Load unread count
    await loadUnreadCount();
    
    // Refresh unread count every 30 seconds
    setInterval(loadUnreadCount, 30000);
    
    // Show admin section if admin
    if (currentUser.isAdmin) {
        document.getElementById('adminSection').style.display = 'block';
    }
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

async function loadProfile(user) {
    document.getElementById('profileUsername').textContent = user.username;
    document.getElementById('profileEmail').textContent = user.email;
    document.getElementById('profileCoins').textContent = user.coins;
    
    // Load avatar
    updateAvatarDisplay(user.avatar);
    
    // Count user posts
    try {
        const postsResponse = await postsAPI.getAll();
        if (postsResponse.success && postsResponse.posts && Array.isArray(postsResponse.posts)) {
            // Get user ID in all possible formats
            const userId = (user._id || user.id || '').toString();
            
            if (!userId) {
                console.error('User ID not found');
                document.getElementById('profilePosts').textContent = '0';
                return;
            }
            
            // Filter posts by user ID
            const userPosts = postsResponse.posts.filter(p => {
                if (!p || !p.userId) return false;
                
                let postUserId = null;
                
                // Handle populated userId (object with _id)
                if (typeof p.userId === 'object' && p.userId !== null) {
                    // Try multiple ways to get the ID
                    postUserId = (p.userId._id || p.userId.id || p.userId.toString() || '').toString();
                } else {
                    // Handle userId as string/ObjectId
                    postUserId = (p.userId || '').toString();
                }
                
                // Normalize both IDs for comparison
                const normalizedPostUserId = postUserId.trim();
                const normalizedUserId = userId.trim();
                
                const isMatch = normalizedPostUserId === normalizedUserId && normalizedPostUserId !== '';
                
                return isMatch;
            });
            
            const postsCount = userPosts.length;
            document.getElementById('profilePosts').textContent = postsCount;
            
            // Debug log
            console.log('User posts count:', postsCount, 'User ID:', userId, 'Total posts:', postsResponse.posts.length);
        } else {
            document.getElementById('profilePosts').textContent = '0';
        }
    } catch (error) {
        console.error('Error loading posts:', error);
        document.getElementById('profilePosts').textContent = '0';
    }
    
    // Info section
    document.getElementById('infoUsername').textContent = user.username;
    document.getElementById('infoEmail').textContent = user.email;
    
    // Status badge
    const statusBadge = document.getElementById('infoStatus');
    statusBadge.textContent = user.status === 'active' ? 'Aktif' : 
                              user.status === 'banned' ? 'Banned' : 'Timeout';
    statusBadge.className = 'status-badge ' + user.status;
}

async function loadTransactions(userId) {
    try {
        const response = await transactionsAPI.getByUserId(userId);
        const list = document.getElementById('transactionList');
        
        if (!response.success || !response.transactions || response.transactions.length === 0) {
            list.innerHTML = '<p class="empty-state">Belum ada transaksi</p>';
            return;
        }
        
        list.innerHTML = '';
        
        response.transactions.forEach(transaction => {
            const item = document.createElement('div');
            item.className = 'transaction-item';
            
            const date = new Date(transaction.createdAt);
            const amountSign = transaction.amount > 0 ? '+' : '';
            
            item.innerHTML = `
                <div>
                    <strong>${transaction.description}</strong>
                    <p style="color: var(--text-secondary); font-size: 14px; margin-top: 5px;">
                        ${date.toLocaleString('id-ID')}
                        ${transaction.method ? ` • ${transaction.method}` : ''}
                    </p>
                </div>
                <div style="color: ${transaction.amount > 0 ? 'var(--success-color)' : 'var(--danger-color)'}; font-weight: bold;">
                    ${amountSign}${transaction.amount} Koin
                </div>
            `;
            
            list.appendChild(item);
        });
    } catch (error) {
        console.error('Error loading transactions:', error);
        document.getElementById('transactionList').innerHTML = '<p class="empty-state">Gagal memuat transaksi</p>';
    }
}

async function handleTransferCoins() {
    const toUsername = document.getElementById('transferUsername').value.trim();
    const amount = parseInt(document.getElementById('transferAmount').value);
    const note = document.getElementById('transferNote').value.trim();
    const transferBtn = event.target;

    // Validation
    if (!toUsername) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Username penerima harus diisi!');
        } else {
            alert('Username penerima harus diisi!');
        }
        return;
    }

    if (!amount || amount <= 0) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Jumlah koin harus lebih dari 0!');
        } else {
            alert('Jumlah koin harus lebih dari 0!');
        }
        return;
    }

    if (amount > currentUser.coins) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Koin tidak cukup!');
        } else {
            alert('Koin tidak cukup!');
        }
        return;
    }

    // Confirmation
    if (typeof showConfirmModal === 'function') {
        showConfirmModal(
            `Apakah Anda yakin ingin transfer ${amount} koin ke ${toUsername}?`,
            async () => {
                try {
                    // Disable button
                    transferBtn.disabled = true;
                    transferBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';

                    const response = await usersAPI.transferCoins(toUsername, amount, note);

                    if (response.success) {
                        // Update current user
                        currentUser.coins = response.user.coins;
                        document.getElementById('userCoins').textContent = currentUser.coins;
                        document.getElementById('profileCoins').textContent = currentUser.coins;

                        // Clear form
                        document.getElementById('transferUsername').value = '';
                        document.getElementById('transferAmount').value = '';
                        document.getElementById('transferNote').value = '';

                        // Reload transactions
                        const userId = currentUser._id || currentUser.id;
                        await loadTransactions(userId);

                        if (typeof showNotification === 'function') {
                            showNotification('success', response.message || 'Transfer koin berhasil!');
                        } else {
                            alert(response.message || 'Transfer koin berhasil!');
                        }
                    } else {
                        throw new Error(response.message || 'Gagal transfer koin!');
                    }
                } catch (error) {
                    console.error('Error transferring coins:', error);
                    if (typeof showNotification === 'function') {
                        showNotification('error', error.message || 'Gagal transfer koin!');
                    } else {
                        alert(error.message || 'Gagal transfer koin!');
                    }
                } finally {
                    // Re-enable button
                    transferBtn.disabled = false;
                    transferBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Transfer Koin';
                }
            },
            () => {
                // Cancel - do nothing
            }
        );
    } else {
        // Fallback to native confirm
        if (confirm(`Apakah Anda yakin ingin transfer ${amount} koin ke ${toUsername}?`)) {
            try {
                transferBtn.disabled = true;
                transferBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';

                usersAPI.transferCoins(toUsername, amount, note).then(async (response) => {
                    if (response.success) {
                        currentUser.coins = response.user.coins;
                        document.getElementById('userCoins').textContent = currentUser.coins;
                        document.getElementById('profileCoins').textContent = currentUser.coins;

                        document.getElementById('transferUsername').value = '';
                        document.getElementById('transferAmount').value = '';
                        document.getElementById('transferNote').value = '';

                        const userId = currentUser._id || currentUser.id;
                        await loadTransactions(userId);

                        alert(response.message || 'Transfer koin berhasil!');
                    } else {
                        alert(response.message || 'Gagal transfer koin!');
                    }
                }).catch((error) => {
                    console.error('Error transferring coins:', error);
                    alert(error.message || 'Gagal transfer koin!');
                }).finally(() => {
                    transferBtn.disabled = false;
                    transferBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Transfer Koin';
                });
            } catch (error) {
                console.error('Error transferring coins:', error);
                alert(error.message || 'Gagal transfer koin!');
                transferBtn.disabled = false;
                transferBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Transfer Koin';
            }
        }
    }
}

let avatarPreviewData = null;

function previewAvatar(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'File harus berupa gambar!');
        } else {
            alert('File harus berupa gambar!');
        }
        return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Ukuran foto terlalu besar! Maksimal 2MB.');
        } else {
            alert('Ukuran foto terlalu besar! Maksimal 2MB.');
        }
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        avatarPreviewData = e.target.result;
        updateAvatarPreview(avatarPreviewData);
        
        // Show remove button
        const removeBtn = document.getElementById('removeAvatarBtn');
        if (removeBtn) {
            removeBtn.style.display = 'inline-block';
        }
        
        // Auto upload after preview
        uploadAvatar(avatarPreviewData);
    };
    reader.readAsDataURL(file);
}

function updateAvatarPreview(avatarData) {
    const preview = document.getElementById('avatarPreview');
    if (preview) {
        if (avatarData) {
            preview.innerHTML = `<img src="${avatarData}" alt="Avatar Preview" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">`;
        } else {
            preview.innerHTML = '<i class="fas fa-user-circle"></i>';
        }
    }
}

function updateAvatarDisplay(avatarData) {
    // Update profile header avatar
    const profileAvatar = document.getElementById('profileAvatar');
    if (profileAvatar) {
        if (avatarData) {
            profileAvatar.innerHTML = `<img src="${avatarData}" alt="Profile Avatar" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">`;
        } else {
            profileAvatar.innerHTML = '<i class="fas fa-user-circle"></i>';
        }
    }
    
    // Update preview
    updateAvatarPreview(avatarData);
    
    // Show/hide remove button
    const removeBtn = document.getElementById('removeAvatarBtn');
    if (removeBtn) {
        removeBtn.style.display = avatarData ? 'inline-block' : 'none';
    }
}

async function uploadAvatar(avatarData) {
    try {
        // Validate avatar data before sending
        if (!avatarData || typeof avatarData !== 'string') {
            throw new Error('Data avatar tidak valid!');
        }

        // Check if it's a valid base64 image
        if (!avatarData.startsWith('data:image/')) {
            throw new Error('Format gambar tidak valid!');
        }

        // Check size (approximate)
        const base64Data = avatarData.split(',')[1] || avatarData;
        const sizeInBytes = (base64Data.length * 3) / 4;
        const sizeInMB = sizeInBytes / (1024 * 1024);
        
        if (sizeInMB > 2) {
            throw new Error(`Ukuran foto terlalu besar! (${sizeInMB.toFixed(2)}MB). Maksimal 2MB.`);
        }

        console.log('Uploading avatar, size:', sizeInMB.toFixed(2), 'MB');
        
        const response = await usersAPI.updateAvatar(avatarData);
        
        if (response.success) {
            // Reload current user from API to get latest data
            try {
                const userResponse = await authAPI.getCurrentUser();
                if (userResponse.success) {
                    currentUser = userResponse.user;
                }
            } catch (error) {
                console.error('Error reloading user:', error);
            }
            
            // Update current user avatar
            if (response.user) {
                currentUser.avatar = response.user.avatar;
            }
            
            // Reload profile to get updated user data
            await loadProfile(currentUser);
            
            // Update display
            updateAvatarDisplay(avatarData);
            
            if (typeof showNotification === 'function') {
                showNotification('success', 'Foto profile berhasil diupdate!');
            } else {
                alert('Foto profile berhasil diupdate!');
            }
        } else {
            throw new Error(response.message || 'Gagal mengupdate foto profile!');
        }
    } catch (error) {
        console.error('Error uploading avatar:', error);
        const errorMessage = error.message || 'Gagal mengupdate foto profile!';
        if (typeof showNotification === 'function') {
            showNotification('error', errorMessage);
        } else {
            alert(errorMessage);
        }
    }
}

async function removeAvatar() {
    if (typeof showConfirmModal === 'function') {
        showConfirmModal(
            'Apakah Anda yakin ingin menghapus foto profile?',
            async () => {
                try {
                    const response = await usersAPI.updateAvatar(null);
                    
                    if (response.success) {
                        // Reload current user from API to get latest data
                        try {
                            const userResponse = await authAPI.getCurrentUser();
                            if (userResponse.success) {
                                currentUser = userResponse.user;
                            }
                        } catch (error) {
                            console.error('Error reloading user:', error);
                        }
                        
                        // Update current user avatar
                        if (response.user) {
                            currentUser.avatar = null;
                        }
                        
                        // Reload profile to get updated user data
                        await loadProfile(currentUser);
                        
                        // Update display
                        updateAvatarDisplay(null);
                        
                        // Clear preview data
                        avatarPreviewData = null;
                        const fileInput = document.getElementById('avatarFileInput');
                        if (fileInput) {
                            fileInput.value = '';
                        }
                        
                        if (typeof showNotification === 'function') {
                            showNotification('success', 'Foto profile berhasil dihapus!');
                        } else {
                            alert('Foto profile berhasil dihapus!');
                        }
                    } else {
                        throw new Error(response.message || 'Gagal menghapus foto profile!');
                    }
                } catch (error) {
                    console.error('Error removing avatar:', error);
                    if (typeof showNotification === 'function') {
                        showNotification('error', error.message || 'Gagal menghapus foto profile!');
                    } else {
                        alert(error.message || 'Gagal menghapus foto profile!');
                    }
                }
            },
            () => {
                // Cancel - do nothing
            }
        );
    } else {
        if (confirm('Apakah Anda yakin ingin menghapus foto profile?')) {
            try {
                const response = await usersAPI.updateAvatar(null);
                
                if (response.success) {
                    if (response.user) {
                        currentUser.avatar = null;
                        await loadProfile(response.user);
                    }
                    updateAvatarDisplay(null);
                    avatarPreviewData = null;
                    const fileInput = document.getElementById('avatarFileInput');
                    if (fileInput) {
                        fileInput.value = '';
                    }
                    alert('Foto profile berhasil dihapus!');
                } else {
                    alert(response.message || 'Gagal menghapus foto profile!');
                }
            } catch (error) {
                console.error('Error removing avatar:', error);
                alert(error.message || 'Gagal menghapus foto profile!');
            }
        }
    }
}

// Handle avatar upload from profile header
function handleAvatarUpload(event) {
    previewAvatar(event);
}

// Delete account
async function handleDeleteAccount() {
    if (typeof showConfirmModal === 'function') {
        const confirmed = await showConfirmModal(
            'PERINGATAN: Menghapus akun akan menghapus semua data Anda termasuk post, transaksi, dan chat. Tindakan ini TIDAK DAPAT DIBATALKAN! Apakah Anda yakin ingin menghapus akun?',
            async () => {
                try {
                    const response = await usersAPI.deleteAccount();
                    
                    if (response.success) {
                        if (typeof showNotification === 'function') {
                            showNotification('success', 'Akun berhasil dihapus!', 'Akun Dihapus');
                        }
                        
                        // Clear local storage
                        localStorage.removeItem('token');
                        localStorage.removeItem('user');
                        
                        // Redirect to login after 2 seconds
                        setTimeout(() => {
                            window.location.href = 'index.html';
                        }, 2000);
                    } else {
                        throw new Error(response.message || 'Gagal menghapus akun!');
                    }
                } catch (error) {
                    console.error('Error deleting account:', error);
                    if (typeof showNotification === 'function') {
                        showNotification('error', error.message || 'Gagal menghapus akun!');
                    } else {
                        alert(error.message || 'Gagal menghapus akun!');
                    }
                }
            },
            () => {
                // Cancel - do nothing
            }
        );
    } else {
        if (confirm('PERINGATAN: Menghapus akun akan menghapus semua data Anda termasuk post, transaksi, dan chat. Tindakan ini TIDAK DAPAT DIBATALKAN! Apakah Anda yakin ingin menghapus akun?')) {
            try {
                const response = await usersAPI.deleteAccount();
                
                if (response.success) {
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                    alert('Akun berhasil dihapus!');
                    window.location.href = 'index.html';
                } else {
                    alert(response.message || 'Gagal menghapus akun!');
                }
            } catch (error) {
                console.error('Error deleting account:', error);
                alert(error.message || 'Gagal menghapus akun!');
            }
        }
    }
}