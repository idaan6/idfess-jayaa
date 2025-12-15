// Create Post Functions
let selectedMedia = {
    photo: null,
    video: null,
    audio: null,
    file: null
};

// Voice Recording Variables
let mediaRecorder = null;
let audioChunks = [];
let recordingStartTime = null;
let recordingTimer = null;
let audioStream = null;
let currentMimeType = 'audio/webm'; // Store mimeType for blob creation

// Initialize Create Post Page
document.addEventListener('DOMContentLoaded', async function() {
    const auth = await checkAuth();
    if (!auth) return;
    
    // Update user info in nav
    document.getElementById('navUsername').textContent = currentUser.username;
    document.getElementById('userCoins').textContent = currentUser.coins;
    document.getElementById('remainingCoins').textContent = currentUser.coins;
    
    // Load announcement
    await loadAnnouncement();
    
    // Load unread count
    await loadUnreadCount();
    
    // Refresh unread count every 30 seconds
    setInterval(loadUnreadCount, 30000);
});

async function loadAnnouncement() {
    try {
        const response = await announcementAPI.get();
        const banner = document.getElementById('announcementBanner');
        if (response.success && response.announcement && response.announcement.text) {
            document.getElementById('announcementText').textContent = response.announcement.text;
            banner.style.display = 'block';
            if (response.announcement.color) {
                banner.style.backgroundColor = response.announcement.color;
            }
        } else {
            banner.style.display = 'none';
        }
    } catch (error) {
        console.error('Error loading announcement:', error);
    }
}

function closeAnnouncement() {
    document.getElementById('announcementBanner').style.display = 'none';
}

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

function handleCategoryChange() {
    // Category change handler - no special action needed
}

function handleFileSelect(type, input) {
    const file = input.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(e) {
        selectedMedia[type] = {
            file: file,
            dataUrl: e.target.result
        };
        updateMediaPreview();
    };
    reader.readAsDataURL(file);
}

// Voice Recording Functions
async function toggleVoiceRecording() {
    try {
        console.log('toggleVoiceRecording called');
        const voiceNoteBtn = document.getElementById('voiceNoteBtn');
        const voiceRecordingUI = document.getElementById('voiceRecordingUI');
        
        if (!voiceNoteBtn) {
            console.error('voiceNoteBtn not found');
            showNotification('error', 'Tombol voice note tidak ditemukan!', 'Error');
            return;
        }
        
        if (!voiceRecordingUI) {
            console.error('voiceRecordingUI not found');
            showNotification('error', 'UI rekaman tidak ditemukan!', 'Error');
            return;
        }
        
        // Check if MediaRecorder is supported
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showNotification('error', 'Browser tidak mendukung rekaman audio. Gunakan browser modern seperti Chrome, Firefox, atau Edge.', 'Error');
            return;
        }
        
        // Check if we're on HTTPS or localhost (required for getUserMedia)
        if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
            showNotification('warning', 'Rekaman audio memerlukan HTTPS. Gunakan localhost untuk development atau HTTPS untuk production.', 'Warning');
            // Continue anyway, might work in some browsers
        }
        
        if (mediaRecorder && mediaRecorder.state === 'recording') {
            // If already recording, stop it
            stopVoiceRecording();
        } else {
            // Start recording
            await startVoiceRecording();
        }
    } catch (error) {
        console.error('Error in toggleVoiceRecording:', error);
        if (typeof showNotification === 'function') {
            showNotification('error', 'Terjadi kesalahan saat memulai rekaman: ' + error.message, 'Error');
        } else {
            alert('Error: ' + error.message);
        }
    }
}

