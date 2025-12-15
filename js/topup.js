// Topup Functions
let selectedPackage = null;
let currentTransaction = null;
let paymentProofData = null;
let customTopupAmount = null; // Store custom topup amount

document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAuth();
    if (!auth) return;
    
    // Update user info in nav
    document.getElementById('navUsername').textContent = currentUser.username;
    document.getElementById('userCoins').textContent = currentUser.coins;
    
    // Load unread count
    await loadUnreadCount();
    
    // Refresh unread count every 30 seconds
    setInterval(loadUnreadCount, 30000);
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

// Calculate custom price (1 koin = Rp 1 / 1 perak)
function calculateCustomPrice() {
    const customCoinsInput = document.getElementById('customCoins');
    const pricePreview = document.getElementById('pricePreview');
    const calculatedPrice = document.getElementById('calculatedPrice');
    const customTopupBtn = document.getElementById('customTopupBtn');
    
    if (!customCoinsInput || !pricePreview || !calculatedPrice || !customTopupBtn) {
        return;
    }
    
    const coins = parseInt(customCoinsInput.value) || 0;
    
    if (coins >= 1) {
        // Calculate price: 1 koin = Rp 1 (1 perak)
        const price = coins; // 1 koin = 1 rupiah (1 perak)
        
        calculatedPrice.textContent = `Rp ${price.toLocaleString('id-ID')}`;
        pricePreview.style.display = 'block';
        customTopupBtn.disabled = false;
        customTopupAmount = { coins, price };
    } else {
        pricePreview.style.display = 'none';
        customTopupBtn.disabled = true;
        customTopupAmount = null;
    }
}

// Set quick amount
function setQuickAmount(coins) {
    const customCoinsInput = document.getElementById('customCoins');
    if (customCoinsInput) {
        customCoinsInput.value = coins;
        calculateCustomPrice();
        customCoinsInput.focus();
    }
}

// Process custom topup
async function processCustomTopup() {
    if (!customTopupAmount || customTopupAmount.coins < 1) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Masukkan jumlah koin minimal 1!');
        } else {
            alert('Masukkan jumlah koin minimal 1!');
        }
        return;
    }
    
    const paymentMethod = document.querySelector('input[name="payment"]:checked');
    if (!paymentMethod) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Pilih metode pembayaran terlebih dahulu!');
        } else {
            alert('Pilih metode pembayaran terlebih dahulu!');
        }
        return;
    }
    
    const method = paymentMethod.value;
    const coins = customTopupAmount.coins;
    const price = customTopupAmount.price;
    
    // Show confirmation modal
    showPaymentConfirmation({
        coins: coins,
        bonus: 0,
        totalCoins: coins,
        price: price,
        method: method,
        onConfirm: async () => {
            try {
                const response = await transactionsAPI.create(
                    'topup',
                    coins,
                    price,
                    method,
                    `Topup ${coins} Koin`
                );
                
                if (response.success) {
                    currentTransaction = response.transaction;
                    
                    // Show payment instructions
                    showPaymentInstructions(method, price, response.transaction._id);
                    
                    // Reset custom input
                    const customCoinsInput = document.getElementById('customCoins');
                    if (customCoinsInput) {
                        customCoinsInput.value = '';
                    }
                    calculateCustomPrice();
                    customTopupAmount = null;
                } else {
                    throw new Error(response.message || 'Gagal membuat pesanan!');
                }
            } catch (error) {
                console.error('Topup error:', error);
                let errorMessage = error.message || 'Gagal membuat pesanan!';
                
                // Check if error is about time restriction
                if (errorMessage.includes('jam 10 malam') || errorMessage.includes('jam 10 pagi')) {
                    if (typeof showNotification === 'function') {
                        showNotification('warning', errorMessage, 'Info Topup', 8000); // Show longer
                    } else {
                        alert(errorMessage);
                    }
                } else {
                    if (typeof showNotification === 'function') {
                        showNotification('error', errorMessage);
                    } else {
                        alert(errorMessage);
                    }
                }
            }
        }
    });
}

