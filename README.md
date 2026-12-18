# NOVA AI Assistant & Smart Task Scheduler

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)
![Gemini](https://img.shields.io/badge/AI-Gemini%20%7C%20Groq%20%7C%20OpenAI-4285F4?style=for-the-badge)
![Razorpay](https://img.shields.io/badge/Payments-Razorpay%20%2B%20UPI-02042B?style=for-the-badge&logo=razorpay&logoColor=white)

A production-oriented, full-stack **AI Productivity Assistant & Smart Task Scheduler** built with **FastAPI**, **SQLAlchemy**, **multi-provider LLMs**, **OTP authentication**, **dual-mode payment verification**, and an **installable Progressive Web App (PWA)** ready for Android packaging.

🔗 **Live Demo:** [https://nova-ai-assistant-p0de.onrender.com](https://nova-ai-assistant-p0de.onrender.com)  
📱 **Android / Play Store Packaging:** [PLAYSTORE_GUIDE.md](PLAYSTORE_GUIDE.md)

---

## UI Screenshots

| Calendar & Smart Scheduler | Productivity Analytics |
| :---: | :---: |
| ![Calendar & Smart Scheduler](screenshots/calendar-scheduler.jpg) | ![Productivity Analytics](screenshots/analytics-dashboard.jpg) |

| NOVA AI Companion | Jarvis 3D Live Voice (Dark Mode) |
| :---: | :---: |
| ![NOVA AI Companion](screenshots/ai-companion.jpg) | ![Jarvis 3D Live Voice](screenshots/jarvis-voice-dark.png) |

---

## Key Features

### 1. AI Companion & Smart Productivity
- **Natural Language Task Parsing:** Converts plain-text or Hinglish/Hindi prompts into structured tasks with dates, times, priorities, and categories.
- **AI Subtask Breakdown & Daily Briefing:** Breaks complex goals into actionable steps and generates personalized daily productivity briefings.
- **Multi-Provider LLM Router (`backend/ai_service.py`):** Automatically detects and configures **Google Gemini**, **Groq**, **OpenRouter**, or **OpenAI** from environment keys, with a built-in heuristic NLP fallback.
- **Full Bilingual Support (English & Hindi):** Complete localization across HTML, dynamic JavaScript views, and AI responses.

### 2. Multi-Mode Authentication & Security
- **Email + 6-Digit OTP & Phone + 6-Digit OTP:** Bcrypt-hashed OTPs with 5-minute expiration, single-use enforcement, and 5-attempt rate limiting.
- **Strict Password Auth & Reset:** Enforces email/phone format validation, password length checks, and OTP-verified password resets.
- **Role-Based Access Control:** JWT-based authentication (`PyJWT`) with a dedicated `get_current_admin_user` FastAPI dependency.

### 3. Dual-Mode PRO Subscription & Payment Verification
- **Mode A — Automated Razorpay Checkout:** Creates INR orders (`amount * 100` paise) and verifies `razorpay_signature` via HMAC before unlocking PRO (`UPI`, `Cards`, `Net Banking`).
- **Mode B — Direct UPI QR / Bank Transfer (24-Hour Verification):**
  - Generates dynamic `upi://pay` deep-links and scannable QR codes from environment-configured merchant details.
  - Validates 12-digit UTRs (blocking dummy patterns and duplicate submissions) alongside required screenshot proof uploads.
  - Queues submissions as `pending_verification` and unlocks PRO only after verification in the **Admin Approvals** dashboard (`Approve` / `Decline`).

### 4. Productivity Suite & Installable PWA
- **Workspace Tools:** Tasks (Kanban Board & Eisenhower Matrix), Smart Markdown Notes, Sticky Notes, Habit Streaks & XP, Subscriptions Tracker, and Analytics.
- **UI & Offline Support:** Pure Black Dark Mode (`#000000`) & Light Mode, responsive mobile navigation, Web App Manifest, and Service Worker (`sw.js`).

---

## System Architecture

```text
┌──────────────────────────────┐        HTTPS / JSON + Multipart
│  PWA Frontend (Vanilla JS)   │ ─────────────────────────────────┐
│  • Installable Web & Android │                                  ▼
│  • Razorpay SDK + QRCode.js  │                   ┌──────────────────────────────┐
└──────────────────────────────┘                   │   FastAPI Backend (main.py)  │
                                                   │  • Auth / OTP / JWT (auth.py)│
┌──────────────────────────────┐                   │  • AI Router (ai_service.py) │
│  External Integrations       │ ◄───────────────► │  • Payments & Admin APIs     │
│  • Gemini / Groq / OpenAI    │                   └──────────────┬───────────────┘
│  • Razorpay Orders & Verify  │                                  │
│  • SMTP / Twilio (Optional)  │                                  ▼
└──────────────────────────────┘                   ┌──────────────────────────────┐
                                                   │  SQLite + SQLAlchemy ORM     │
                                                   │  Users, Tasks, OTP, Payments │
                                                   └──────────────────────────────┘
```

---

## Core API Highlights

| Module | Endpoint | Description |
| :--- | :--- | :--- |
| **Auth & OTP** | `POST /auth/otp/send`, `POST /auth/otp/verify` | Send & verify 6-digit Email/Phone OTPs and issue JWT |
| **Auth & User** | `POST /auth/register`, `POST /auth/login`, `GET /api/auth/me` | Strict credential auth & current user profile |
| **AI & Tasks** | `POST /ai/parse-task`, `POST /ai/chat`, `GET /ai/briefing` | Natural language scheduling, AI chat & daily briefing |
| **Razorpay** | `POST /api/payment/create-order`, `POST /api/payment/verify` | Automated INR order creation & signature verification |
| **Direct UPI** | `GET /api/payment/direct-details`, `POST /api/payment/submit-utr` | Dynamic `upi://pay` URI, UTR + screenshot submission |
| **Admin** | `GET /api/admin/payments`, `POST /api/admin/payments/{id}/approve` | Role-protected review, approval & decline of UTR proofs |

---

## Project Structure

```text
NOVA_AI_Assistant/
├── backend/
│   ├── main.py              # FastAPI app, Auth/OTP, Tasks/AI, Payment & Admin APIs
│   ├── ai_service.py        # Gemini / Groq / OpenRouter / OpenAI router & NLP fallback
│   ├── auth.py              # JWT utilities, bcrypt hashing, admin dependency
│   ├── models.py            # SQLAlchemy ORM models (User, Task, Payment, OTPCode, etc.)
│   ├── schemas.py           # Pydantic request/response schemas
│   ├── database.py          # SQLite connection & automatic schema migrations
│   ├── requirements.txt     # Python dependencies
│   ├── .env.example         # Environment variable template
│   └── static/              # PWA Frontend (index.html, admin.html, app.js, styles.css, sw.js)
├── PLAYSTORE_GUIDE.md       # Android APK / AAB packaging guide (Bubblewrap TWA & Capacitor)
└── .gitignore
```

---

## Local Setup

1. **Clone the repository and create a virtual environment:**
   ```bash
   git clone https://github.com/dhanujvardhan/NOVA_AI_Assistant.git
   cd NOVA_AI_Assistant
   python -m venv venv
   ```
   Activate `venv` and install dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```

2. **Configure environment variables:**
   Copy `backend/.env.example` to `backend/.env` and add your keys (`GEMINI_API_KEY` or `OPENAI_API_KEY`, `JWT_SECRET_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `MERCHANT_*`, and optional `RAZORPAY_*`):
   ```bash
   cp backend/.env.example backend/.env
   ```

3. **Start the backend server:**
   ```bash
   cd backend
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
   Open `http://localhost:8000` in your browser.

---

## Author & Contact

**Dhanuj Vardhan Goyal**  
📧 Email: [dhanujvardhan0123@gmail.com](mailto:dhanujvardhan0123@gmail.com)  
💻 GitHub: [github.com/dhanujvardhan](https://github.com/dhanujvardhan)  
🌐 Live App: [nova-ai-assistant-p0de.onrender.com](https://nova-ai-assistant-p0de.onrender.com)
