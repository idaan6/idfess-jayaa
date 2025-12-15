// Storage Management menggunakan localStorage
class StorageManager {
    constructor() {
        this.initStorage();
    }

    initStorage() {
        if (!localStorage.getItem('users')) {
            localStorage.setItem('users', JSON.stringify([]));
        }
        if (!localStorage.getItem('posts')) {
            localStorage.setItem('posts', JSON.stringify([]));
        }
        if (!localStorage.getItem('transactions')) {
            localStorage.setItem('transactions', JSON.stringify([]));
        }
        if (!localStorage.getItem('announcement')) {
            localStorage.setItem('announcement', JSON.stringify(null));
        }
        if (!localStorage.getItem('settings')) {
            localStorage.setItem('settings', JSON.stringify({
                postCost: 10,
                welcomeCoins: 50
            }));
        }
        
        // Create default admin user
        const users = this.getUsers();
        if (!users.find(u => u.username === 'admin')) {
            this.addUser({
                username: 'admin',
                email: 'admin@idfess.com',
                password: 'admin123',
                coins: 1000,
                isAdmin: true,
                status: 'active',
                createdAt: new Date().toISOString()
            });
        }
    }

    // User Management
    getUsers() {
        return JSON.parse(localStorage.getItem('users') || '[]');
    }

    addUser(user) {
        const users = this.getUsers();
        users.push({
            ...user,
            id: Date.now().toString(),
            coins: user.coins || 0,
            isAdmin: user.isAdmin || false,
            status: user.status || 'active',
            createdAt: user.createdAt || new Date().toISOString()
        });
        localStorage.setItem('users', JSON.stringify(users));
    }

    updateUser(userId, updates) {
        const users = this.getUsers();
        const index = users.findIndex(u => u.id === userId);
        if (index !== -1) {
            users[index] = { ...users[index], ...updates };
            localStorage.setItem('users', JSON.stringify(users));
            return users[index];
        }
        return null;
    }

    getUserById(userId) {
        return this.getUsers().find(u => u.id === userId);
    }

    getUserByUsername(username) {
        return this.getUsers().find(u => u.username === username);
    }

    // Post Management
    getPosts() {
        return JSON.parse(localStorage.getItem('posts') || '[]');
    }

    addPost(post) {
        const posts = this.getPosts();
        posts.unshift({
            ...post,
            id: Date.now().toString(),
            createdAt: new Date().toISOString()
        });
        localStorage.setItem('posts', JSON.stringify(posts));
    }

    deletePost(postId) {
        const posts = this.getPosts();
        const filtered = posts.filter(p => p.id !== postId);
        localStorage.setItem('posts', JSON.stringify(filtered));
    }

    // Transaction Management
    getTransactions() {
        return JSON.parse(localStorage.getItem('transactions') || '[]');
    }

    addTransaction(transaction) {
        const transactions = this.getTransactions();
        transactions.unshift({
            ...transaction,
            id: Date.now().toString(),
            createdAt: new Date().toISOString()
        });
        localStorage.setItem('transactions', JSON.stringify(transactions));
    }

    // Announcement Management
    getAnnouncement() {
        return JSON.parse(localStorage.getItem('announcement') || 'null');
    }

    setAnnouncement(announcement) {
        localStorage.setItem('announcement', JSON.stringify(announcement));
    }

    removeAnnouncement() {
        localStorage.setItem('announcement', JSON.stringify(null));
    }

    // Settings Management
    getSettings() {
        return JSON.parse(localStorage.getItem('settings') || '{}');
    }

    updateSettings(settings) {
        const current = this.getSettings();
        localStorage.setItem('settings', JSON.stringify({ ...current, ...settings }));
    }

    // Current User Session
    getCurrentUser() {
        const userId = sessionStorage.getItem('currentUserId');
        if (userId) {
            return this.getUserById(userId);
        }
        return null;
    }

    setCurrentUser(userId) {
        sessionStorage.setItem('currentUserId', userId);
    }

    clearCurrentUser() {
        sessionStorage.removeItem('currentUserId');
    }
}

// Global Storage Instance
const storage = new StorageManager();