function selectPackage(coins, price) {
    selectedPackage = { coins, price };
    
    // No bonus for new packages
    const bonus = 0;
    const totalCoins = coins + bonus;
    
    // Update UI
    document.getElementById('selectedPackage').textContent = `${coins.toLocaleString('id-ID')} Koin`;
    document.getElementById('totalCoins').textContent = `${totalCoins.toLocaleString('id-ID')} Koin`;
    document.getElementById('totalPrice').textContent = `Rp ${price.toLocaleString('id-ID')}`;
    
    // Show payment section
    document.getElementById('paymentSection').style.display = 'block';
    
    // Scroll to payment section
    document.getElementById('paymentSection').scrollIntoView({ behavior: 'smooth' });
}

async function processPayment() {
    if (!selectedPackage) {
        if (typeof showNotification === 'function') {
            showNotification('warning', 'Pilih paket terlebih dahulu!');
        } else {
            if (typeof showNotification === 'function') {
                showNotification('warning', 'Pilih paket terlebih dahulu!');
            } else {
                alert('Pilih paket terlebih dahulu!');
            }
        }
        return;
    }
    
    const paymentMethod = document.querySelector('input[name="payment"]:checked').value;
    
    // No bonus for new packages
    const bonus = 0;
    const totalCoins = selectedPackage.coins + bonus;
    
    // Store values before showing modal (to avoid closure issues)
    const packageCoins = selectedPackage.coins;
    const packagePrice = selectedPackage.price;
    const packageBonus = bonus;
    const packageTotalCoins = totalCoins;
    
    // Show custom confirmation modal instead of browser confirm
    showPaymentConfirmation({
        coins: packageCoins,
        bonus: packageBonus,
        totalCoins: packageTotalCoins,
        price: packagePrice,
        method: paymentMethod,
        onConfirm: async () => {
            try {
                console.log('onConfirm callback started', { packageCoins, packagePrice, packageTotalCoins, paymentMethod });
                
                const response = await transactionsAPI.create(
                    'topup',
                    packageTotalCoins,
                    packagePrice,
                    paymentMethod,
                    `Topup ${packageCoins.toLocaleString('id-ID')} Koin`
                );
                
                console.log('Transaction created:', response);
                
                if (response.success) {
                    currentTransaction = response.transaction;
                    
                    // Show payment instructions
                    showPaymentInstructions(paymentMethod, packagePrice, response.transaction._id);
                    
                    // Reset selection
                    selectedPackage = null;
                    document.getElementById('paymentSection').style.display = 'none';
                } else {
                    throw new Error(response.message || 'Gagal membuat pesanan!');
                }
            } catch (error) {
                console.error('Topup error:', error);
                if (typeof showNotification === 'function') {
                    showNotification('error', error.message || 'Gagal membuat pesanan!');
                } else {
                    if (typeof showNotification === 'function') {
                        showNotification('error', error.message || 'Gagal membuat pesanan!');
                    } else {
                        alert(error.message || 'Gagal membuat pesanan!');
                    }
                }
            }
        }
    });
}