async function startVoiceRecording() {
    try {
        console.log('startVoiceRecording called');
        
        // Check if MediaRecorder is supported
        if (!window.MediaRecorder) {
            throw new Error('MediaRecorder tidak didukung di browser ini');
        }
        
        // Request microphone access with better error handling
        console.log('Requesting microphone access...');
        
        // Try to enumerate devices first to check if microphone exists
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const audioInputs = devices.filter(device => device.kind === 'audioinput');
            console.log('Available audio input devices:', audioInputs.length);
            
            if (audioInputs.length === 0) {
                throw new Error('Tidak ada mikrofon yang terdeteksi. Pastikan mikrofon terhubung dan driver sudah terinstall.');
            }
        } catch (enumError) {
            console.warn('Could not enumerate devices:', enumError);
            // Continue anyway, might work
        }
        
        // Request microphone with specific constraints
        const constraints = {
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            }
        };
        
        audioStream = await navigator.mediaDevices.getUserMedia(constraints);
        console.log('Microphone access granted');
        
        // Try different mime types for compatibility
        currentMimeType = 'audio/webm;codecs=opus';
        if (!MediaRecorder.isTypeSupported(currentMimeType)) {
            currentMimeType = 'audio/webm';
            if (!MediaRecorder.isTypeSupported(currentMimeType)) {
                currentMimeType = 'audio/mp4';
                if (!MediaRecorder.isTypeSupported(currentMimeType)) {
                    currentMimeType = 'audio/webm'; // Use default
                }
            }
        }
        
        console.log('Using mimeType:', currentMimeType);
        
        // Create MediaRecorder
        const options = { mimeType: currentMimeType };
        mediaRecorder = new MediaRecorder(audioStream, options);
        
        audioChunks = [];
        
        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                audioChunks.push(event.data);
            }
        };
        
        mediaRecorder.onstop = () => {
            console.log('Recording stopped, processing audio...');
            // Convert audio chunks to blob
            const audioBlob = new Blob(audioChunks, { type: currentMimeType });
            
            // Convert blob to base64
            const reader = new FileReader();
            reader.onload = function(e) {
                selectedMedia.audio = {
                    file: audioBlob,
                    dataUrl: e.target.result
                };
                showVoicePreview(e.target.result);
            };
            reader.readAsDataURL(audioBlob);
            
            // Stop all tracks
            if (audioStream) {
                audioStream.getTracks().forEach(track => track.stop());
                audioStream = null;
            }
        };
        
        // Start recording
        mediaRecorder.start();
        recordingStartTime = Date.now();
        
        // Update UI
        const voiceNoteBtn = document.getElementById('voiceNoteBtn');
        const voiceRecordingUI = document.getElementById('voiceRecordingUI');
        const recordingControls = voiceRecordingUI.querySelector('.voice-recording-controls');
        const recordingPreview = document.getElementById('voiceRecordingPreview');
        
        voiceNoteBtn.classList.add('recording');
        voiceNoteBtn.innerHTML = '<i class="fas fa-microphone"></i> Recording...';
        voiceRecordingUI.style.display = 'block';
        recordingControls.style.display = 'flex';
        recordingPreview.style.display = 'none';
        
        // Start timer
        startRecordingTimer();
        
        showNotification('info', 'Rekaman dimulai. Klik Stop untuk mengakhiri.', 'Voice Recording');
    } catch (error) {
        console.error('Error accessing microphone:', error);
        
        let errorMessage = 'Tidak dapat mengakses mikrofon. ';
        
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
            errorMessage += 'Izin mikrofon ditolak. Silakan berikan izin di pengaturan browser.';
        } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
            errorMessage += 'Mikrofon tidak ditemukan. Pastikan:\n';
            errorMessage += '1. Mikrofon terhubung ke komputer\n';
            errorMessage += '2. Driver mikrofon sudah terinstall\n';
            errorMessage += '3. Mikrofon tidak digunakan aplikasi lain\n';
            errorMessage += '4. Cek pengaturan Windows untuk memastikan mikrofon aktif';
        } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
            errorMessage += 'Mikrofon sedang digunakan aplikasi lain. Tutup aplikasi lain yang menggunakan mikrofon.';
        } else if (error.name === 'OverconstrainedError' || error.name === 'ConstraintNotSatisfiedError') {
            errorMessage += 'Mikrofon tidak mendukung fitur yang diperlukan.';
        } else {
            errorMessage += `Error: ${error.message || error.name}`;
        }
        
        // Show detailed error
        if (typeof showNotification === 'function') {
            showNotification('error', errorMessage, 'Error Mikrofon');
        } else {
            alert(errorMessage);
        }
        
        // Reset UI
        const voiceNoteBtn = document.getElementById('voiceNoteBtn');
        if (voiceNoteBtn) {
            voiceNoteBtn.classList.remove('recording');
            voiceNoteBtn.innerHTML = '<i class="fas fa-microphone"></i> Voice Note';
        }
        
        const voiceRecordingUI = document.getElementById('voiceRecordingUI');
        if (voiceRecordingUI) {
            voiceRecordingUI.style.display = 'none';
        }
    }
}

function stopVoiceRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
        
        // Stop timer
        if (recordingTimer) {
            clearInterval(recordingTimer);
            recordingTimer = null;
        }
        
        // Update UI
        const voiceNoteBtn = document.getElementById('voiceNoteBtn');
        const recordingControls = document.querySelector('.voice-recording-controls');
        
        voiceNoteBtn.classList.remove('recording');
        voiceNoteBtn.innerHTML = '<i class="fas fa-microphone"></i> Voice Note';
        recordingControls.style.display = 'none';
        
        showNotification('success', 'Rekaman selesai. Preview audio tersedia.', 'Voice Recording');
    }
}

function cancelVoiceRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
    }
    
    // Stop all tracks
    if (audioStream) {
        audioStream.getTracks().forEach(track => track.stop());
        audioStream = null;
    }
    
    // Clear recording
    audioChunks = [];
    mediaRecorder = null;
    recordingStartTime = null;
    
    // Stop timer
    if (recordingTimer) {
        clearInterval(recordingTimer);
        recordingTimer = null;
    }
    
    // Reset UI
    const voiceNoteBtn = document.getElementById('voiceNoteBtn');
    const voiceRecordingUI = document.getElementById('voiceRecordingUI');
    const recordingPreview = document.getElementById('voiceRecordingPreview');
    
    voiceNoteBtn.classList.remove('recording');
    voiceNoteBtn.innerHTML = '<i class="fas fa-microphone"></i> Voice Note';
    voiceRecordingUI.style.display = 'none';
    recordingPreview.style.display = 'none';
    
    // Clear selected audio
    selectedMedia.audio = null;
    
    showNotification('info', 'Rekaman dibatalkan.', 'Voice Recording');
}

function removeVoiceRecording() {
    selectedMedia.audio = null;
    
    const voiceRecordingUI = document.getElementById('voiceRecordingUI');
    const recordingPreview = document.getElementById('voiceRecordingPreview');
    
    voiceRecordingUI.style.display = 'none';
    recordingPreview.style.display = 'none';
    
    updateMediaPreview();
}

function showVoicePreview(audioDataUrl) {
    const recordingPreview = document.getElementById('voiceRecordingPreview');
    const recordedAudio = document.getElementById('recordedAudio');
    
    recordedAudio.src = audioDataUrl;
    recordingPreview.style.display = 'flex';
    
    updateMediaPreview();
}

function startRecordingTimer() {
    const timeDisplay = document.getElementById('recordingTime');
    
    recordingTimer = setInterval(() => {
        if (recordingStartTime) {
            const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
            const minutes = Math.floor(elapsed / 60);
            const seconds = elapsed % 60;
            timeDisplay.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        }
    }, 1000);
}

