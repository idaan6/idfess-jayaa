# 🚀 Setup Render.com untuk idFess

## Langkah-langkah Deployment ke Render

### 1. Persiapan (5 menit)

#### A. Pastikan Repository di GitHub
```bash
# Jika belum ada git repository
git init
git add .
git commit -m "Initial commit - Ready for Render"
git branch -M main

# Push ke GitHub (buat repository baru di GitHub dulu)
git remote add origin https://github.com/username/repository-name.git
git push -u origin main
```

#### B. Setup MongoDB Atlas (Jika belum)
1. Daftar di https://www.mongodb.com/cloud/atlas
2. Buat cluster FREE
3. Buat database user
4. Network Access: Allow `0.0.0.0/0`
5. Copy connection string

### 2. Setup Render.com (10 menit)

#### A. Daftar & Login
1. Buka https://render.com
2. Sign up dengan GitHub (recommended)
3. Authorize Render untuk akses GitHub

#### B. Create Web Service
1. Klik **"New +"** → **"Web Service"**
2. Connect GitHub repository
3. Pilih repository Anda
4. Klik **"Connect"**

#### C. Configure Service

**Basic Settings:**
```
Name: idfess (atau nama lain)
Region: Singapore (atau terdekat)
Branch: main
Root Directory: (kosongkan)
Environment: Node
```

**Build & Deploy:**
```
Build Command: npm install
Start Command: npm start
```

**Plan:**
- Pilih **"Free"** (750 jam/bulan, cukup untuk 24/7)

#### D. Environment Variables

Klik **"Advanced"** → **"Environment Variables"**, tambahkan:

**Required:**
```
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/idfess?retryWrites=true&w=majority
JWT_SECRET=ubah_dengan_random_string_yang_sangat_aman_dan_panjang
NODE_ENV=production
```

**Untuk MongoDB Atlas:**
```
MONGODB_SSL=true
MONGODB_TLS=true
```

**Opsional (untuk Telegram):**
```
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_CHAT_ID=your_telegram_chat_id
```

**Catatan:** `PORT` tidak perlu di-set, Render otomatis set.

#### E. Persistent Disk (PENTING!)

1. Scroll ke bawah ke **"Disk"** section
2. Klik **"Add Disk"**
3. Configure:
   ```
   Name: idfess-storage
   Mount Path: /uploads
   Size: 1 GB (free tier)
   ```
4. Klik **"Save"**

**Mengapa penting?**
- Tanpa persistent disk, file upload akan hilang saat restart
- Dengan persistent disk, file upload tersimpan permanen

#### F. Deploy!

1. Klik **"Create Web Service"**
2. Tunggu build selesai (2-5 menit)
3. Dapatkan URL: `https://your-app.onrender.com`

### 3. Post-Deployment Setup

#### A. Verifikasi Deployment
1. Buka URL yang diberikan Render
2. Test register user baru
3. Test login
4. Test create post dengan file upload
5. Verifikasi file masih ada setelah refresh

#### B. Custom Domain (Opsional)
1. Di Render Dashboard → Settings
2. Scroll ke **"Custom Domains"**
3. Klik **"Add Custom Domain"**
4. Masukkan domain Anda
5. Setup DNS sesuai instruksi Render

### 4. Auto-Deploy Setup

Render otomatis deploy saat push ke GitHub:
1. Di Render Dashboard → Settings
2. Pastikan **"Auto-Deploy"** enabled
3. Set branch: `main` (atau branch utama Anda)

Sekarang setiap push ke GitHub akan otomatis deploy!

## 🔧 Konfigurasi yang Sudah Disiapkan

### ✅ File yang Sudah Dikonfigurasi:

1. **render.yaml** - Konfigurasi Render
   - Build command: `npm install`
   - Start command: `npm start`
   - Persistent disk: 1GB di `/uploads`

2. **server.js** - Sudah dikonfigurasi untuk:
   - Listen pada `0.0.0.0` (bukan localhost)
   - Port menggunakan `process.env.PORT`
   - Upload directory menggunakan persistent disk path
   - Static files serving

3. **package.json** - Start script sudah benar

## ⚠️ Troubleshooting

### Error: Build Failed
**Solusi:**
- Cek logs di Render Dashboard
- Pastikan semua dependencies ada di `package.json`
- Pastikan Node.js version compatible

### Error: MongoDB Connection Failed
**Solusi:**
- Pastikan `MONGODB_URI` benar
- Pastikan Network Access di MongoDB Atlas allow `0.0.0.0/0`
- Set `MONGODB_SSL=true` dan `MONGODB_TLS=true`

### Error: File Upload Tidak Tersimpan
**Solusi:**
- Pastikan persistent disk sudah di-setup
- Mount path harus: `/uploads`
- Cek logs untuk error file system

### Error: Port Already in Use
**Solusi:**
- Render otomatis set PORT
- Jangan hardcode port di code
- Pastikan menggunakan `process.env.PORT || 3000`

### Service Sleep (Free Tier)
**Solusi:**
- Free tier sleep setelah 15 menit idle
- Request pertama akan wake up (butuh 30-60 detik)
- Untuk production, upgrade ke paid plan ($7/bulan)

## 📊 Render Free Tier Limits

- **750 jam/bulan** - Cukup untuk 1 service 24/7
- **512 MB RAM** - Cukup untuk aplikasi ini
- **1 GB Persistent Disk** - Untuk file upload
- **100 GB bandwidth/month** - Cukup untuk traffic normal
- **Auto-sleep** - Sleep setelah 15 menit idle (wake up otomatis)

## 💡 Tips

1. **Monitoring**: Gunakan Render logs untuk monitoring
2. **Backup**: Setup MongoDB Atlas backup (gratis)
3. **Custom Domain**: Gunakan custom domain untuk branding
4. **Upgrade**: Jika traffic tinggi, upgrade ke paid plan ($7/bulan)

## ✅ Checklist Deployment

- [ ] Repository sudah di GitHub
- [ ] MongoDB Atlas sudah setup
- [ ] Render account sudah dibuat
- [ ] Web Service sudah dibuat
- [ ] Environment variables sudah di-set
- [ ] Persistent disk sudah di-setup (1GB, mount: /uploads)
- [ ] Build berhasil
- [ ] Service running
- [ ] Test register user
- [ ] Test login
- [ ] Test create post
- [ ] Test file upload
- [ ] Verifikasi file tidak hilang setelah refresh

## 🎉 Selesai!

Setelah semua checklist selesai, aplikasi Anda sudah live di Render!

URL: `https://your-app.onrender.com`

---

**Support:**
- Render Docs: https://render.com/docs
- Render Status: https://status.render.com
- Render Community: https://community.render.com