// Custom payment confirmation modal
function showPaymentConfirmation({ coins, bonus, totalCoins, price, method, onConfirm }) {
    // Remove existing modal if any
    const existingModal = document.getElementById('paymentConfirmModal');
    if (existingModal) {
        existingModal.remove();
    }
    
    const modal = document.createElement('div');
    modal.id = 'paymentConfirmModal';
    modal.className = 'modal active';
    modal.style.display = 'flex';
    modal.style.zIndex = '10000';
    
    // Close modal when clicking outside
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.remove();
        }
    });
    
    const methodNames = {
        'qris': 'QRIS',
        'dana': 'DANA'
    };
    
    modal.innerHTML = `
        <div class="modal-content payment-confirm-modal" onclick="event.stopPropagation()">
            <div class="modal-header">
                <h3><i class="fas fa-credit-card"></i> Konfirmasi Pembayaran</h3>
                <button type="button" class="modal-close" id="closeConfirmModalBtn">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="modal-body">
                <div class="payment-confirm-details">
                    <div class="confirm-item">
                        <span class="confirm-label">Paket:</span>
                        <span class="confirm-value">${coins} Koin</span>
                    </div>
                    <div class="confirm-item">
                        <span class="confirm-label">Bonus:</span>
                        <span class="confirm-value success-text">+${bonus} Koin</span>
                    </div>
                    <div class="confirm-item highlight">
                        <span class="confirm-label">Total Koin:</span>
                        <span class="confirm-value primary-text">${totalCoins} Koin</span>
                    </div>
                    <div class="confirm-divider"></div>
                    <div class="confirm-item">
                        <span class="confirm-label">Harga:</span>
                        <span class="confirm-value">Rp ${price.toLocaleString('id-ID')}</span>
                    </div>
                    <div class="confirm-item">
                        <span class="confirm-label">Metode:</span>
                        <span class="confirm-value">${methodNames[method] || method}</span>
                    </div>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" id="cancelConfirmModalBtn">
                    Batal
                </button>
                <button type="button" class="btn btn-primary" id="confirmOrderBtn">
                    <i class="fas fa-check"></i> Lanjutkan Pembayaran
                </button>
            </div>
        </div>
    `;
    
    // Store modal and callback in window for global access
    window.currentPaymentModal = modal;
    window.currentPaymentOnConfirm = onConfirm;
    
    // Function to close modal
    const closeModal = function() {
        console.log('Closing payment confirmation modal');
        if (modal && modal.parentNode) {
            modal.remove();
        }
        window.currentPaymentModal = null;
        window.currentPaymentOnConfirm = null;
    };
    
    document.body.appendChild(modal);
    
    // Add event listeners after modal is added to DOM
    setTimeout(() => {
        // Close button (X)
        const closeBtn = document.getElementById('closeConfirmModalBtn');
        if (closeBtn) {
            console.log('Adding click listener to close button');
            closeBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                console.log('Close button clicked');
                closeModal();
            });
            // Ensure button is clickable
            closeBtn.style.pointerEvents = 'auto';
            closeBtn.style.cursor = 'pointer';
            closeBtn.style.zIndex = '10001';
        } else {
            console.error('Close button not found!');
        }
        
        // Cancel button
        const cancelBtn = document.getElementById('cancelConfirmModalBtn');
        if (cancelBtn) {
            console.log('Adding click listener to cancel button');
            cancelBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                console.log('Cancel button clicked');
                closeModal();
            });
            // Ensure button is clickable
            cancelBtn.style.pointerEvents = 'auto';
            cancelBtn.style.cursor = 'pointer';
        } else {
            console.error('Cancel button not found!');
        }
        
        // Confirm button
        const confirmBtn = document.getElementById('confirmOrderBtn');
        if (confirmBtn) {
            console.log('Adding click listener to confirm order button');
            confirmBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                console.log('Confirm order button clicked');
                
                // Remove modal first
                closeModal();
                
                // Call onConfirm callback
                if (onConfirm && typeof onConfirm === 'function') {
                    console.log('Calling onConfirm callback');
                    try {
                        onConfirm();
                    } catch (error) {
                        console.error('Error in onConfirm callback:', error);
                        if (typeof showNotification === 'function') {
                            showNotification('error', 'Terjadi kesalahan: ' + error.message);
                        } else {
                            if (typeof showNotification === 'function') {
                                showNotification('error', 'Terjadi kesalahan: ' + error.message);
                            } else {
                                alert('Terjadi kesalahan: ' + error.message);
                            }
                        }
                    }
                } else {
                    console.error('onConfirm is not a function:', onConfirm);
                }
            });
            
            // Focus on confirm button
            confirmBtn.focus();
        } else {
            console.error('Confirm order button not found!');
        }
    }, 150);
}

