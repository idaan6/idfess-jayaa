// Toast Notification System - Shared across all pages
function showNotification(type, message, title = null) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        // Create container if doesn't exist
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        info: 'fa-info-circle',
        warning: 'fa-exclamation-triangle'
    };
    
    const defaultTitles = {
        success: 'Berhasil',
        error: 'Error',
        info: 'Info',
        warning: 'Peringatan'
    };
    
    const displayTitle = title || defaultTitles[type] || defaultTitles.info;
    
    toast.innerHTML = `
        <i class="fas ${icons[type] || icons.info} toast-icon"></i>
        <div class="toast-content">
            <div class="toast-title">${escapeHtml(displayTitle)}</div>
            <div class="toast-message">${escapeHtml(message)}</div>
        </div>
        <button class="toast-close" onclick="this.closest('.toast').remove()">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    container.appendChild(toast);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        if (toast.parentNode) {
            toast.style.animation = 'slideOutRight 0.3s ease-out';
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.remove();
                }
            }, 300);
        }
    }, 5000);
}

// Helper function to escape HTML
function escapeHtml(text) {
    if (typeof text !== 'string') return text;
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Custom confirmation modal (replaces browser confirm)
function showConfirmModal(message, onConfirm, onCancel = null) {
    return new Promise((resolve) => {
        // Remove existing modal if any
        const existingModal = document.getElementById('customConfirmModal');
        if (existingModal) {
            existingModal.remove();
        }
        
        const modal = document.createElement('div');
        modal.id = 'customConfirmModal';
        modal.className = 'modal active';
        modal.style.display = 'flex';
        modal.style.zIndex = '10000';
        
        // Close modal when clicking outside
        modal.addEventListener('click', function(e) {
            if (e.target === modal) {
                modal.remove();
                if (onCancel) onCancel();
                resolve(false);
            }
        });
        
        modal.innerHTML = `
            <div class="modal-content payment-confirm-modal" onclick="event.stopPropagation()" style="max-width: 400px;">
                <div class="modal-header">
                    <h3><i class="fas fa-question-circle"></i> Konfirmasi</h3>
                    <button type="button" class="modal-close" id="closeConfirmModalBtn">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div style="text-align: center; padding: 20px 0;">
                        <i class="fas fa-question-circle" style="font-size: 48px; color: var(--warning-color); margin-bottom: 15px;"></i>
                        <p style="font-size: 16px; color: var(--text-primary); line-height: 1.6;">
                            ${escapeHtml(message)}
                        </p>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" id="cancelConfirmModalBtn">
                        Batal
                    </button>
                    <button type="button" class="btn btn-primary" id="confirmConfirmModalBtn">
                        <i class="fas fa-check"></i> Ya
                    </button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Add event listeners after modal is added to DOM
        setTimeout(() => {
            // Close button (X)
            const closeBtn = document.getElementById('closeConfirmModalBtn');
            if (closeBtn) {
                closeBtn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    modal.remove();
                    if (onCancel) onCancel();
                    resolve(false);
                });
                closeBtn.style.pointerEvents = 'auto';
                closeBtn.style.cursor = 'pointer';
                closeBtn.style.zIndex = '10001';
            }
            
            // Cancel button
            const cancelBtn = document.getElementById('cancelConfirmModalBtn');
            if (cancelBtn) {
                cancelBtn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    modal.remove();
                    if (onCancel) onCancel();
                    resolve(false);
                });
                cancelBtn.style.pointerEvents = 'auto';
                cancelBtn.style.cursor = 'pointer';
            }
            
            // Confirm button
            const confirmBtn = document.getElementById('confirmConfirmModalBtn');
            if (confirmBtn) {
                confirmBtn.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    modal.remove();
                    if (onConfirm) onConfirm();
                    resolve(true);
                });
                confirmBtn.style.pointerEvents = 'auto';
                confirmBtn.style.cursor = 'pointer';
            }
        }, 150);
    });
}