function updateMediaPreview() {
    const preview = document.getElementById('mediaPreview');
    preview.innerHTML = '';
    
    if (selectedMedia.photo) {
        const img = document.createElement('img');
        img.src = selectedMedia.photo.dataUrl;
        img.className = 'preview-image';
        const removeBtn = document.createElement('button');
        removeBtn.innerHTML = '<i class="fas fa-times"></i>';
        removeBtn.className = 'remove-media';
        removeBtn.onclick = () => {
            selectedMedia.photo = null;
            document.getElementById('photoUpload').value = '';
            updateMediaPreview();
        };
        const previewItem = document.createElement('div');
        previewItem.className = 'preview-item';
        previewItem.appendChild(img);
        previewItem.appendChild(removeBtn);
        preview.appendChild(previewItem);
    }
    
    if (selectedMedia.video) {
        const video = document.createElement('video');
        video.src = selectedMedia.video.dataUrl;
        video.controls = true;
        video.className = 'preview-video';
        const removeBtn = document.createElement('button');
        removeBtn.innerHTML = '<i class="fas fa-times"></i>';
        removeBtn.className = 'remove-media';
        removeBtn.onclick = () => {
            selectedMedia.video = null;
            document.getElementById('videoUpload').value = '';
            updateMediaPreview();
        };
        const previewItem = document.createElement('div');
        previewItem.className = 'preview-item';
        previewItem.appendChild(video);
        previewItem.appendChild(removeBtn);
        preview.appendChild(previewItem);
    }
    
    if (selectedMedia.audio) {
        const audio = document.createElement('audio');
        audio.src = selectedMedia.audio.dataUrl;
        audio.controls = true;
        audio.className = 'preview-audio';
        const removeBtn = document.createElement('button');
        removeBtn.innerHTML = '<i class="fas fa-times"></i>';
        removeBtn.className = 'remove-media';
        removeBtn.onclick = () => {
            selectedMedia.audio = null;
            document.getElementById('audioUpload').value = '';
            updateMediaPreview();
        };
        const previewItem = document.createElement('div');
        previewItem.className = 'preview-item';
        previewItem.appendChild(audio);
        previewItem.appendChild(removeBtn);
        preview.appendChild(previewItem);
    }
    
    if (selectedMedia.file) {
        const fileInfo = document.createElement('div');
        fileInfo.className = 'preview-file';
        const fileName = selectedMedia.file.file.name;
        const fileSize = (selectedMedia.file.file.size / 1024 / 1024).toFixed(2);
        const fileIcon = getFileIcon(fileName);
        fileInfo.innerHTML = `
            <i class="${fileIcon}"></i>
            <div class="file-details">
                <div class="file-name">${fileName}</div>
                <div class="file-size">${fileSize} MB</div>
            </div>
        `;
        const removeBtn = document.createElement('button');
        removeBtn.innerHTML = '<i class="fas fa-times"></i>';
        removeBtn.className = 'remove-media';
        removeBtn.onclick = () => {
            selectedMedia.file = null;
            document.getElementById('fileUpload').value = '';
            updateMediaPreview();
        };
        const previewItem = document.createElement('div');
        previewItem.className = 'preview-item';
        previewItem.appendChild(fileInfo);
        previewItem.appendChild(removeBtn);
        preview.appendChild(previewItem);
    }
}