// Show payment instructions
function showPaymentInstructions(method, price, transactionId) {
    console.log('showPaymentInstructions called:', { method, price, transactionId });
    
    const modal = document.getElementById('paymentModal');
    const instructions = document.getElementById('paymentInstructions');
    
    if (!modal) {
        console.error('Payment modal not found!');
        if (typeof showNotification === 'function') {
            showNotification('error', 'Modal pembayaran tidak ditemukan!');
        } else {
            alert('Modal pembayaran tidak ditemukan!');
        }
        return;
    }
    
    if (!instructions) {
        console.error('Payment instructions container not found!');
        if (typeof showNotification === 'function') {
            showNotification('error', 'Container instruksi pembayaran tidak ditemukan!');
        } else {
            alert('Container instruksi pembayaran tidak ditemukan!');
        }
        return;
    }
    
    const danaNumber = '0895334886226';
    
    let instructionHTML = '';
    
    if (method === 'qris') {
        instructionHTML = `
            <div class="payment-instruction">
                <h4><i class="fas fa-qrcode"></i> Pembayaran via QRIS</h4>
                <div class="payment-steps">
                    <p><strong>Langkah-langkah:</strong></p>
                    <ol>
                        <li>Buka aplikasi e-wallet atau mobile banking Anda (DANA, OVO, GoPay, LinkAja, dll)</li>
                        <li>Pilih menu Scan QRIS atau Bayar dengan QR</li>
                        <li>Scan QR code di bawah ini</li>
                        <li>Masukkan nominal: <strong>Rp ${price.toLocaleString('id-ID')}</strong></li>
                        <li>Konfirmasi pembayaran</li>
                    </ol>
                </div>
                <div class="qris-container" style="background: white; padding: 30px; border-radius: 15px; margin: 20px 0; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                    <div style="margin-bottom: 15px;">
                        <p style="font-size: 20px; font-weight: bold; color: #333; margin-bottom: 5px;">Onlyidaan</p>
                        <p style="font-size: 14px; color: #666;">NMID: ID1025459904559</p>
                    </div>
                    <div style="background: white; padding: 20px; display: inline-block; border-radius: 10px; position: relative;">
                        <img src="" alt="QRIS QR Code" id="qrisImage-${transactionId}" style="max-width: 300px; width: 100%; height: auto; display: none; margin: 0 auto; border: 2px solid #e0e0e0; border-radius: 10px;">
                        <div id="qrisFallback-${transactionId}" style="display: none; padding: 40px; background: #f5f5f5; border-radius: 10px; min-height: 200px;">
                            <i class="fas fa-qrcode" style="font-size: 80px; color: #999; margin-bottom: 15px;"></i>
                            <p style="color: #666; margin-top: 15px; font-weight: bold;">QR Code tidak ditemukan</p>
                            <p style="color: #666; font-size: 14px; margin-top: 10px;">Pastikan file <strong>qris.png</strong> ada di folder root website</p>
                            <p style="color: #666; font-size: 14px; margin-top: 5px;">Atau gunakan metode DANA di bawah ini</p>
                        </div>
                    </div>
                    <p style="margin-top: 20px; font-size: 16px; font-weight: bold; color: #333;">SATU QRIS UNTUK SEMUA</p>
                    <p style="margin-top: 10px; font-size: 12px; color: #666;">Nominal: <strong>Rp ${price.toLocaleString('id-ID')}</strong></p>
                </div>
                <div class="qris-alternative" style="background: var(--dark-bg); padding: 15px; border-radius: 10px; margin-top: 15px; text-align: center;">
                    <p style="color: var(--text-secondary); font-size: 14px; margin-bottom: 10px;">Atau transfer manual ke DANA:</p>
                    <p style="font-size: 18px; color: var(--primary-color); font-weight: bold;">${danaNumber}</p>
                </div>
            </div>
        `;
    } else if (method === 'dana') {
        instructionHTML = `
            <div class="payment-instruction">
                <h4><i class="fas fa-wallet"></i> Pembayaran via DANA</h4>
                <div class="payment-steps">
                    <p><strong>Langkah-langkah:</strong></p>
                    <ol>
                        <li>Buka aplikasi DANA</li>
                        <li>Pilih menu Kirim</li>
                        <li>Masukkan nomor DANA: <strong>${danaNumber}</strong></li>
                        <li>Masukkan nominal: <strong>Rp ${price.toLocaleString('id-ID')}</strong></li>
                        <li>Tambahkan catatan: <strong>Topup ${transactionId}</strong></li>
                        <li>Konfirmasi dan kirim pembayaran</li>
                    </ol>
                </div>
                <div class="dana-info" style="background: var(--dark-bg); padding: 20px; border-radius: 10px; margin: 20px 0; text-align: center;">
                    <p style="font-size: 18px; margin-bottom: 10px;"><strong>Nomor DANA:</strong></p>
                    <p style="font-size: 24px; color: var(--primary-color); font-weight: bold;">${danaNumber}</p>
                    <p style="margin-top: 15px; color: var(--text-secondary);">Nominal: <strong>Rp ${price.toLocaleString('id-ID')}</strong></p>
                </div>
            </div>
        `;
    }
    
    console.log('Setting instructions HTML for method:', method);
    instructions.innerHTML = instructionHTML;
    
    console.log('Showing payment modal');
    // Force modal to show with multiple methods
    modal.style.display = 'flex';
    modal.classList.add('active');
    modal.style.zIndex = '10000';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100%';
    modal.style.height = '100%';
    modal.style.background = 'rgba(0, 0, 0, 0.7)';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    
    // Double check after a short delay
    setTimeout(() => {
        if (modal.style.display !== 'flex') {
            modal.style.display = 'flex';
            modal.classList.add('active');
        }
        console.log('Modal display after timeout:', modal.style.display);
    }, 100);
    
    // Store transaction with both id and _id for compatibility
    currentTransaction = { 
        id: transactionId, 
        _id: transactionId,
        method, 
        price 
    };
    
    // Try to load QRIS image after a short delay to ensure DOM is ready
    if (method === 'qris') {
        setTimeout(() => {
            const qrisImg = document.getElementById(`qrisImage-${transactionId}`);
            if (qrisImg) {
                // Try multiple paths
                const paths = ['qris.png', './qris.png', '/qris.png'];
                let pathIndex = 0;
                
                const tryLoadImage = () => {
                    if (pathIndex < paths.length) {
                        const currentPath = paths[pathIndex];
                        console.log('Trying to load QRIS from:', currentPath);
                        qrisImg.src = currentPath;
                        pathIndex++;
                        
                        qrisImg.onload = () => {
                            // Image loaded successfully
                            console.log('QRIS image loaded successfully from:', currentPath);
                            qrisImg.style.display = 'block';
                            const fallback = document.getElementById(`qrisFallback-${transactionId}`);
                            if (fallback) {
                                fallback.style.display = 'none';
                            }
                        };
                        
                        qrisImg.onerror = () => {
                            console.log('Failed to load QRIS from:', currentPath);
                            if (pathIndex < paths.length) {
                                tryLoadImage();
                            } else {
                                console.log('All paths failed, showing fallback');
                                handleQRISError(transactionId);
                            }
                        };
                    } else {
                        handleQRISError(transactionId);
                    }
                };
                
                tryLoadImage();
            }
        }, 100);
    }
}

