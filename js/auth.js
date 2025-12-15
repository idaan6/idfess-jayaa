// Authentication Functions
let currentUser = null;

function showLogin() {
    document.getElementById('loginForm').classList.add('active');
    document.getElementById('registerForm').classList.remove('active');
    document.querySelectorAll('.tab-btn')[0].classList.add('active');
    document.querySelectorAll('.tab-btn')[1].classList.remove('active');
}

function showRegister() {
    document.getElementById('registerForm').classList.add('active');
    document.getElementById('loginForm').classList.remove('active');
    document.querySelectorAll('.tab-btn')[0].classList.remove('active');
    document.querySelectorAll('.tab-btn')[1].classList.add('active');
}

async function handleRegister(event) {
    event.preventDefault();
    
    const username = document.getElementById('registerUsername').value.trim();
    const email = document.getElementById('registerEmail').value.trim();
    const password = document.getElementById('registerPassword').value;
    
    try {
        const response = await authAPI.register(username, email, password);
        
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('success', 'Registrasi berhasil! Silakan login.');
            } else {
                alert('Registrasi berhasil! Silakan login.');
            }
            showLogin();
            document.getElementById('registerForm').reset();
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Registrasi gagal!');
        } else {
            alert(error.message || 'Registrasi gagal!');
        }
    }
}

async function handleLogin(event) {
    event.preventDefault();
    
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    
    try {
        const response = await authAPI.login(username, password);
        
        if (response.success) {
            currentUser = response.user;
            
            // Redirect based on role
            if (response.user.isAdmin) {
                window.location.href = 'admin.html';
            } else {
                window.location.href = 'dashboard.html';
            }
        }
    } catch (error) {
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Login gagal!');
        } else {
            alert(error.message || 'Login gagal!');
        }
    }
}

function handleLogout() {
    // Show custom confirmation modal instead of browser confirm
    showLogoutConfirmation();
}

function showLogoutConfirmation() {
    // Remove existing modal if any
    const existingModal = document.getElementById('logoutConfirmModal');
    if (existingModal) {
        existingModal.remove();
    }
    
    const modal = document.createElement('div');
    modal.id = 'logoutConfirmModal';
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.style.zIndex = '10000';
    
    // Close modal when clicking outside
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    modal.innerHTML = `
        <div class="modal-content payment-confirm-modal" onclick="event.stopPropagation()" style="max-width: 400px;">
            <div class="modal-header">
                <h3><i class="fas fa-sign-out-alt"></i> Konfirmasi Logout</h3>
                <button type="button" class="modal-close" id="closeLogoutModalBtn">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="modal-body">
                <div style="text-align: center; padding: 20px 0;">
                    <i class="fas fa-question-circle" style="font-size: 48px; color: var(--warning-color); margin-bottom: 15px;"></i>
                    <p style="font-size: 16px; color: var(--text-primary); margin-bottom: 10px;">
                        Apakah Anda yakin ingin logout?
                    </p>
                    <p style="font-size: 14px; color: var(--text-secondary);">
                        Anda harus login kembali untuk mengakses akun Anda.
                    </p>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" id="cancelLogoutBtn">
                    Batal
                </button>
                <button type="button" class="btn btn-primary" id="confirmLogoutBtn" style="background: var(--danger-color);">
                    <i class="fas fa-sign-out-alt"></i> Logout
                </button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    
    // Add event listeners after modal is added to DOM
    setTimeout(() => {
        // Close button (X)
        const closeBtn = document.getElementById('closeLogoutModalBtn');
        if (closeBtn) {
            closeBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                modal.remove();
            });
            closeBtn.style.pointerEvents = 'auto';
            closeBtn.style.cursor = 'pointer';
            closeBtn.style.zIndex = '10001';
        }
        
        // Cancel button
        const cancelBtn = document.getElementById('cancelLogoutBtn');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                modal.remove();
            });
            cancelBtn.style.pointerEvents = 'auto';
            cancelBtn.style.cursor = 'pointer';
        }
        
        // Confirm logout button
        const confirmBtn = document.getElementById('confirmLogoutBtn');
        if (confirmBtn) {
            confirmBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                
                // Perform logout
                removeToken();
                currentUser = null;
                window.location.href = 'index.html';
            });
            confirmBtn.style.pointerEvents = 'auto';
            confirmBtn.style.cursor = 'pointer';
        }
    }, 150);
}

// Check if user is logged in
async function checkAuth() {
    try {
        const response = await authAPI.getCurrentUser();
        if (response.success) {
            currentUser = response.user;
            return true;
        }
    } catch (error) {
        window.location.href = 'index.html';
        return false;
    }
    return false;
}

// Check if user is admin
async function checkAdmin() {
    try {
        const response = await authAPI.getCurrentUser();
        if (response.success && response.user.isAdmin) {
            currentUser = response.user;
            return true;
        }
    } catch (error) {
        window.location.href = 'dashboard.html';
        return false;
    }
    window.location.href = 'dashboard.html';
    return false;
}