function getFileIcon(fileName) {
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

async function handlePostSubmit(event) {
    event.preventDefault();
    
    const submitButton = document.getElementById('submitPostBtn');
    const submitBtnText = document.getElementById('submitBtnText');
    const originalButtonText = submitBtnText ? submitBtnText.innerHTML : submitButton.textContent;
    
    submitButton.disabled = true;
    submitButton.style.opacity = '0.6';
    submitButton.style.cursor = 'not-allowed';
    
    if (submitBtnText) {
        submitBtnText.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memposting...';
    } else {
        submitButton.textContent = 'Memposting...';
    }
    
    try {
        const content = document.getElementById('postContent').value.trim();
        if (!content) {
            showNotification('warning', 'Konten tidak boleh kosong!');
            submitButton.disabled = false;
            if (submitBtnText) {
                submitBtnText.innerHTML = originalButtonText;
            } else {
                submitButton.textContent = originalButtonText;
            }
            submitButton.style.opacity = '1';
            submitButton.style.cursor = 'pointer';
            return;
        }
        
        // Validate URL in content
        const urlPattern = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}[^\s]*)/gi;
        if (urlPattern.test(content)) {
            showNotification('error', 'Posting URL tidak diperbolehkan! Silakan hapus URL dari konten Anda.');
            submitButton.disabled = false;
            if (submitBtnText) {
                submitBtnText.innerHTML = originalButtonText;
            } else {
                submitButton.textContent = originalButtonText;
            }
            submitButton.style.opacity = '1';
            submitButton.style.cursor = 'pointer';
            return;
        }
        
        const categoryInput = document.querySelector('input[name="category"]:checked');
        if (!categoryInput) {
            showNotification('warning', 'Pilih kategori terlebih dahulu!');
            submitButton.disabled = false;
            if (submitBtnText) {
                submitBtnText.innerHTML = originalButtonText;
            } else {
                submitButton.textContent = originalButtonText;
            }
            submitButton.style.opacity = '1';
            submitButton.style.cursor = 'pointer';
            return;
        }
        
        const category = categoryInput.value;
        
        // Store old coins before posting
        const oldCoins = currentUser.coins || 0;
        
        // Prepare media (for backward compatibility with base64)
        const media = {
            photo: selectedMedia.photo ? selectedMedia.photo.dataUrl : null,
            video: selectedMedia.video ? selectedMedia.video.dataUrl : null,
            audio: selectedMedia.audio ? selectedMedia.audio.dataUrl : null
        };
        
        // Use file upload if file is selected, otherwise use base64
        const fileToUpload = selectedMedia.file ? selectedMedia.file.file : null;
        const response = await postsAPI.create(content, media, category, fileToUpload);
        
        if (response.success) {
            // Update coins display
            if (response.user) {
                currentUser = response.user;
                document.getElementById('userCoins').textContent = response.user.coins;
                document.getElementById('remainingCoins').textContent = response.user.coins;
            }
            
            // Reset form
            document.getElementById('postForm').reset();
            selectedMedia = { photo: null, video: null, audio: null, file: null };
            
            // Reset voice recording UI
            const voiceRecordingUI = document.getElementById('voiceRecordingUI');
            const recordingPreview = document.getElementById('voiceRecordingPreview');
            const voiceNoteBtn = document.getElementById('voiceNoteBtn');
            if (voiceRecordingUI) voiceRecordingUI.style.display = 'none';
            if (recordingPreview) recordingPreview.style.display = 'none';
            if (voiceNoteBtn) {
                voiceNoteBtn.classList.remove('recording');
                voiceNoteBtn.innerHTML = '<i class="fas fa-microphone"></i> Voice Note';
            }
            
            // Stop any active recording
            if (mediaRecorder && mediaRecorder.state === 'recording') {
                mediaRecorder.stop();
            }
            if (audioStream) {
                audioStream.getTracks().forEach(track => track.stop());
                audioStream = null;
            }
            if (recordingTimer) {
                clearInterval(recordingTimer);
                recordingTimer = null;
            }
            
            updateMediaPreview();
            handleCategoryChange(); // Reset category display
            
            // Show success notification
            const newCoins = response.user ? response.user.coins : oldCoins;
            const coinsDeducted = oldCoins - newCoins;
            showNotification('success', `idFess berhasil terpost! Koin terpotong: ${coinsDeducted} koin`);
            
            // Redirect to dashboard after 1 second
            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1500);
        } else {
            throw new Error(response.message || 'Gagal memposting idFess!');
        }
    } catch (error) {
        console.error('Error posting:', error);
        showNotification('error', error.message || 'Gagal memposting idFess! Silakan coba lagi.');
    } finally {
        // Re-enable button
        submitButton.disabled = false;
        if (submitBtnText) {
            submitBtnText.innerHTML = originalButtonText;
        } else {
            submitButton.textContent = originalButtonText;
        }
        submitButton.style.opacity = '1';
        submitButton.style.cursor = 'pointer';
    }
}

