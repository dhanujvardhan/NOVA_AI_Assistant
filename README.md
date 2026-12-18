# NOVA AI Assistant & Smart Task Scheduler

A full-stack **AI Productivity Assistant & Smart Task Scheduler** built with **FastAPI**, **SQLAlchemy**, **Gemini / OpenAI-compatible LLMs**, **OTP Authentication**, **Dual-Mode Subscription Payments (Razorpay + UPI/UTR Verification)**, and an **Installable PWA**.

🔗 **Live Demo:** [https://nova-ai-assistant-p0de.onrender.com](https://nova-ai-assistant-p0de.onrender.com)

---

## Key Features

- **AI Companion & Natural Language Scheduling:** Parse natural-language tasks, generate daily productivity briefings, break down complex goals into subtasks, and polish smart notes using **Google Gemini**, **Groq**, **OpenRouter**, or **OpenAI** (auto-detected from API keys).
- **Full Bilingual Support (English & Hindi):** Instant switching across static UI, dynamic JavaScript components, and AI responses.
- **Multi-Mode Authentication:**
  - **Email + 6-digit OTP** and **Phone Number + 6-digit OTP** login (bcrypt-hashed OTPs, 5-minute expiry, attempt rate-limiting).
  - **Email/Password** login & signup with strict validation and OTP password reset.
  - **JWT Bearer** sessions (`PyJWT`) + Role-Based Admin access control.
- **Dual-Mode PRO Subscription & Payment Verification:**
  - **Automated Checkout (Razorpay):** INR order creation (`amount * 100` paise) with HMAC signature verification (`UPI`, `Debit/Credit Cards`, `Net Banking`).
  - **Direct UPI QR / Bank Transfer + 24-Hour Verification:** Dynamic `upi://pay` QR generation, 12-digit UTR validation (rejecting dummy/duplicate patterns), screenshot proof upload, and a role-protected **Admin Approvals** dashboard (`Approve` / `Decline`).
- **Productivity Suite & PWA:**
  - Tasks (Kanban & Eisenhower Matrix), Smart Markdown Notes, Sticky Notes, Habit Streaks & XP, Subscriptions Tracker, Analytics, Pure Black Dark Mode & Light Mode, and Offline-capable Service Worker (`manifest.json` + `sw.js`).

---

## Tech Stack

- **Backend:** Python 3, FastAPI, SQLAlchemy, SQLite, Pydantic, PyJWT, bcrypt, Razorpay SDK, OpenAI Python SDK
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+), QRCode.js, Razorpay Checkout SDK, PWA Service Worker
- **Deployment:** Render Web Service (`uvicorn`)

---

## Project Structure

```text
NOVA_AI_Assistant/
├── backend/
│   ├── main.py              # FastAPI app, Auth/OTP, Tasks/AI, Payment & Admin APIs
│   ├── ai_service.py        # Gemini / Groq / OpenRouter / OpenAI integration & NLP fallback
│   ├── auth.py              # JWT creation, bcrypt hashing, role-based dependencies
│   ├── models.py            # SQLAlchemy ORM models (User, Task, Payment, OTPCode, etc.)
│   ├── schemas.py           # Pydantic request/response schemas
│   ├── database.py          # SQLite engine & schema migrations
│   ├── requirements.txt     # Python dependencies
│   ├── .env.example         # Environment variable template
│   └── static/              # PWA Frontend (index.html, admin.html, app.js, styles.css, sw.js)
├── PLAYSTORE_GUIDE.md       # TWA / Capacitor Android packaging guide
└── .gitignore
```

---

## Local Setup

1. **Clone & create virtual environment:**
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
   Copy `backend/.env.example` to `backend/.env` and fill in your keys:
   ```bash
   cp backend/.env.example backend/.env
   ```

3. **Run the server:**
   ```bash
   cd backend
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
   Open `http://localhost:8000` in your browser.
