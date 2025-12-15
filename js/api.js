// API Helper untuk komunikasi dengan backend
// Auto-detect API base URL (tidak pakai localhost, auto-detect dari current domain)
const API_BASE_URL = window.location.origin + '/api';

// Log API base URL for debugging (remove in production)
if (typeof console !== 'undefined') {
    console.log('API Base URL:', API_BASE_URL);
}

// Get token from localStorage
function getToken() {
    return localStorage.getItem('token');
}

// Set token to localStorage
function setToken(token) {
    localStorage.setItem('token', token);
}

// Remove token from localStorage
function removeToken() {
    localStorage.removeItem('token');
}

// API request helper
async function apiRequest(endpoint, options = {}) {
    const token = getToken();
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers
        });

        // Check if response is ok
        if (!response.ok) {
            let errorData;
            try {
                errorData = await response.json();
            } catch (e) {
                errorData = { message: `HTTP ${response.status}: ${response.statusText}` };
            }
            const errorMessage = errorData.message || errorData.error || `HTTP ${response.status}: ${response.statusText}`;
            throw new Error(errorMessage);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error('API Error:', error);
        console.error('API Endpoint:', `${API_BASE_URL}${endpoint}`);
        // Re-throw with more context
        if (error.message) {
            throw error;
        }
        throw new Error('Network error atau server tidak merespon. Pastikan server berjalan.');
    }
}

// Auth API
const authAPI = {
    register: async (username, email, password) => {
        return await apiRequest('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ username, email, password })
        });
    },
    login: async (username, password) => {
        const data = await apiRequest('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ username, password })
        });
        if (data.token) {
            setToken(data.token);
        }
        return data;
    },
    getCurrentUser: async () => {
        return await apiRequest('/auth/me');
    }
};

// Users API
const usersAPI = {
    getAll: async () => {
        return await apiRequest('/users');
    },
    getById: async (id) => {
        return await apiRequest(`/users/${id}`);
    },
    update: async (id, updates) => {
        return await apiRequest(`/users/${id}`, {
            method: 'PUT',
            body: JSON.stringify(updates)
        });
    },
    transferCoins: async (toUsername, amount, note) => {
        return await apiRequest('/users/transfer', {
            method: 'POST',
            body: JSON.stringify({ toUsername, amount, note })
        });
    },
    updateAvatar: async (avatar) => {
        return await apiRequest('/users/avatar', {
            method: 'PUT',
            body: JSON.stringify({ avatar })
        });
    },
    deleteAccount: async () => {
        return await apiRequest('/users/me', {
            method: 'DELETE'
        });
    }
};

// Posts API
const postsAPI = {
    getAll: async () => {
        return await apiRequest('/posts');
    },
    create: async (content, media, category, file = null) => {
        const token = localStorage.getItem('token');
        
        // If file is provided, use FormData
        if (file) {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('content', content);
            formData.append('category', category);
            
            // Add media if exists (for backward compatibility)
            if (media) {
                formData.append('media', JSON.stringify(media));
            }
            
            const response = await fetch(`${API_BASE_URL}/posts`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: formData
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Gagal membuat post!');
            }
            
            return await response.json();
        } else {
            // Use JSON for backward compatibility
            return await apiRequest('/posts', {
                method: 'POST',
                body: JSON.stringify({ content, media, category })
            });
        }
    },
    delete: async (id) => {
        return await apiRequest(`/posts/${id}`, {
            method: 'DELETE'
        });
    },
    toggleLike: async (id) => {
        return await apiRequest(`/posts/${id}/like`, {
            method: 'POST'
        });
    },
    addComment: async (id, content, isAnonymous) => {
        return await apiRequest(`/posts/${id}/comment`, {
            method: 'POST',
            body: JSON.stringify({ content, isAnonymous })
        });
    }
};

// Transactions API
const transactionsAPI = {
    getByUserId: async (userId) => {
        return await apiRequest(`/transactions/user/${userId}`);
    },
    create: async (type, amount, price, method, description) => {
        return await apiRequest('/transactions', {
            method: 'POST',
            body: JSON.stringify({ type, amount, price, method, description })
        });
    },
    confirmPayment: async (transactionId, paymentProof = null, paymentNote = null) => {
        // User submits payment proof (admin will confirm later)
        return await apiRequest(`/transactions/${transactionId}`, {
            method: 'PUT',
            body: JSON.stringify({ paymentProof, paymentNote })
        });
    },
    adminConfirmPayment: async (transactionId) => {
        // Admin confirms payment (adds coins to user)
        return await apiRequest(`/transactions/${transactionId}/confirm`, {
            method: 'PUT'
        });
    },
    cancelTransaction: async (transactionId) => {
        // Cancel/Reject transaction
        return await apiRequest(`/transactions/${transactionId}`, {
            method: 'PUT',
            body: JSON.stringify({ status: 'cancelled' })
        });
    },
    getPending: async () => {
        return await apiRequest('/transactions/pending/user');
    }
};