// Handle QRIS image error
function handleQRISError(transactionId) {
    const img = document.getElementById(`qrisImage-${transactionId}`);
    const fallback = document.getElementById(`qrisFallback-${transactionId}`);
    
    if (img) {
        img.style.display = 'none';
    }
    if (fallback) {
        fallback.style.display = 'block';
    }
}

function closePaymentModal() {
    const modal = document.getElementById('paymentModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('active');
    }
    paymentProofData = null;
    const proofInput = document.getElementById('paymentProof');
    if (proofInput) {
        proofInput.value = '';
    }
    const noteInput = document.getElementById('paymentNote');
    if (noteInput) {
        noteInput.value = '';
    }
    const preview = document.getElementById('paymentProofPreview');
    if (preview) {
        preview.innerHTML = '';
    }
}

function handlePaymentProofUpload(input) {
    const file = input.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        paymentProofData = e.target.result;
        const preview = document.getElementById('paymentProofPreview');
        if (preview) {
            preview.innerHTML = `
                <img src="${paymentProofData}" style="max-width: 100%; max-height: 200px; border-radius: 10px; border: 2px solid var(--border-color);">
                <button type="button" onclick="removePaymentProof()" style="margin-top: 10px; padding: 5px 10px; background: var(--danger-color); color: white; border: none; border-radius: 5px; cursor: pointer;">
                    <i class="fas fa-times"></i> Hapus
                </button>
            `;
        }
    };
    reader.readAsDataURL(file);
}

