# 📱 Google Play Store Publishing Guide for NOVA AI Assistant

Aapke NOVA AI Assistant ko Google Play Store par publish karne ke do sabse aasan aur official tarike hain:
1. **Method 1 (Recommended & Easiest): Google Bubblewrap / TWA (Trusted Web Activity)**
2. **Method 2 (Full Native Android Studio): Capacitor**

Dono tarike aapke banaye gaye PWA (`manifest.json`, `sw.js`, icons) ka use karke Play Store compliant **`.aab` (Android App Bundle)** aur **`.apk`** generate karte hain.

---

## 🚀 Method 1: Google Bubblewrap (Fastest & Official Google Tool)

Bubblewrap Google Chrome team ka official open-source tool hai jo kisi bhi PWA ko Play Store release ke liye ready Android app me convert kar deta hai.

### Prerequisites:
1. **Node.js** (Installed on your computer)
2. **Java JDK 17 or 21**
3. **Android SDK & Command Line Tools** (Bubblewrap can auto-install this for you)

### Step 1: Install Bubblewrap CLI
Open your terminal (PowerShell or Command Prompt):
```bash
npm install -g @bubblewrap/cli
```

### Step 2: Initialize Android Project
Aapka NOVA AI Assistant backend host ho (e.g. Render, Railway, Vercel, VPS, ya local domain):
```bash
bubblewrap init --manifest="https://your-domain.com/static/manifest.json"
```
*Note: Agar aap test kar rahe hain, to ngrok ya Cloudflare tunnel use karke local server (`http://127.0.0.1:8000`) ko public URL de sakte hain.*

Bubblewrap aapse prompt karega:
- **Application Name**: NOVA AI Assistant
- **Package ID**: `com.nova.aiassistant`
- **Display Mode**: `standalone` (Isse phone par browser address bar gayab ho jayegi aur pure native app feel aayega)
- **KeyStore generation**: Bubblewrap aapse password mangega aur `.keystore` create kar dega (Is password aur file ko sambhal kar rakhein).

### Step 3: Build Signed Play Store Bundle (`.aab`)
```bash
bubblewrap build
```
Yeh command run hone par aapko **`app-release-bundle.aab`** file milegi.
👉 **Yahi `.aab` file aapko Google Play Console me upload karni hoti hai!**

### Step 4: Digital Asset Links Setup (No Address Bar)
Google Play Store policy ke mutabiq, aapke domain ke root me `.well-known/assetlinks.json` hona chahiye jo Bubblewrap aapko provide karta hai:
FastAPI me isko serve karne ke liye ek simple endpoint add kar sakte hain:
```python
@app.get("/.well-known/assetlinks.json")
def asset_links():
    return FileResponse(".well-known/assetlinks.json")
```

---

## ⚡ Method 2: Capacitor (Native Android Project in Android Studio)

Agar aap app ko offline package banana chahte hain jisme frontend direct phone ke andar bundle ho:

### Step 1: Install Capacitor in Frontend
```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "NOVA AI Assistant" "com.nova.aiassistant" --web-dir="backend/static"
```

### Step 2: Add Android Platform
```bash
npx cap add android
```

### Step 3: Sync Assets
```bash
npx cap sync
```

### Step 4: Open in Android Studio & Build APK/AAB
```bash
npx cap open android
```
Android Studio open hone ke baad:
1. **Build** menu par click karein.
2. **Generate Signed Bundle / APK** select karein.
3. **Android App Bundle (.aab)** choose karein aur keystore select karein.
4. "Release" build generate ho jayegi!

---

## 📋 Google Play Console Submission Checklist

Jab aapka `.aab` ready ho jaye:

1. **Google Play Console Account**:
   - [play.google.com/console](https://play.google.com/console) par $25 one-time developer registration fee pay karein.
2. **Create App**:
   - App Name: `NOVA AI Assistant - Smart Scheduler`
   - Default language: English / Hindi
   - App or Game: App
   - Free or Paid: Free
3. **Store Listing Details**:
   - **Short description (80 chars)**: Personal AI Assistant with smart natural language scheduling and voice notes.
   - **Full description**:
     > NOVA is your personal AI companion and smart scheduler. Speak or type in natural language or Hinglish to plan your day, auto-breakdown tasks into actionable subtasks, take AI-powered notes, and track your daily productivity analytics.
   - **App Icon**: `backend/static/icons/icon-512.png` (512x512 PNG, already generated for you!)
   - **Feature Graphic**: 1024x500 banner image.
   - **Screenshots**: At least 4 screenshots (Tasks tab, AI Chat tab, Notes tab, Analytics tab).
4. **App Content & Privacy Policy**:
   - Complete Data Safety form (Declare that tasks/notes are stored securely in database).
5. **Upload `.aab`**:
   - **Release > Production** (or Closed Testing) me jakar `app-release-bundle.aab` upload karein.
   - "Review and release" par click karein.
   - 2-4 din me Google review ke baad aapka app Play Store par LIVE ho jayega! 🎉