// Announcement API
const announcementAPI = {
    get: async () => {
        return await apiRequest('/announcement');
    },
    getAll: async () => {
        return await apiRequest('/announcement/all');
    },
    create: async (text, color, isBanner = false) => {
        return await apiRequest('/announcement', {
            method: 'POST',
            body: JSON.stringify({ text, color, isBanner })
        });
    },
    delete: async () => {
        return await apiRequest('/announcement', {
            method: 'DELETE'
        });
    },
    deleteById: async (id) => {
        return await apiRequest(`/announcement/${id}`, {
            method: 'DELETE'
        });
    },
    toggleLike: async (id) => {
        return await apiRequest(`/announcement/${id}/like`, {
            method: 'POST'
        });
    },
    addComment: async (id, content, isAnonymous = false) => {
        return await apiRequest(`/announcement/${id}/comment`, {
            method: 'POST',
            body: JSON.stringify({ content, isAnonymous })
        });
    }
};

// Settings API
const settingsAPI = {
    get: async () => {
        return await apiRequest('/settings');
    },
    update: async (postCost, welcomeCoins) => {
        return await apiRequest('/settings', {
            method: 'PUT',
            body: JSON.stringify({ postCost, welcomeCoins })
        });
    }
};

// Admin API
const adminAPI = {
    getUsers: async () => {
        return await apiRequest('/admin/users');
    },
    getPosts: async () => {
        return await apiRequest('/admin/posts');
    },
    updateUserBadges: async (userId, badges) => {
        return await apiRequest(`/admin/users/${userId}/badges`, {
            method: 'PUT',
            body: JSON.stringify({ badges })
        });
    },
    getPendingTransactions: async () => {
        return await apiRequest('/admin/transactions/pending');
    },
    giveCoins: async (userId, amount, note) => {
        return await apiRequest(`/admin/users/${userId}/give-coins`, {
            method: 'POST',
            body: JSON.stringify({ amount, note })
        });
    }
};

// Chat API
const chatAPI = {
    start: async () => {
        return await apiRequest('/chat/start', {
            method: 'POST'
        });
    },
    cancel: async () => {
        return await apiRequest('/chat/cancel', {
            method: 'POST'
        });
    },
    send: async (message) => {
        return await apiRequest('/chat/send', {
            method: 'POST',
            body: JSON.stringify({ message })
        });
    },
    sendMessage: async (message) => {
        // Alias for send() for backward compatibility
        return await apiRequest('/chat/send', {
            method: 'POST',
            body: JSON.stringify({ message })
        });
    },
    getMessages: async () => {
        return await apiRequest('/chat/messages');
    },
    getStatus: async () => {
        return await apiRequest('/chat/status');
    },
    getUnreadCount: async () => {
        return await apiRequest('/chat/unread/count');
    },
    markAsRead: async () => {
        return await apiRequest('/chat/read', {
            method: 'PUT'
        });
    }
};

// Secret Messages API
const secretMessagesAPI = {
    getInbox: async () => {
        return await apiRequest('/secret-messages/inbox');
    },
    getSent: async () => {
        return await apiRequest('/secret-messages/sent');
    },
    getConversation: async (postId) => {
        return await apiRequest(`/secret-messages/conversation/${postId}`);
    },
    send: async (postId, message) => {
        return await apiRequest('/secret-messages/send', {
            method: 'POST',
            body: JSON.stringify({ postId, message })
        });
    },
    reply: async (messageId, message) => {
        return await apiRequest(`/secret-messages/reply/${messageId}`, {
            method: 'POST',
            body: JSON.stringify({ message })
        });
    },
    markAsRead: async (messageId) => {
        return await apiRequest(`/secret-messages/${messageId}/read`, {
            method: 'PUT'
        });
    },
    getUnreadCount: async () => {
        return await apiRequest('/secret-messages/unread/count');
    }
};