function removePaymentProof() {
    paymentProofData = null;
    const proofInput = document.getElementById('paymentProof');
    if (proofInput) {
        proofInput.value = '';
    }
    const preview = document.getElementById('paymentProofPreview');
    if (preview) {
        preview.innerHTML = '';
    }
}

async function confirmPayment() {
    if (!currentTransaction) {
        if (typeof showNotification === 'function') {
            showNotification('error', 'Tidak ada transaksi yang dipilih!');
        } else {
            if (typeof showNotification === 'function') {
                showNotification('warning', 'Tidak ada transaksi yang dipilih!');
            } else {
                alert('Tidak ada transaksi yang dipilih!');
            }
        }
        return;
    }
    
    const confirmBtn = document.getElementById('confirmPaymentBtn');
    if (!confirmBtn) return;
    
    const originalText = confirmBtn.innerHTML;
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';
    
    try {
        const noteInput = document.getElementById('paymentNote');
        const paymentNote = noteInput ? noteInput.value.trim() : '';
        
        // Get transaction ID (support both id and _id)
        const transactionId = currentTransaction.id || currentTransaction._id || currentTransaction;
        if (!transactionId) {
            throw new Error('Transaction ID tidak ditemukan!');
        }
        
        const response = await transactionsAPI.confirmPayment(
            transactionId,
            paymentProofData,
            paymentNote || null
        );
        
        if (response.success) {
            if (typeof showNotification === 'function') {
                showNotification('info', 'Menunggu admin konfirmasi pembayaran kamu.', 'Pembayaran Dikirim', 8000);
            } else {
                alert('Menunggu admin konfirmasi pembayaran kamu.');
            }
            closePaymentModal();
            currentTransaction = null;
            
            // Reload user info
            try {
                const userResponse = await authAPI.getCurrentUser();
                if (userResponse.success) {
                    currentUser = userResponse.user;
                    document.getElementById('userCoins').textContent = userResponse.user.coins;
                }
            } catch (err) {
                console.error('Error reloading user:', err);
            }
        } else {
            throw new Error(response.message || 'Gagal mengonfirmasi pembayaran!');
        }
    } catch (error) {
        console.error('Confirm payment error:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', error.message || 'Gagal mengonfirmasi pembayaran!');
        } else {
            if (typeof showNotification === 'function') {
                showNotification('error', error.message || 'Gagal mengonfirmasi pembayaran!');
            } else {
                alert(error.message || 'Gagal mengonfirmasi pembayaran!');
            }
        }
    } finally {
        confirmBtn.disabled = false;
        confirmBtn.innerHTML = originalText;
    }
}

// Handle QRIS image error
function handleQRISError(transactionId) {
    const img = document.getElementById(`qrisImage-${transactionId}`);
    const fallback = document.getElementById(`qrisFallback-${transactionId}`);
    
    if (img) {
        img.style.display = 'none';
    }
    if (fallback) {
        fallback.style.display = 'block';
    }
    
    // Try alternative paths
    if (img) {
        const alternativePaths = [
            'qris.png',
            './qris.png',
            '/qris.png',
            'images/qris.png',
            'assets/qris.png'
        ];
        
        let currentIndex = 0;
        const tryNextPath = () => {
            if (currentIndex < alternativePaths.length) {
                img.src = alternativePaths[currentIndex];
                currentIndex++;
            }
        };
        
        img.onerror = tryNextPath;
        tryNextPath();
    }
}

// Close modal when clicking outside
document.addEventListener('click', function(e) {
    const modal = document.getElementById('paymentModal');
    if (modal && e.target === modal) {
        closePaymentModal();
    }
});
