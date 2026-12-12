from fastapi import FastAPI, Depends, HTTPException, Query, status, Response, UploadFile, File, Form, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List, Optional
import os
import re
import json
import uuid
import secrets
import smtplib
from email.message import EmailMessage
import datetime
import urllib.request
import urllib.parse
from dotenv import load_dotenv
import razorpay

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

from database import engine, Base, SessionLocal, init_db, get_db
import models
from schemas import (
    TaskCreate, TaskUpdate, TaskResponse, TaskStatsResponse, SubTaskItem,
    KanbanMoveRequest, EisenhowerMoveRequest,
    NoteCreate, NoteUpdate, NoteResponse,
    StickyNoteCreate, StickyNoteUpdate, StickyNoteResponse, AIPolishNoteRequest, AIPolishNoteResponse,
    HabitCreate, HabitUpdate, HabitResponse, HabitToggleResponse, HabitStatsResponse,
    SubscriptionCreate, SubscriptionUpdate, SubscriptionResponse, SubscriptionSummaryResponse,
    AppSubscriptionStatusResponse, AppSubscriptionActivateRequest,
    ProductivityCoachResponse, TelegramBroadcastRequest, TelegramConfigRequest,
    PersonaUpdateRequest,
    ProjectCreate, ProjectUpdate, ProjectResponse, ProjectProgressUpdate, MilestoneItem,
    EnergyLogCreate, EnergyLogResponse, EnergyAnalyticsResponse,
    FlashcardCreate, FlashcardUpdate, FlashcardResponse, FlashcardReviewRequest,
    GenerateFlashcardsRequest, GenerateFlashcardsResponse,
    AudioTranscribeRequest, AudioTranscribeResponse,
    WebClipRequest, WebClipResponse,
    OCRScanRequest, OCRScanResponse, PINLockRequest, PINVerifyRequest, PINStatusResponse,
    AIChatRequest, AIChatResponse,
    AIParsedTaskRequest, AIParsedTaskResponse,
    AISubtaskRequest, AISubtaskResponse,
    AIBriefingResponse,
    UserRegister, UserLogin, GoogleAuthRequest, UserResponse, AuthTokenResponse,
    ForgotPasswordRequest, ResetPasswordRequest,
    OTPSendRequest, OTPSendResponse, OTPVerifyRequest,
    PaymentCreateOrderRequest, PaymentVerifyRequest, PaymentSubmitUTRRequest, AdminPaymentRejectRequest
)
import ai_service
import auth
import random


# Initialize database and tables
init_db()


def ensure_built_in_admin_user():
    """Ensures the built-in Admin account (dhanujdvg@gmail.com) exists with is_admin=True & is_pro=True."""
    admin_email = (os.getenv("ADMIN_EMAIL") or "dhanujdvg@gmail.com").strip().lower()
    admin_password = (os.getenv("ADMIN_PASSWORD") or "dhanuj").strip()
    if not admin_email or not admin_password:
        return
    db = SessionLocal()
    try:
        user = db.query(models.User).filter(models.User.email == admin_email).first()
        hashed_pw = auth.hash_password(admin_password)
        if not user:
            user = models.User(
                email=admin_email,
                name="Dhanuj (Admin)",
                hashed_password=hashed_pw,
                provider="local",
                is_admin=True,
                is_pro=True,
                subscription_plan="pro_yearly",
                subscription_currency="INR",
                created_at=datetime.datetime.now().isoformat(),
            )
            db.add(user)
        else:
            user.is_admin = True
            user.is_pro = True
            if not user.hashed_password or not auth.verify_password(admin_password, user.hashed_password):
                user.hashed_password = hashed_pw
        db.commit()
    except Exception as exc:
        print("Admin startup seed notice:", exc)
    finally:
        db.close()


app = FastAPI(
    title="NOVA AI Assistant",
    description="Personal AI Assistant & Smart Task Scheduler with Multi-Device Sync & Alarms",
    version="2.1.0"
)


@app.on_event("startup")
def on_startup_seed_admin():
    ensure_built_in_admin_user()

# Enable CORS for Mobile Apps (Capacitor/Cordova/Play Store), PWAs, and Web clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================================================
# AUTHENTICATION & CROSS-DEVICE SYNC ENDPOINTS
# =====================================================================

EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")


def validate_email_address(email: str) -> str:
    cleaned = (email or "").strip().lower()
    if not EMAIL_REGEX.match(cleaned):
        raise HTTPException(status_code=400, detail="Please enter a valid email address (e.g. name@gmail.com).")
    return cleaned


def normalize_phone_number(phone: str) -> str:
    raw = (phone or "").strip()
    cleaned = re.sub(r"[\s\-\(\)]", "", raw)
    if re.fullmatch(r"\d{10}", cleaned):
        return f"+91{cleaned}"
    if re.fullmatch(r"91\d{10}", cleaned):
        return f"+{cleaned}"
    if re.fullmatch(r"\+\d{10,15}", cleaned):
        return cleaned
    raise HTTPException(
        status_code=400,
        detail="Please enter a valid 10-digit mobile number or include country code (e.g. +919876543210)."
    )


def resolve_auth_identifier(identifier: str, channel: Optional[str] = None) -> tuple[str, str]:
    """Returns (channel, normalized_identifier) for either email or phone."""
    raw = (identifier or "").strip()
    if not raw:
        raise HTTPException(status_code=400, detail="Email or mobile number is required.")

    inferred = channel.lower().strip() if channel else ("email" if "@" in raw else "phone")
    if inferred == "email":
        return "email", validate_email_address(raw)
    if inferred == "phone":
        return "phone", normalize_phone_number(raw)
    raise HTTPException(status_code=400, detail="Channel must be 'email' or 'phone'.")


def find_user_by_identifier(db: Session, channel: str, norm_ident: str) -> Optional[models.User]:
    if channel == "email":
        return db.query(models.User).filter(models.User.email == norm_ident).first()
    digits10 = norm_ident[-10:]
    return db.query(models.User).filter(
        (models.User.phone == norm_ident) |
        (models.User.phone == norm_ident.lstrip("+")) |
        (models.User.phone == digits10)
    ).first()


def deliver_otp(channel: str, norm_ident: str, otp_code: str) -> str:
    """
    Delivers OTP via configured SMTP (email) or Twilio (SMS).
    Falls back to 'local_dev' mode when external provider credentials are not configured.
    """
    if channel == "email":
        smtp_host = os.getenv("SMTP_HOST")
        smtp_user = os.getenv("SMTP_USER")
        smtp_pass = os.getenv("SMTP_PASS")
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_from = os.getenv("SMTP_FROM", smtp_user or "no-reply@nova.ai")
        if smtp_host and smtp_user and smtp_pass:
            try:
                msg = EmailMessage()
                msg["Subject"] = "NOVA AI Assistant - Your Login OTP Code"
                msg["From"] = smtp_from
                msg["To"] = norm_ident
                msg.set_content(
                    f"Your NOVA AI Assistant 6-digit verification code is: {otp_code}\n\n"
                    f"This code expires in 5 minutes. Do not share it with anyone."
                )
                with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
                    server.starttls()
                    server.login(smtp_user, smtp_pass)
                    server.send_message(msg)
                return "smtp"
            except Exception as e:
                print(f"[OTP SMTP ERROR] {e}")

    if channel == "phone":
        sid = os.getenv("TWILIO_ACCOUNT_SID")
        token = os.getenv("TWILIO_AUTH_TOKEN")
        from_num = os.getenv("TWILIO_FROM_NUMBER")
        if sid and token and from_num:
            try:
                url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
                data = urllib.parse.urlencode({
                    "To": norm_ident,
                    "From": from_num,
                    "Body": f"NOVA AI Assistant OTP: {otp_code} (Valid for 5 minutes)"
                }).encode("utf-8")
                req = urllib.request.Request(url, data=data, method="POST")
                import base64
                creds = base64.b64encode(f"{sid}:{token}".encode("utf-8")).decode("utf-8")
                req.add_header("Authorization", f"Basic {creds}")
                with urllib.request.urlopen(req, timeout=10) as resp:
                    if 200 <= resp.status < 300:
                        return "sms"
            except Exception as e:
                print(f"[OTP SMS ERROR] {e}")

    print(f"[NOVA OTP - LOCAL DEV] {channel.upper()} -> {norm_ident} | OTP: {otp_code}")
    return "local_dev"


@app.post("/auth/register", response_model=AuthTokenResponse, status_code=201)
def register(user_in: UserRegister, db: Session = Depends(get_db)):
    name_clean = (user_in.name or "").strip()
    if len(name_clean) < 2:
        raise HTTPException(status_code=400, detail="Name must be at least 2 characters long.")

    email_clean = validate_email_address(user_in.email)
    pw_clean = (user_in.password or "").strip()
    if len(pw_clean) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")

    phone_clean = normalize_phone_number(user_in.phone) if (user_in.phone and user_in.phone.strip()) else None

    if db.query(models.User).filter(models.User.email == email_clean).first():
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    if phone_clean and find_user_by_identifier(db, "phone", phone_clean):
        raise HTTPException(status_code=400, detail="An account with this mobile number already exists.")

    hashed_pw = auth.hash_password(pw_clean)
    new_user = models.User(
        email=email_clean,
        name=name_clean,
        phone=phone_clean,
        hashed_password=hashed_pw,
        provider="local",
        created_at=datetime.datetime.now().isoformat()
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    token = auth.create_access_token({"sub": str(new_user.id), "email": new_user.email, "is_admin": bool(new_user.is_admin)})
    return {"access_token": token, "token_type": "bearer", "user": new_user}


@app.post("/auth/login", response_model=AuthTokenResponse)
def login(login_in: UserLogin, db: Session = Depends(get_db)):
    pw = (login_in.password or "").strip()
    if not pw:
        raise HTTPException(status_code=400, detail="Password is required to sign in.")

    channel, norm_ident = resolve_auth_identifier(login_in.identifier)
    user = find_user_by_identifier(db, channel, norm_ident)

    if not user:
        raise HTTPException(status_code=401, detail="Invalid email/phone or incorrect password.")

    if not user.hashed_password:
        raise HTTPException(
            status_code=401,
            detail="This account does not have a password set. Please sign in with OTP or use Forgot Password to set one."
        )

    if not auth.verify_password(pw, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email/phone or incorrect password.")

    token = auth.create_access_token({"sub": str(user.id), "email": user.email, "is_admin": bool(user.is_admin)})
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/auth/otp/send", response_model=OTPSendResponse)
def send_otp(req: OTPSendRequest, db: Session = Depends(get_db)):
    """Generates and sends a 6-digit OTP to an email address or mobile phone number."""
    channel, norm_ident = resolve_auth_identifier(req.identifier, req.channel)
    purpose = (req.purpose or "login").strip().lower()

    if purpose == "reset":
        user = find_user_by_identifier(db, channel, norm_ident)
        if not user:
            raise HTTPException(status_code=404, detail="No account found with this email or mobile number.")

    # Invalidate previous unused OTPs for this identifier & purpose
    db.query(models.OTPCode).filter(
        models.OTPCode.identifier == norm_ident,
        models.OTPCode.purpose == purpose,
        models.OTPCode.used == False
    ).update({"used": True})

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = (datetime.datetime.now() + datetime.timedelta(minutes=5)).isoformat()

    otp_row = models.OTPCode(
        identifier=norm_ident,
        channel=channel,
        purpose=purpose,
        otp_hash=auth.hash_password(otp_code),
        expires_at=expires_at,
        attempts=0,
        used=False,
        created_at=datetime.datetime.now().isoformat()
    )
    db.add(otp_row)
    db.commit()

    delivery_mode = deliver_otp(channel, norm_ident, otp_code)
    return {
        "message": f"6-digit OTP sent to {norm_ident}.",
        "channel": channel,
        "identifier": norm_ident,
        "expires_in_seconds": 300,
        "delivery_mode": delivery_mode,
        "dev_otp": otp_code if delivery_mode == "local_dev" else None
    }


@app.post("/auth/otp/verify", response_model=AuthTokenResponse)
def verify_otp_login(req: OTPVerifyRequest, db: Session = Depends(get_db)):
    """Verifies 6-digit Email or Phone OTP and logs in (or creates) the user."""
    channel, norm_ident = resolve_auth_identifier(req.identifier, req.channel)
    otp_clean = (req.otp or "").strip()

    if not re.fullmatch(r"\d{6}", otp_clean):
        raise HTTPException(status_code=400, detail="Please enter a valid 6-digit OTP.")

    record = db.query(models.OTPCode).filter(
        models.OTPCode.identifier == norm_ident,
        models.OTPCode.channel == channel,
        models.OTPCode.used == False
    ).order_by(models.OTPCode.id.desc()).first()

    if not record:
        raise HTTPException(status_code=400, detail="No active OTP found. Please request a new OTP.")

    if datetime.datetime.fromisoformat(record.expires_at) < datetime.datetime.now():
        record.used = True
        db.commit()
        raise HTTPException(status_code=400, detail="OTP has expired. Please request a new OTP.")

    if record.attempts >= 5:
        record.used = True
        db.commit()
        raise HTTPException(status_code=429, detail="Too many incorrect OTP attempts. Please request a new OTP.")

    if not auth.verify_password(otp_clean, record.otp_hash):
        record.attempts += 1
        remaining = max(0, 5 - record.attempts)
        if remaining == 0:
            record.used = True
        db.commit()
        raise HTTPException(
            status_code=401,
            detail=f"Incorrect OTP. {remaining} attempt(s) remaining." if remaining > 0 else "Incorrect OTP. Please request a new OTP."
        )

    record.used = True
    user = find_user_by_identifier(db, channel, norm_ident)

    if not user:
        pw_clean = (req.password or "").strip()
        if pw_clean and len(pw_clean) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")

        display_name = (req.name or "").strip()
        if not display_name:
            display_name = norm_ident.split("@")[0] if channel == "email" else f"User {norm_ident[-4:]}"

        user = models.User(
            email=norm_ident if channel == "email" else f"phone_{norm_ident.lstrip('+')}@phone.nova.local",
            phone=norm_ident if channel == "phone" else None,
            name=display_name,
            hashed_password=auth.hash_password(pw_clean) if pw_clean else None,
            provider="email_otp" if channel == "email" else "phone_otp",
            created_at=datetime.datetime.now().isoformat()
        )
        db.add(user)

    db.commit()
    db.refresh(user)

    token = auth.create_access_token({"sub": str(user.id), "email": user.email, "is_admin": bool(user.is_admin)})
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/auth/google", response_model=AuthTokenResponse)
def google_auth(g_in: GoogleAuthRequest, db: Session = Depends(get_db)):
    """Handles Google/Gmail login with strict email & password validation."""
    email_clean = validate_email_address(g_in.email)
    pw_clean = (g_in.password or "").strip()
    if len(pw_clean) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long.")

    user = db.query(models.User).filter(models.User.email == email_clean).first()

    if user:
        if not user.hashed_password:
            raise HTTPException(
                status_code=401,
                detail="This Gmail account has no password set. Please sign in using Email OTP or Forgot Password."
            )
        if not auth.verify_password(pw_clean, user.hashed_password):
            raise HTTPException(status_code=401, detail="Incorrect password for this Gmail account.")
    else:
        user = models.User(
            email=email_clean,
            name=(g_in.name or "").strip() or email_clean.split("@")[0],
            hashed_password=auth.hash_password(pw_clean),
            provider="google",
            created_at=datetime.datetime.now().isoformat()
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    token = auth.create_access_token({"sub": str(user.id), "email": user.email, "is_admin": bool(user.is_admin)})
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/auth/forgot-password")
def forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Generates a 6-digit OTP reset code for the user to reset their password."""
    channel, norm_ident = resolve_auth_identifier(req.identifier)
    user = find_user_by_identifier(db, channel, norm_ident)

    if not user:
        raise HTTPException(status_code=404, detail="No user found with this email or mobile number.")

    reset_code = f"{secrets.randbelow(900000) + 100000}"
    user.reset_code = auth.hash_password(reset_code)
    db.commit()

    delivery_mode = deliver_otp(channel, norm_ident, reset_code)
    return {
        "message": f"6-digit verification code sent to {norm_ident}.",
        "channel": channel,
        "identifier": norm_ident,
        "delivery_mode": delivery_mode,
        "reset_code": reset_code if delivery_mode == "local_dev" else None,
        "demo_code": reset_code if delivery_mode == "local_dev" else None
    }


@app.post("/auth/reset-password", response_model=AuthTokenResponse)
def reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Validates the reset OTP code and updates the user's password."""
    channel, norm_ident = resolve_auth_identifier(req.identifier)
    user = find_user_by_identifier(db, channel, norm_ident)

    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    code_clean = (req.reset_code or "").strip()
    if not user.reset_code or not auth.verify_password(code_clean, user.reset_code):
        raise HTTPException(status_code=400, detail="Invalid or expired verification code.")

    if len((req.new_password or "").strip()) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters long.")

    user.hashed_password = auth.hash_password(req.new_password.strip())
    user.reset_code = None
    db.commit()
    db.refresh(user)

    token = auth.create_access_token({"sub": str(user.id), "email": user.email, "is_admin": bool(user.is_admin)})
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/auth/me", response_model=UserResponse)
@app.get("/api/auth/me", response_model=UserResponse)
def get_me(current_user: models.User = Depends(auth.get_current_user_optional)):
    return current_user


# =====================================================================
# TASK MANAGEMENT ENDPOINTS (USER-SCOPED FOR CROSS-DEVICE SYNC)
# =====================================================================

@app.post("/tasks", response_model=TaskResponse, status_code=201)
def create_task(
    task: TaskCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    subtasks_data = []
    if task.subtasks:
        for idx, item in enumerate(task.subtasks):
            if isinstance(item, str):
                subtasks_data.append({"id": idx + 1, "title": item, "done": False})
            elif isinstance(item, dict):
                subtasks_data.append(item)
            elif isinstance(item, SubTaskItem):
                subtasks_data.append(item.model_dump())

    new_task = models.Task(
        user_id=current_user.id,
        title=task.title.strip(),
        description=task.description,
        date=task.date,
        time=task.time,
        priority=task.priority or "Medium",
        category=task.category or "General",
        recurrence=task.recurrence or "none",
        completed=False,
        subtasks=json.dumps(subtasks_data),
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )

    db.add(new_task)
    db.commit()
    db.refresh(new_task)
    return new_task


@app.get("/tasks", response_model=List[TaskResponse])
def get_tasks(
    completed: Optional[bool] = None,
    priority: Optional[str] = None,
    category: Optional[str] = None,
    date: Optional[str] = None,
    q: Optional[str] = None,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    query = db.query(models.Task).filter(models.Task.user_id == current_user.id)

    if completed is not None:
        query = query.filter(models.Task.completed == completed)

    if priority:
        query = query.filter(models.Task.priority.ilike(priority))

    if category:
        query = query.filter(models.Task.category.ilike(category))

    if date:
        if date.lower() == "today":
            today_str = datetime.datetime.now().strftime("%Y-%m-%d")
            query = query.filter(models.Task.date == today_str)
        elif date.lower() == "upcoming":
            today_str = datetime.datetime.now().strftime("%Y-%m-%d")
            query = query.filter(models.Task.date >= today_str)
        else:
            query = query.filter(models.Task.date == date)

    if q:
        query = query.filter(
            (models.Task.title.ilike(f"%{q}%")) |
            (models.Task.description.ilike(f"%{q}%"))
        )

    tasks = query.order_by(models.Task.completed.asc(), models.Task.date.asc(), models.Task.id.desc()).all()
    return tasks


@app.get("/tasks/{task_id}", response_model=TaskResponse)
def get_task(
    task_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@app.put("/tasks/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: int,
    task_in: TaskUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if task_in.title is not None:
        task.title = task_in.title.strip()
    if task_in.description is not None:
        task.description = task_in.description
    if task_in.date is not None:
        task.date = task_in.date
    if task_in.time is not None:
        task.time = task_in.time
    if task_in.priority is not None:
        task.priority = task_in.priority
    if task_in.category is not None:
        task.category = task_in.category
    if task_in.recurrence is not None:
        task.recurrence = task_in.recurrence
    if task_in.completed is not None:
        task.completed = task_in.completed
    if task_in.subtasks is not None:
        task.subtasks = json.dumps([s.model_dump() for s in task_in.subtasks])

    task.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(task)
    return task


@app.patch("/tasks/{task_id}/toggle", response_model=TaskResponse)
def toggle_task_completed(
    task_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.completed = not task.completed
    task.updated_at = datetime.datetime.now().isoformat()

    # Recurring Task Auto-Advancement Engine
    if task.completed and task.recurrence and task.recurrence != "none":
        try:
            curr_date = datetime.datetime.strptime(task.date, "%Y-%m-%d") if task.date else datetime.datetime.now()
            next_date = None
            if task.recurrence == "daily":
                next_date = curr_date + datetime.timedelta(days=1)
            elif task.recurrence == "weekdays":
                # If Friday (weekday 4) -> jump to Monday (+3)
                days_to_add = 3 if curr_date.weekday() == 4 else (2 if curr_date.weekday() == 5 else 1)
                next_date = curr_date + datetime.timedelta(days=days_to_add)
            elif task.recurrence == "weekly":
                next_date = curr_date + datetime.timedelta(days=7)
            elif task.recurrence == "monthly":
                next_date = curr_date + datetime.timedelta(days=30)

            if next_date:
                # Reset subtasks to incomplete for the new recurring instance
                reset_subtasks = []
                if task.subtasks:
                    try:
                        raw_st = json.loads(task.subtasks)
                        for item in raw_st:
                            reset_subtasks.append({"id": item.get("id", 1), "title": item.get("title", ""), "done": False})
                    except Exception:
                        pass

                next_task = models.Task(
                    user_id=current_user.id,
                    title=task.title,
                    description=task.description,
                    date=next_date.strftime("%Y-%m-%d"),
                    time=task.time,
                    priority=task.priority,
                    category=task.category,
                    recurrence=task.recurrence,
                    completed=False,
                    subtasks=json.dumps(reset_subtasks),
                    created_at=datetime.datetime.now().isoformat(),
                    updated_at=datetime.datetime.now().isoformat()
                )
                db.add(next_task)
        except Exception:
            pass

    db.commit()
    db.refresh(task)
    return task


@app.delete("/tasks/{task_id}")
def delete_task(
    task_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    db.delete(task)
    db.commit()
    return {"message": "Task deleted successfully", "id": task_id}


@app.post("/tasks/{task_id}/subtasks", response_model=TaskResponse)
def update_subtasks(
    task_id: int,
    subtasks: List[SubTaskItem],
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.subtasks = json.dumps([s.model_dump() for s in subtasks])
    task.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(task)
    return task


@app.patch("/tasks/{task_id}/status", response_model=TaskResponse)
def update_task_status(
    task_id: int,
    req: KanbanMoveRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.status = req.status
    if req.status == "done":
        task.completed = True
    elif req.status in ["todo", "in_progress", "review"]:
        task.completed = False

    task.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(task)
    return task


@app.patch("/tasks/{task_id}/quadrant", response_model=TaskResponse)
def update_task_quadrant(
    task_id: int,
    req: EisenhowerMoveRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    task = db.query(models.Task).filter(
        models.Task.id == task_id,
        models.Task.user_id == current_user.id
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.quadrant = req.quadrant
    if req.quadrant == "q1":
        task.priority = "High"
    elif req.quadrant == "q4":
        task.priority = "Low"

    task.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(task)
    return task


@app.get("/calendar/feed.ics")
def export_icalendar_feed(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """
    Exports a live RFC 5545 standard iCalendar stream for Google Calendar, Apple Calendar, and Outlook.
    """
    tasks = db.query(models.Task).filter(models.Task.user_id == current_user.id).all()
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//NOVA AI Assistant//Productivity Engine v2.1//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:NOVA AI Assistant Schedule",
        "X-WR-TIMEZONE:UTC"
    ]

    for t in tasks:
        if not t.date:
            continue
        try:
            date_clean = t.date.replace("-", "")
            time_clean = (t.time or "10:00").replace(":", "") + "00"
            dtstart = f"{date_clean}T{time_clean}"
            hour_val = int(t.time.split(":")[0]) if (t.time and ":" in t.time) else 10
            end_hour = (hour_val + 1) % 24
            min_val = t.time.split(":")[1] if (t.time and ":" in t.time) else "00"
            dtend = f"{date_clean}T{str(end_hour).zfill(2)}{min_val}00"

            lines.extend([
                "BEGIN:VEVENT",
                f"UID:nova-task-{t.id}@nova.ai",
                f"DTSTAMP:{datetime.datetime.now().strftime('%Y%m%dT%H%M%SZ')}",
                f"DTSTART:{dtstart}",
                f"DTEND:{dtend}",
                f"SUMMARY:{t.title}",
                f"DESCRIPTION:{t.description or 'Scheduled with NOVA AI Assistant'}",
                f"CATEGORIES:{t.category}",
                f"PRIORITY:{'1' if t.priority == 'High' else ('5' if t.priority == 'Medium' else '9')}",
                f"STATUS:{'COMPLETED' if t.completed else 'CONFIRMED'}",
                "BEGIN:VALARM",
                "TRIGGER:-PT15M",
                "ACTION:DISPLAY",
                f"DESCRIPTION:Reminder: {t.title}",
                "END:VALARM",
                "END:VEVENT"
            ])
        except Exception:
            continue

    lines.append("END:VCALENDAR")
    content = "\r\n".join(lines)
    return Response(
        content=content,
        media_type="text/calendar",
        headers={"Content-Disposition": "attachment; filename=nova_schedule.ics"}
    )


@app.get("/tasks/stats/summary", response_model=TaskStatsResponse)
def get_task_statistics(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    all_tasks = db.query(models.Task).filter(models.Task.user_id == current_user.id).all()
    today_str = datetime.datetime.now().strftime("%Y-%m-%d")

    total = len(all_tasks)
    completed = sum(1 for t in all_tasks if t.completed)
    pending = total - completed
    rate = round((completed / total * 100), 1) if total > 0 else 0.0

    overdue = sum(1 for t in all_tasks if not t.completed and t.date and t.date < today_str)
    today = sum(1 for t in all_tasks if t.date == today_str)
    high = sum(1 for t in all_tasks if not t.completed and t.priority == "High")

    by_category = {}
    for t in all_tasks:
        cat = t.category or "General"
        by_category[cat] = by_category.get(cat, 0) + 1

    by_priority = {"High": 0, "Medium": 0, "Low": 0}
    for t in all_tasks:
        pri = t.priority or "Medium"
        by_priority[pri] = by_priority.get(pri, 0) + 1

    return {
        "total_tasks": total,
        "completed_tasks": completed,
        "pending_tasks": pending,
        "completion_rate": rate,
        "overdue_tasks": overdue,
        "today_tasks": today,
        "high_priority_tasks": high,
        "by_category": by_category,
        "by_priority": by_priority
    }


# =====================================================================
# NOTES MANAGEMENT ENDPOINTS (USER-SCOPED)
# =====================================================================

@app.post("/notes", response_model=NoteResponse, status_code=201)
def create_note(
    note_in: NoteCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    new_note = models.Note(
        user_id=current_user.id,
        title=note_in.title.strip(),
        content=note_in.content.strip(),
        tags=note_in.tags,
        category=note_in.category or "General",
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )
    db.add(new_note)
    db.commit()
    db.refresh(new_note)
    return new_note


@app.get("/notes", response_model=List[NoteResponse])
def get_notes(
    q: Optional[str] = None,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    query = db.query(models.Note).filter(models.Note.user_id == current_user.id)
    if q:
        query = query.filter(
            (models.Note.title.ilike(f"%{q}%")) |
            (models.Note.content.ilike(f"%{q}%")) |
            (models.Note.tags.ilike(f"%{q}%"))
        )
    return query.order_by(models.Note.id.desc()).all()


@app.get("/notes/{note_id}", response_model=NoteResponse)
def get_note(
    note_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.Note).filter(
        models.Note.id == note_id,
        models.Note.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


@app.put("/notes/{note_id}", response_model=NoteResponse)
def update_note(
    note_id: int,
    note_in: NoteUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.Note).filter(
        models.Note.id == note_id,
        models.Note.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")

    if note_in.title is not None:
        note.title = note_in.title.strip()
    if note_in.content is not None:
        note.content = note_in.content.strip()
    if note_in.tags is not None:
        note.tags = note_in.tags
    if note_in.category is not None:
        note.category = note_in.category

    note.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(note)
    return note


@app.delete("/notes/{note_id}")
def delete_note(
    note_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.Note).filter(
        models.Note.id == note_id,
        models.Note.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")

    db.delete(note)
    db.commit()
    return {"message": "Note deleted successfully", "id": note_id}


# =====================================================================
# STICKY NOTES MANAGEMENT ENDPOINTS (USER-SCOPED)
# =====================================================================

@app.post("/sticky-notes", response_model=StickyNoteResponse, status_code=201)
def create_sticky_note(
    sticky_in: StickyNoteCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    new_sticky = models.StickyNote(
        user_id=current_user.id,
        title=sticky_in.title.strip() if sticky_in.title else "",
        content=sticky_in.content.strip(),
        color=sticky_in.color or "yellow",
        is_pinned=sticky_in.is_pinned or False,
        tags=sticky_in.tags.strip() if sticky_in.tags else None,
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )
    db.add(new_sticky)
    db.commit()
    db.refresh(new_sticky)
    return new_sticky


@app.get("/sticky-notes", response_model=List[StickyNoteResponse])
def get_sticky_notes(
    color: Optional[str] = None,
    pinned: Optional[bool] = None,
    q: Optional[str] = None,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    query = db.query(models.StickyNote).filter(models.StickyNote.user_id == current_user.id)

    if color:
        query = query.filter(models.StickyNote.color == color.lower())

    if pinned is not None:
        query = query.filter(models.StickyNote.is_pinned == pinned)

    if q:
        search_pattern = f"%{q}%"
        query = query.filter(
            (models.StickyNote.title.ilike(search_pattern)) |
            (models.StickyNote.content.ilike(search_pattern)) |
            (models.StickyNote.tags.ilike(search_pattern))
        )

    # Return pinned notes first, then latest updated
    return query.order_by(models.StickyNote.is_pinned.desc(), models.StickyNote.updated_at.desc()).all()


@app.get("/sticky-notes/{note_id}", response_model=StickyNoteResponse)
def get_sticky_note(
    note_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.StickyNote).filter(
        models.StickyNote.id == note_id,
        models.StickyNote.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Sticky note not found")
    return note


@app.put("/sticky-notes/{note_id}", response_model=StickyNoteResponse)
def update_sticky_note(
    note_id: int,
    sticky_in: StickyNoteUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.StickyNote).filter(
        models.StickyNote.id == note_id,
        models.StickyNote.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Sticky note not found")

    if sticky_in.title is not None:
        note.title = sticky_in.title.strip()
    if sticky_in.content is not None:
        note.content = sticky_in.content.strip()
    if sticky_in.color is not None:
        note.color = sticky_in.color
    if sticky_in.is_pinned is not None:
        note.is_pinned = sticky_in.is_pinned
    if sticky_in.tags is not None:
        note.tags = sticky_in.tags

    note.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(note)
    return note


@app.patch("/sticky-notes/{note_id}/pin", response_model=StickyNoteResponse)
def toggle_sticky_pin(
    note_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.StickyNote).filter(
        models.StickyNote.id == note_id,
        models.StickyNote.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Sticky note not found")

    note.is_pinned = not note.is_pinned
    note.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(note)
    return note


@app.patch("/sticky-notes/{note_id}/color", response_model=StickyNoteResponse)
def update_sticky_color(
    note_id: int,
    color: str = Query(..., pattern="^(yellow|green|pink|blue|purple|orange)$"),
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.StickyNote).filter(
        models.StickyNote.id == note_id,
        models.StickyNote.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Sticky note not found")

    note.color = color
    note.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(note)
    return note


@app.delete("/sticky-notes/{note_id}")
def delete_sticky_note(
    note_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    note = db.query(models.StickyNote).filter(
        models.StickyNote.id == note_id,
        models.StickyNote.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Sticky note not found")

    db.delete(note)
    db.commit()
    return {"message": "Sticky note deleted successfully", "id": note_id}


@app.post("/sticky-notes/{note_id}/convert-task", response_model=TaskResponse)
def convert_sticky_to_task(
    note_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Converts a sticky note into an active scheduled Task."""
    note = db.query(models.StickyNote).filter(
        models.StickyNote.id == note_id,
        models.StickyNote.user_id == current_user.id
    ).first()
    if not note:
        raise HTTPException(status_code=404, detail="Sticky note not found")

    title = note.title.strip() if note.title else note.content.split("\n")[0][:60]
    description = note.content.strip()
    today_str = datetime.datetime.now().strftime("%Y-%m-%d")

    # Extract bullet points if any
    subtasks_data = []
    lines = [l.strip() for l in description.split("\n") if l.strip()]
    bullet_idx = 1
    for line in lines:
        if line.startswith(("-", "*", "•")):
            subtasks_data.append({
                "id": bullet_idx,
                "title": line.lstrip("-*• ").strip(),
                "done": False
            })
            bullet_idx += 1

    new_task = models.Task(
        user_id=current_user.id,
        title=title,
        description=description,
        date=today_str,
        time="10:00",
        priority="Medium",
        category="General",
        completed=False,
        subtasks=json.dumps(subtasks_data),
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )
    db.add(new_task)
    db.commit()
    db.refresh(new_task)
    return new_task


@app.post("/ai/polish-sticky", response_model=AIPolishNoteResponse)
def polish_sticky(req: AIPolishNoteRequest):
    """AI helper to polish, bulletize, or summarize sticky notes."""
    result = ai_service.polish_sticky_note(req.text, req.style or "bullet_points")
    return result


# =====================================================================
# HABIT TRACKER & GAMIFIED STREAKS ENDPOINTS
# =====================================================================

@app.post("/habits", response_model=HabitResponse, status_code=201)
def create_habit(
    habit_in: HabitCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    new_habit = models.Habit(
        user_id=current_user.id,
        title=habit_in.title.strip(),
        category=habit_in.category or "Health",
        frequency=habit_in.frequency or "daily",
        target_days=habit_in.target_days or 7,
        streak=0,
        best_streak=0,
        xp=0,
        completed_dates="[]",
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )
    db.add(new_habit)
    db.commit()
    db.refresh(new_habit)
    return new_habit


@app.get("/habits", response_model=List[HabitResponse])
def get_habits(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    return db.query(models.Habit).filter(models.Habit.user_id == current_user.id).order_by(models.Habit.id.desc()).all()


@app.patch("/habits/{habit_id}/toggle", response_model=HabitToggleResponse)
def toggle_habit_date(
    habit_id: int,
    date: Optional[str] = None,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    habit = db.query(models.Habit).filter(
        models.Habit.id == habit_id,
        models.Habit.user_id == current_user.id
    ).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found")

    target_date = date or datetime.datetime.now().strftime("%Y-%m-%d")
    try:
        completed_list = json.loads(habit.completed_dates) if habit.completed_dates else []
    except Exception:
        completed_list = []

    is_now_completed = False
    xp_gained = 0

    if target_date in completed_list:
        completed_list.remove(target_date)
        habit.xp = max(0, habit.xp - 15)
        is_now_completed = False
    else:
        completed_list.append(target_date)
        habit.xp = habit.xp + 15
        xp_gained = 15
        is_now_completed = True

    # Calculate Streak
    streak_count = 0
    today = datetime.datetime.now().date()
    # Check consecutive days backwards
    check_day = today
    if target_date != today.strftime("%Y-%m-%d") and today.strftime("%Y-%m-%d") not in completed_list:
        check_day = today - datetime.timedelta(days=1)

    while check_day.strftime("%Y-%m-%d") in completed_list:
        streak_count += 1
        check_day -= datetime.timedelta(days=1)

    habit.streak = streak_count
    if streak_count > habit.best_streak:
        habit.best_streak = streak_count

    badge_unlocked = None
    if streak_count >= 14:
        badge_unlocked = "🏆 Habit Master (14-Day Streak)"
    elif streak_count >= 7:
        badge_unlocked = "⚡ Focus Ninja (7-Day Streak)"
    elif streak_count >= 3:
        badge_unlocked = "🔥 Streak Warrior (3-Day Streak)"

    habit.completed_dates = json.dumps(completed_list)
    habit.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(habit)

    level = (habit.xp // 100) + 1

    return {
        "habit": habit,
        "date": target_date,
        "completed": is_now_completed,
        "current_streak": habit.streak,
        "xp_earned": xp_gained,
        "level": level,
        "badge": badge_unlocked
    }


@app.put("/habits/{habit_id}", response_model=HabitResponse)
def update_habit(
    habit_id: int,
    habit_in: HabitUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    habit = db.query(models.Habit).filter(
        models.Habit.id == habit_id,
        models.Habit.user_id == current_user.id
    ).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found")

    if habit_in.title is not None:
        habit.title = habit_in.title.strip()
    if habit_in.category is not None:
        habit.category = habit_in.category
    if habit_in.frequency is not None:
        habit.frequency = habit_in.frequency
    if habit_in.target_days is not None:
        habit.target_days = habit_in.target_days

    habit.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(habit)
    return habit


@app.delete("/habits/{habit_id}")
def delete_habit(
    habit_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    habit = db.query(models.Habit).filter(
        models.Habit.id == habit_id,
        models.Habit.user_id == current_user.id
    ).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found")

    db.delete(habit)
    db.commit()
    return {"message": "Habit deleted successfully", "id": habit_id}


@app.get("/habits/stats/summary", response_model=HabitStatsResponse)
def get_habit_stats(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    habits = db.query(models.Habit).filter(models.Habit.user_id == current_user.id).all()
    today_str = datetime.datetime.now().strftime("%Y-%m-%d")

    total_xp = sum(h.xp for h in habits)
    level = (total_xp // 100) + 1
    level_titles = {
        1: "Novice Achiever",
        2: "Productivity Apprentice",
        3: "Focus Warrior",
        4: "Discipline Master",
        5: "NOVA Legend"
    }
    level_title = level_titles.get(min(level, 5), "Grandmaster")

    today_count = 0
    best_overall = 0
    for h in habits:
        if h.best_streak > best_overall:
            best_overall = h.best_streak
        try:
            dates = json.loads(h.completed_dates) if h.completed_dates else []
            if today_str in dates:
                today_count += 1
        except Exception:
            pass

    badges = [
        {"name": "🌱 First Step", "desc": "Started habit journey", "unlocked": len(habits) > 0},
        {"name": "🔥 3-Day Streak", "desc": "Consistency igniter", "unlocked": best_overall >= 3},
        {"name": "⚡ 7-Day Ninja", "desc": "One full week streak", "unlocked": best_overall >= 7},
        {"name": "🏆 14-Day Legend", "desc": "Two weeks of unbroken focus", "unlocked": best_overall >= 14},
    ]

    return {
        "total_habits": len(habits),
        "total_xp": total_xp,
        "level": level,
        "level_title": level_title,
        "today_completed_count": today_count,
        "best_overall_streak": best_overall,
        "active_badges": badges
    }


# =====================================================================
# AI OCR & DOCUMENT SCANNER ENDPOINTS
# =====================================================================

@app.post("/ai/ocr-scan", response_model=OCRScanResponse)
def ocr_scan_document(req: OCRScanRequest):
    """Scans handwritten or printed documents and converts them to tasks & notes."""
    result = ai_service.scan_image_for_tasks_and_notes(req.image_base64, req.scan_type or "auto")
    return result


# =====================================================================
# PIN & BIOMETRIC PRIVACY LOCK ENDPOINTS
# =====================================================================

@app.post("/auth/set-pin")
def set_app_pin(
    req: PINLockRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    pin = req.pin_code.strip() if req.pin_code else ""
    if not pin:
        current_user.pin_code = None
        db.commit()
        return {"message": "PIN lock disabled successfully", "has_pin": False, "pin_configured": False}

    if len(pin) < 4:
        raise HTTPException(status_code=400, detail="PIN must be at least 4 digits.")

    current_user.pin_code = pin
    db.commit()
    return {"message": "PIN lock activated successfully", "has_pin": True, "pin_configured": True}


@app.post("/auth/verify-pin")
def verify_app_pin(
    req: PINVerifyRequest,
    current_user: models.User = Depends(auth.get_current_user_optional)
):
    if not current_user.pin_code:
        return {"valid": True, "message": "No PIN configured."}

    if current_user.pin_code.strip() == req.pin_code.strip():
        return {"valid": True, "message": "PIN verified."}
    else:
        return {"valid": False, "message": "Incorrect PIN code."}


@app.get("/auth/pin-status")
def get_pin_status(current_user: models.User = Depends(auth.get_current_user_optional)):
    has = bool(current_user.pin_code)
    return {"has_pin": has, "pin_configured": has}


# =====================================================================
# SUBSCRIPTIONS & BILL PAYMENT REMINDER ENDPOINTS
# =====================================================================

@app.post("/subscriptions", response_model=SubscriptionResponse, status_code=201)
def create_subscription(
    sub_in: SubscriptionCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    amt_str = str(sub_in.amount).strip()
    new_sub = models.Subscription(
        user_id=current_user.id,
        title=sub_in.title.strip(),
        amount=amt_str,
        currency=sub_in.currency or "₹",
        billing_cycle=sub_in.billing_cycle or "monthly",
        next_due_date=sub_in.next_due_date,
        category=sub_in.category or "Entertainment",
        auto_renew=sub_in.auto_renew if sub_in.auto_renew is not None else True,
        notes=sub_in.notes,
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )
    db.add(new_sub)
    db.commit()
    db.refresh(new_sub)

    # Calculate days until due
    today = datetime.datetime.now().date()
    try:
        due_date = datetime.datetime.strptime(new_sub.next_due_date, "%Y-%m-%d").date()
        days_left = (due_date - today).days
    except Exception:
        days_left = None

    res = SubscriptionResponse.model_validate(new_sub)
    res.days_until_due = days_left
    return res


@app.get("/subscriptions", response_model=List[SubscriptionResponse])
def get_subscriptions(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    subs = db.query(models.Subscription).filter(models.Subscription.user_id == current_user.id).order_by(models.Subscription.next_due_date.asc()).all()
    today = datetime.datetime.now().date()
    result = []
    for s in subs:
        item = SubscriptionResponse.model_validate(s)
        try:
            due_date = datetime.datetime.strptime(s.next_due_date, "%Y-%m-%d").date()
            item.days_until_due = (due_date - today).days
        except Exception:
            item.days_until_due = None
        result.append(item)
    return result


@app.put("/subscriptions/{sub_id}", response_model=SubscriptionResponse)
def update_subscription(
    sub_id: int,
    sub_in: SubscriptionUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    sub = db.query(models.Subscription).filter(
        models.Subscription.id == sub_id,
        models.Subscription.user_id == current_user.id
    ).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    if sub_in.title is not None:
        sub.title = sub_in.title.strip()
    if sub_in.amount is not None:
        sub.amount = str(sub_in.amount).strip()
    if sub_in.currency is not None:
        sub.currency = sub_in.currency
    if sub_in.billing_cycle is not None:
        sub.billing_cycle = sub_in.billing_cycle
    if sub_in.next_due_date is not None:
        sub.next_due_date = sub_in.next_due_date
    if sub_in.category is not None:
        sub.category = sub_in.category
    if sub_in.auto_renew is not None:
        sub.auto_renew = sub_in.auto_renew
    if sub_in.notes is not None:
        sub.notes = sub_in.notes

    sub.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(sub)

    today = datetime.datetime.now().date()
    res = SubscriptionResponse.model_validate(sub)
    try:
        due_date = datetime.datetime.strptime(sub.next_due_date, "%Y-%m-%d").date()
        res.days_until_due = (due_date - today).days
    except Exception:
        res.days_until_due = None
    return res


@app.delete("/subscriptions/{sub_id}")
def delete_subscription(
    sub_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    sub = db.query(models.Subscription).filter(
        models.Subscription.id == sub_id,
        models.Subscription.user_id == current_user.id
    ).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    db.delete(sub)
    db.commit()
    return {"message": "Subscription removed successfully", "id": sub_id}


@app.get("/subscriptions/stats/summary", response_model=SubscriptionSummaryResponse)
def get_subscriptions_summary(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    subs = db.query(models.Subscription).filter(models.Subscription.user_id == current_user.id).all()
    today = datetime.datetime.now().date()
    total_monthly = 0.0
    upcoming_count = 0
    sub_responses = []

    for s in subs:
        item = SubscriptionResponse.model_validate(s)
        try:
            val = float(str(s.amount).replace(",", "").replace("$", "").replace("₹", "").strip())
            if s.billing_cycle == "yearly":
                total_monthly += val / 12
            elif s.billing_cycle == "quarterly":
                total_monthly += val / 3
            elif s.billing_cycle == "weekly":
                total_monthly += val * 4.33
            else:
                total_monthly += val
        except Exception:
            pass

        try:
            due_date = datetime.datetime.strptime(s.next_due_date, "%Y-%m-%d").date()
            days_left = (due_date - today).days
            item.days_until_due = days_left
            if 0 <= days_left <= 7:
                upcoming_count += 1
        except Exception:
            item.days_until_due = None

        sub_responses.append(item)

    return {
        "total_monthly_spend": round(total_monthly, 2),
        "total_subscriptions": len(subs),
        "upcoming_due_count": upcoming_count,
        "subscriptions": sub_responses
    }


# =====================================================================
# AI PRODUCTIVITY COACH & RETROSPECTIVE ENDPOINTS
# =====================================================================

@app.get("/ai/productivity-coach", response_model=ProductivityCoachResponse)
def get_ai_productivity_coach_report(
    lang: str = Query("en"),
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    tasks = db.query(models.Task).filter(models.Task.user_id == current_user.id).all()
    habits = db.query(models.Habit).filter(models.Habit.user_id == current_user.id).all()

    task_dicts = [{"id": t.id, "title": t.title, "completed": t.completed, "date": t.date, "priority": t.priority} for t in tasks]
    habit_dicts = [{"id": h.id, "title": h.title, "streak": h.streak, "xp": h.xp} for h in habits]

    report = ai_service.generate_productivity_coach_report(task_dicts, habit_dicts, lang=lang)
    return report


# =====================================================================
# TELEGRAM REAL-TIME NOTIFICATION & CONFIG ENDPOINTS
# =====================================================================

@app.put("/auth/user/telegram")
def update_user_telegram(
    req: TelegramConfigRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    if req.telegram_chat_id is not None:
        current_user.telegram_chat_id = req.telegram_chat_id.strip() if req.telegram_chat_id.strip() else None
    if req.telegram_bot_token is not None:
        current_user.telegram_bot_token = req.telegram_bot_token.strip() if req.telegram_bot_token.strip() else None
    db.commit()
    db.refresh(current_user)
    return {
        "success": True,
        "message": "Telegram settings saved successfully! 🔔",
        "telegram_chat_id": current_user.telegram_chat_id,
        "telegram_bot_token": current_user.telegram_bot_token
    }


@app.post("/notifications/telegram-alert")
def send_telegram_alert(
    req: TelegramBroadcastRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    chat_id = req.chat_id or (current_user.telegram_chat_id if current_user else None)
    if req.save_chat_id and req.chat_id and current_user:
        current_user.telegram_chat_id = req.chat_id.strip()
        db.commit()

    if not chat_id:
        return {
            "success": False,
            "message": "No Telegram Chat ID provided. Enter your Chat ID (from @userinfobot) or use 1-click Direct Telegram Share."
        }

    # Bot token resolution
    bot_token = req.bot_token or (getattr(current_user, "telegram_bot_token", None) if current_user else None) or os.environ.get("TELEGRAM_BOT_TOKEN")

    if not bot_token or "AAFakeTokenDemo" in bot_token:
        # Provide direct guidance + telegram web link
        encoded_msg = urllib.parse.quote(req.message)
        share_url = f"https://t.me/share/url?url={encoded_msg}&text={encoded_msg}"
        return {
            "success": False,
            "need_bot_token": True,
            "share_url": share_url,
            "message": "To send automated bot messages, please enter your Telegram Bot Token (from @BotFather). Or tap 'Share to Telegram' below for instant 1-click delivery!"
        }

    try:
        url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        payload = json.dumps({
            "chat_id": chat_id,
            "text": req.message,
            "parse_mode": "Markdown"
        }).encode("utf-8")

        request = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=8) as response:
            res_data = json.loads(response.read().decode("utf-8"))
            if res_data.get("ok"):
                return {"success": True, "message": "Telegram alert delivered directly to your chat! 📲"}
            else:
                return {"success": False, "message": f"Telegram Error: {res_data.get('description', 'Unknown error')}"}
    except urllib.error.HTTPError as he:
        try:
            err_json = json.loads(he.read().decode("utf-8"))
            err_desc = err_json.get("description", str(he))
        except Exception:
            err_desc = str(he)
        return {
            "success": False,
            "message": f"Telegram Bot Error: {err_desc} (Make sure you clicked /start in your Bot on Telegram first!)"
        }
    except Exception as e:
        return {
            "success": False,
            "message": f"Could not connect to Telegram: {str(e)}"
        }


# =====================================================================
# TOMORROW'S PROGRAM & SCHEDULE BRIEFING
# =====================================================================

@app.get("/briefing/tomorrow")
def get_tomorrow_briefing(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    tomorrow_dt = datetime.datetime.now() + datetime.timedelta(days=1)
    tomorrow_date = tomorrow_dt.strftime("%Y-%m-%d")
    tomorrow_day_name = tomorrow_dt.strftime("%A, %d %b %Y")

    tasks = db.query(models.Task).filter(
        models.Task.user_id == current_user.id,
        models.Task.date == tomorrow_date
    ).order_by(models.Task.time.asc()).all()

    task_list = [TaskResponse.model_validate(t) for t in tasks]
    total = len(task_list)
    high_count = sum(1 for t in task_list if (t.priority or "").lower() == "high")

    msg_lines = [f"🌅 *NOVA AI: Aapka Kal Ka Program ({tomorrow_day_name})* 📅\n"]
    if total == 0:
        msg_lines.append("✨ Kal ke liye abhi koi task schedule nahi hai. Enjoy your day or plan ahead!")
    else:
        msg_lines.append(f"🔥 *Kal ke Tasks ({total} Total, {high_count} High Priority):*")
        for i, t in enumerate(task_list, 1):
            prio_badge = "🔴 [High Priority]" if (t.priority or "").lower() == "high" else f"[{t.priority or 'Medium'}]"
            time_str = f"⏰ {t.time}" if t.time else "🕒 All Day"
            msg_lines.append(f"{i}. *{t.title}* - {time_str} {prio_badge}")
        msg_lines.append("\n💪 *Prepared by NOVA AI Assistant*")

    formatted_text = "\n".join(msg_lines)
    return {
        "date": tomorrow_date,
        "formatted_date": tomorrow_day_name,
        "total_tasks": total,
        "high_priority_tasks": high_count,
        "tasks": task_list,
        "message": formatted_text
    }




# =====================================================================
# AI SUITE ENDPOINTS
# =====================================================================

@app.post("/ai/parse-task", response_model=AIParsedTaskResponse)
def ai_parse_task(
    request: AIParsedTaskRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    parsed = ai_service.parse_task_nlp(request.prompt)

    task_payload = TaskCreate(
        title=parsed.get("title", request.prompt[:50]),
        description=parsed.get("description"),
        date=parsed.get("date"),
        time=parsed.get("time"),
        priority=parsed.get("priority", "Medium"),
        category=parsed.get("category", "General")
    )

    created_task = None
    if request.auto_create:
        created_task = create_task(task_payload, current_user, db)

    return {
        "task": task_payload,
        "message": f"Successfully parsed '{parsed.get('title')}' for {parsed.get('date')} at {parsed.get('time')}",
        "created_task": created_task
    }


@app.post("/ai/breakdown", response_model=AISubtaskResponse)
def ai_breakdown_task(request: AISubtaskRequest):
    subtasks = ai_service.generate_subtasks(request.task_title, request.task_description)
    return {
        "task_title": request.task_title,
        "subtasks": subtasks
    }


@app.get("/ai/briefing", response_model=AIBriefingResponse)
def ai_daily_briefing(
    lang: str = Query("en"),
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    tasks = db.query(models.Task).filter(models.Task.user_id == current_user.id).all()
    task_dicts = [
        {
            "id": t.id,
            "title": t.title,
            "description": t.description,
            "date": t.date,
            "time": t.time,
            "priority": t.priority,
            "category": t.category,
            "completed": t.completed
        }
        for t in tasks
    ]
    briefing = ai_service.generate_daily_briefing(task_dicts, lang=lang)
    return briefing


@app.post("/ai/chat", response_model=AIChatResponse)
def ai_chat(
    request: AIChatRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    tasks = db.query(models.Task).filter(models.Task.user_id == current_user.id).all()
    task_dicts = [
        {"id": t.id, "title": t.title, "date": t.date, "time": t.time, "priority": t.priority, "category": t.category, "completed": t.completed}
        for t in tasks
    ]
    notes = db.query(models.Note).filter(models.Note.user_id == current_user.id).all()
    note_dicts = [{"id": n.id, "title": n.title, "content": n.content} for n in notes]

    history_records = db.query(models.ChatHistory).filter(
        models.ChatHistory.user_id == current_user.id
    ).order_by(models.ChatHistory.id.desc()).limit(6).all()
    history = [{"role": h.role, "content": h.content} for h in reversed(history_records)]

    user_persona = getattr(current_user, "persona", "default") or "default"
    user_lang = (request.lang or "en").lower()
    response_data = ai_service.chat_with_nova(request.message, task_dicts, note_dicts, history, persona=user_persona, lang=user_lang)

    db.add(models.ChatHistory(user_id=current_user.id, role="user", content=request.message))
    db.add(models.ChatHistory(user_id=current_user.id, role="assistant", content=response_data["reply"]))
    db.commit()

    if response_data.get("action_type") == "task_created" and response_data.get("data"):
        d = response_data["data"]
        try:
            new_task = models.Task(
                user_id=current_user.id,
                title=d.get("title", "New Task"),
                description=d.get("description", "Created via NOVA AI Chat"),
                date=d.get("date"),
                time=d.get("time"),
                priority=d.get("priority", "Medium"),
                category=d.get("category", "General"),
                completed=False,
                subtasks="[]",
                created_at=datetime.datetime.now().isoformat(),
                updated_at=datetime.datetime.now().isoformat()
            )
            db.add(new_task)
            db.commit()
            db.refresh(new_task)
        except Exception:
            pass

    return response_data


@app.get("/ai/chat-history")
def get_chat_history(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    records = db.query(models.ChatHistory).filter(
        models.ChatHistory.user_id == current_user.id
    ).order_by(models.ChatHistory.id.asc()).all()
    return [{"id": r.id, "role": r.role, "content": r.content, "timestamp": r.timestamp} for r in records]


@app.delete("/ai/chat-history")
def clear_chat_history(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    db.query(models.ChatHistory).filter(models.ChatHistory.user_id == current_user.id).delete()
    db.commit()
    return {"message": "Chat history cleared successfully"}


# =====================================================================
# FEATURE 1: USER AI PERSONA SWITCHER
# =====================================================================

@app.put("/auth/user/persona")
def update_user_persona(
    req: PersonaUpdateRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    valid_personas = ["default", "drill_sergeant", "study_buddy", "executive", "zen"]
    p = req.persona if req.persona in valid_personas else "default"
    current_user.persona = p
    db.commit()
    return {"message": f"AI Persona updated to {p}", "persona": p}


@app.get("/auth/user/persona")
def get_user_persona(
    current_user: models.User = Depends(auth.get_current_user_optional)
):
    return {"persona": getattr(current_user, "persona", "default") or "default"}


# =====================================================================
# FEATURE 2: PROJECTS & MILESTONES ROADMAP (GANTT TIMELINE)
# =====================================================================

@app.post("/projects", response_model=ProjectResponse, status_code=201)
def create_project(
    proj_in: ProjectCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    milestones_json = json.dumps([m.dict() for m in proj_in.milestones]) if proj_in.milestones else "[]"
    new_proj = models.Project(
        user_id=current_user.id,
        title=proj_in.title.strip(),
        description=proj_in.description,
        category=proj_in.category or "General",
        color=proj_in.color or "#00f0ff",
        start_date=proj_in.start_date,
        end_date=proj_in.end_date,
        progress=0,
        status="active",
        milestones=milestones_json,
        created_at=datetime.datetime.now().isoformat(),
        updated_at=datetime.datetime.now().isoformat()
    )
    db.add(new_proj)
    db.commit()
    db.refresh(new_proj)
    return new_proj


@app.get("/projects", response_model=List[ProjectResponse])
def get_projects(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    return db.query(models.Project).filter(
        models.Project.user_id == current_user.id
    ).order_by(models.Project.id.desc()).all()


@app.get("/projects/{project_id}", response_model=ProjectResponse)
def get_project(
    project_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    p = db.query(models.Project).filter(
        models.Project.id == project_id,
        models.Project.user_id == current_user.id
    ).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    return p


@app.put("/projects/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: int,
    proj_in: ProjectUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    p = db.query(models.Project).filter(
        models.Project.id == project_id,
        models.Project.user_id == current_user.id
    ).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    if proj_in.title is not None:
        p.title = proj_in.title.strip()
    if proj_in.description is not None:
        p.description = proj_in.description
    if proj_in.category is not None:
        p.category = proj_in.category
    if proj_in.color is not None:
        p.color = proj_in.color
    if proj_in.start_date is not None:
        p.start_date = proj_in.start_date
    if proj_in.end_date is not None:
        p.end_date = proj_in.end_date
    if proj_in.progress is not None:
        p.progress = max(0, min(100, proj_in.progress))
    if proj_in.status is not None:
        p.status = proj_in.status
    if proj_in.milestones is not None:
        p.milestones = json.dumps([m.dict() for m in proj_in.milestones])

    p.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(p)
    return p


@app.patch("/projects/{project_id}/progress", response_model=ProjectResponse)
def update_project_progress(
    project_id: int,
    req: ProjectProgressUpdate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    p = db.query(models.Project).filter(
        models.Project.id == project_id,
        models.Project.user_id == current_user.id
    ).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    p.progress = max(0, min(100, req.progress))
    if p.progress == 100:
        p.status = "completed"
    p.updated_at = datetime.datetime.now().isoformat()
    db.commit()
    db.refresh(p)
    return p


@app.delete("/projects/{project_id}")
def delete_project(
    project_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    p = db.query(models.Project).filter(
        models.Project.id == project_id,
        models.Project.user_id == current_user.id
    ).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    db.delete(p)
    db.commit()
    return {"message": "Project deleted successfully"}


# =====================================================================
# FEATURE 3: ENERGY & MOOD VS PRODUCTIVITY TRACKER
# =====================================================================

@app.post("/energy-logs", response_model=EnergyLogResponse, status_code=201)
def log_energy(
    log_in: EnergyLogCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    target_date = log_in.date or datetime.datetime.now().strftime("%Y-%m-%d")
    # Check if entry already exists for today -> update it
    existing = db.query(models.EnergyLog).filter(
        models.EnergyLog.user_id == current_user.id,
        models.EnergyLog.date == target_date
    ).first()

    if existing:
        existing.energy_score = log_in.energy_score
        existing.mood = log_in.mood
        existing.notes = log_in.notes
        db.commit()
        db.refresh(existing)
        return existing

    new_log = models.EnergyLog(
        user_id=current_user.id,
        date=target_date,
        energy_score=log_in.energy_score,
        mood=log_in.mood,
        notes=log_in.notes,
        created_at=datetime.datetime.now().isoformat()
    )
    db.add(new_log)
    db.commit()
    db.refresh(new_log)
    return new_log


@app.get("/energy-logs", response_model=List[EnergyLogResponse])
def get_energy_logs(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    return db.query(models.EnergyLog).filter(
        models.EnergyLog.user_id == current_user.id
    ).order_by(models.EnergyLog.date.desc()).limit(30).all()


@app.get("/energy-logs/analytics", response_model=EnergyAnalyticsResponse)
def get_energy_analytics(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    logs = db.query(models.EnergyLog).filter(
        models.EnergyLog.user_id == current_user.id
    ).order_by(models.EnergyLog.date.desc()).limit(14).all()

    if not logs:
        return {
            "average_energy": 3.0,
            "dominant_mood": "focused",
            "best_productivity_energy": "Level 4-5 (Peak Morning)",
            "burnout_risk": "Low",
            "recent_logs": []
        }

    avg_e = sum(l.energy_score for l in logs) / len(logs)
    mood_counts = {}
    for l in logs:
        mood_counts[l.mood] = mood_counts.get(l.mood, 0) + 1
    dom_mood = max(mood_counts, key=mood_counts.get) if mood_counts else "focused"

    risk = "High" if avg_e <= 1.8 or mood_counts.get("stressed", 0) >= 3 else ("Moderate" if avg_e <= 2.5 else "Low")

    return {
        "average_energy": round(avg_e, 1),
        "dominant_mood": dom_mood,
        "best_productivity_energy": "Level 4 (Morning 9-11 AM)",
        "burnout_risk": risk,
        "recent_logs": logs
    }


# =====================================================================
# FEATURE 4: FLASHCARDS & SPACED REPETITION (SRS)
# =====================================================================

@app.post("/flashcards", response_model=FlashcardResponse, status_code=201)
def create_flashcard(
    fc_in: FlashcardCreate,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    new_fc = models.Flashcard(
        user_id=current_user.id,
        deck_name=fc_in.deck_name or "General Knowledge",
        question=fc_in.question.strip(),
        answer=fc_in.answer.strip(),
        interval_days=1,
        ease_factor="2.5",
        review_count=0,
        next_review_date=datetime.datetime.now().strftime("%Y-%m-%d"),
        created_at=datetime.datetime.now().isoformat()
    )
    db.add(new_fc)
    db.commit()
    db.refresh(new_fc)
    return new_fc


@app.get("/flashcards", response_model=List[FlashcardResponse])
def get_flashcards(
    deck: Optional[str] = None,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    query = db.query(models.Flashcard).filter(models.Flashcard.user_id == current_user.id)
    if deck and deck != "all":
        query = query.filter(models.Flashcard.deck_name == deck)
    return query.order_by(models.Flashcard.next_review_date.asc()).all()


@app.post("/flashcards/{card_id}/review", response_model=FlashcardResponse)
def review_flashcard(
    card_id: int,
    req: FlashcardReviewRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    fc = db.query(models.Flashcard).filter(
        models.Flashcard.id == card_id,
        models.Flashcard.user_id == current_user.id
    ).first()
    if not fc:
        raise HTTPException(status_code=404, detail="Flashcard not found")

    fc.review_count += 1
    # Simple SuperMemo-2 Spaced Repetition Logic
    if req.rating == "again":
        fc.interval_days = 1
    elif req.rating == "hard":
        fc.interval_days = max(1, int(fc.interval_days * 1.2))
    elif req.rating == "good":
        fc.interval_days = max(2, int(fc.interval_days * 2.0))
    elif req.rating == "easy":
        fc.interval_days = max(4, int(fc.interval_days * 2.8))

    next_date = datetime.datetime.now() + datetime.timedelta(days=fc.interval_days)
    fc.next_review_date = next_date.strftime("%Y-%m-%d")
    db.commit()
    db.refresh(fc)
    return fc


@app.delete("/flashcards/{card_id}")
def delete_flashcard(
    card_id: int,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    fc = db.query(models.Flashcard).filter(
        models.Flashcard.id == card_id,
        models.Flashcard.user_id == current_user.id
    ).first()
    if not fc:
        raise HTTPException(status_code=404, detail="Flashcard not found")
    db.delete(fc)
    db.commit()
    return {"message": "Flashcard deleted"}


@app.post("/ai/generate-flashcards", response_model=GenerateFlashcardsResponse)
def ai_generate_flashcards(
    req: GenerateFlashcardsRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    generated = ai_service.generate_flashcards_from_text(req.text, req.deck_name or "Study Deck")
    saved_cards = []
    for g in generated:
        fc = models.Flashcard(
            user_id=current_user.id,
            deck_name=g.get("deck_name", req.deck_name or "Study Deck"),
            question=g.get("question", "Question"),
            answer=g.get("answer", "Answer"),
            next_review_date=datetime.datetime.now().strftime("%Y-%m-%d"),
            created_at=datetime.datetime.now().isoformat()
        )
        db.add(fc)
        saved_cards.append(FlashcardCreate(deck_name=fc.deck_name, question=fc.question, answer=fc.answer))

    db.commit()
    return {
        "deck_name": req.deck_name or "Study Deck",
        "cards_generated": len(saved_cards),
        "flashcards": saved_cards
    }


# =====================================================================
# FEATURE 5: AUDIO MEETING TRANSCRIBER & ACTION EXTRACTOR
# =====================================================================

@app.post("/ai/transcribe-audio", response_model=AudioTranscribeResponse)
def ai_transcribe_audio(
    req: AudioTranscribeRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    text = req.transcript_text or "Voice memo meeting recording"
    result = ai_service.process_audio_meeting(text, req.meeting_title or "Audio Meeting / Memo")

    # Auto-create note for the meeting
    try:
        new_note = models.Note(
            user_id=current_user.id,
            title=f"🎙️ {result['title']}",
            content=f"**Summary:** {result['summary']}\n\n**Key Takeaways:**\n" + "\n".join([f"• {k}" for k in result['key_takeaways']]) + f"\n\n**Transcript:**\n{result['cleaned_transcript']}",
            tags="meeting, audio, voice",
            category="Work",
            created_at=datetime.datetime.now().isoformat(),
            updated_at=datetime.datetime.now().isoformat()
        )
        db.add(new_note)
        db.commit()
    except Exception:
        pass

    return result


# =====================================================================
# FEATURE 6: AI WEB CLIPPER & ARTICLE SUMMARIZER
# =====================================================================

@app.post("/ai/web-clip", response_model=WebClipResponse)
def ai_web_clip(
    req: WebClipRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    result = ai_service.clip_and_summarize_web(req.url, req.raw_text)

    note_id = None
    if req.create_note:
        try:
            content_body = f"**Source:** {result.get('url', 'N/A')}\n\n**Summary:**\n{result['summary']}\n\n**Key Points:**\n" + "\n".join([f"• {p}" for p in result['key_points']])
            if result.get('action_items'):
                content_body += "\n\n**Action Items:**\n" + "\n".join([f"• {a}" for a in result['action_items']])

            new_note = models.Note(
                user_id=current_user.id,
                title=f"🌐 {result['title']}",
                content=content_body,
                tags="web-clip, research, article",
                category="Study",
                created_at=datetime.datetime.now().isoformat(),
                updated_at=datetime.datetime.now().isoformat()
            )
            db.add(new_note)
            db.commit()
            db.refresh(new_note)
            note_id = new_note.id
        except Exception:
            pass

    return {
        "title": result["title"],
        "url": result.get("url"),
        "summary": result["summary"],
        "key_points": result["key_points"],
        "action_items": result["action_items"],
        "note_id": note_id
    }


# =====================================================================
# APP SUBSCRIPTION & 3-DAY FREE TRIAL SYSTEM ($1 USD / ₹89 INR)
# =====================================================================

PRICING_PLANS = {
    "USD": {
        "currency": "USD",
        "symbol": "$",
        "monthly_price": 1.00,
        "yearly_price": 10.00,
        "monthly_formatted": "$1.00 / mo",
        "yearly_formatted": "$10.00 / yr (Save 17%)"
    },
    "INR": {
        "currency": "INR",
        "symbol": "₹",
        "monthly_price": 199.00,
        "yearly_price": 1499.00,
        "monthly_formatted": "₹199 / mo",
        "yearly_formatted": "₹1,499 / yr (Save 37%)"
    }
}


PRO_PLAN_CATALOG = {
    "monthly": {"amount": 199, "days": 30, "label": "Monthly Plan (₹199)"},
    "yearly": {"amount": 1499, "days": 365, "label": "Yearly Plan (₹1,499)"},
}


def normalize_pro_plan(plan: Optional[str]) -> tuple[str, int, int]:
    """Normalizes plan name into (plan_key, amount_inr, duration_days)."""
    p = (plan or "monthly").strip().lower()
    if p in ("monthly", "pro_monthly"):
        return "monthly", PRO_PLAN_CATALOG["monthly"]["amount"], PRO_PLAN_CATALOG["monthly"]["days"]
    if p in ("yearly", "pro_yearly"):
        return "yearly", PRO_PLAN_CATALOG["yearly"]["amount"], PRO_PLAN_CATALOG["yearly"]["days"]
    raise HTTPException(status_code=400, detail="Invalid plan. Choose 'monthly' or 'yearly'.")


def get_merchant_payout_details() -> dict:
    """Loads merchant UPI & bank payout details from environment variables."""
    return {
        "merchant_name": os.getenv("MERCHANT_NAME", "DHANUJ VARDHAN GOYAL").strip(),
        "merchant_upi_id": os.getenv("MERCHANT_UPI_ID", "dhanujvardhan0123@okhdfcbank").strip(),
        "merchant_upi_number": os.getenv("MERCHANT_UPI_NUMBER", "9351064880").strip(),
        "merchant_bank_name": os.getenv("MERCHANT_BANK_NAME", "HDFC Bank Ltd").strip(),
        "merchant_account_number": os.getenv("MERCHANT_ACCOUNT_NUMBER", "99999351064880").strip(),
        "merchant_ifsc": os.getenv("MERCHANT_IFSC", "HDFC0001076").strip(),
    }


def activate_user_pro_plan(
    user: models.User,
    plan_key: str,
    days: int,
    currency: str = "INR",
    razorpay_order_id: Optional[str] = None,
    razorpay_payment_id: Optional[str] = None,
) -> datetime.datetime:
    """Extends or activates PRO subscription and syncs both pro_expiry and pro_expires_at."""
    now = datetime.datetime.now()
    base_dt = now
    if user.is_pro and user.pro_expiry and user.pro_expiry > now:
        base_dt = user.pro_expiry
    expiry_dt = base_dt + datetime.timedelta(days=days)

    user.is_pro = True
    user.pro_expiry = expiry_dt
    user.pro_expires_at = expiry_dt.isoformat()
    user.subscription_plan = f"pro_{plan_key}"
    user.subscription_currency = currency.upper()
    if razorpay_order_id:
        user.razorpay_order_id = razorpay_order_id
    if razorpay_payment_id:
        user.razorpay_payment_id = razorpay_payment_id
    return expiry_dt


@app.get("/subscription/status", response_model=AppSubscriptionStatusResponse)
def get_app_subscription_status(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Returns the current user's trial countdown, pro status, and pricing options ($1 USD / ₹89 INR)."""
    now = datetime.datetime.now()
    
    # Check trial validity
    trial_active = False
    trial_days_left = 0
    trial_hours_left = 0
    
    if current_user.trial_ends_at:
        try:
            trial_dt = datetime.datetime.fromisoformat(current_user.trial_ends_at)
            if trial_dt > now:
                diff = trial_dt - now
                trial_active = True
                trial_days_left = diff.days
                trial_hours_left = int(diff.total_seconds() // 3600)
        except Exception:
            pass
    else:
        # Initialize 3-day trial if missing
        trial_dt = now + datetime.timedelta(days=3)
        current_user.trial_ends_at = trial_dt.isoformat()
        db.commit()
        trial_active = True
        trial_days_left = 3
        trial_hours_left = 72

    # Check Pro status (supports both DateTime pro_expiry and legacy ISO string pro_expires_at)
    is_pro = bool(current_user.is_pro)
    exp_dt = current_user.pro_expiry
    if not exp_dt and current_user.pro_expires_at:
        try:
            exp_dt = datetime.datetime.fromisoformat(current_user.pro_expires_at)
        except Exception:
            exp_dt = None
    if is_pro and exp_dt:
        if exp_dt < now:
            is_pro = False
            current_user.is_pro = False
            current_user.subscription_plan = "free_expired"
            db.commit()
        elif not current_user.pro_expiry:
            current_user.pro_expiry = exp_dt
            db.commit()

    can_access_pro = is_pro or trial_active
    pending_payment = db.query(models.Payment).filter(
        models.Payment.user_id == current_user.id,
        models.Payment.status == "pending_verification"
    ).order_by(models.Payment.id.desc()).first()

    return {
        "user_id": current_user.id,
        "name": current_user.name,
        "email": current_user.email,
        "is_admin": bool(current_user.is_admin),
        "is_pro": is_pro,
        "subscription_plan": current_user.subscription_plan or ("trial" if trial_active else "free_expired"),
        "subscription_currency": current_user.subscription_currency or "USD",
        "trial_ends_at": current_user.trial_ends_at,
        "trial_days_left": trial_days_left,
        "trial_hours_left": trial_hours_left,
        "trial_is_active": trial_active,
        "pro_expires_at": current_user.pro_expires_at,
        "can_access_pro": can_access_pro,
        "has_pending_payment": bool(pending_payment),
        "pending_utr": pending_payment.payment_id_or_utr if pending_payment else None,
        "free_features": ["tasks", "sticky-notes"],
        "pro_features": [
            "chat", "habits", "notes", "subscriptions", "projects", 
            "flashcards", "analytics", "playstore", "jarvis_voice", 
            "audio_recorder", "web_clipper", "energy_tracker", "telegram_alerts"
        ],
        "pricing": PRICING_PLANS
    }


@app.post("/subscription/activate")
def activate_app_subscription(
    req: AppSubscriptionActivateRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Activates Pro plan for user ($1 USD or ₹89 INR)."""
    now = datetime.datetime.now()
    if req.plan == "pro_yearly":
        expiry = now + datetime.timedelta(days=365)
    else:
        expiry = now + datetime.timedelta(days=30)

    current_user.is_pro = True
    current_user.subscription_plan = req.plan
    current_user.subscription_currency = req.currency.upper()
    current_user.pro_expiry = expiry
    current_user.pro_expires_at = expiry.isoformat()
    db.commit()
    db.refresh(current_user)

    pricing_info = PRICING_PLANS.get(current_user.subscription_currency, PRICING_PLANS["USD"])
    price_text = pricing_info["yearly_formatted"] if req.plan == "pro_yearly" else pricing_info["monthly_formatted"]

    return {
        "message": f"🎉 Congratulations! NOVA Pro activated successfully ({price_text}). All premium features unlocked!",
        "is_pro": True,
        "subscription_plan": current_user.subscription_plan,
        "subscription_currency": current_user.subscription_currency,
        "pro_expires_at": current_user.pro_expires_at,
        "can_access_pro": True
    }


@app.post("/subscription/reset-trial")
def reset_trial(
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Resets 3-day trial for testing purposes."""
    trial_dt = datetime.datetime.now() + datetime.timedelta(days=3)
    current_user.is_pro = False
    current_user.subscription_plan = "trial"
    current_user.trial_ends_at = trial_dt.isoformat()
    current_user.pro_expiry = None
    current_user.pro_expires_at = None
    db.commit()
    return {"message": "3-day free trial reset successfully!", "trial_ends_at": current_user.trial_ends_at}


# =====================================================================
# DUAL-MODE PRO PAYMENT ENDPOINTS (RAZORPAY + DIRECT UPI / BANK UTR)
# =====================================================================

@app.post("/api/payment/create-order")
def create_razorpay_order(
    req: PaymentCreateOrderRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Mode A: Creates a Razorpay order in INR (amount * 100 paise) for the selected PRO plan."""
    if current_user.id == 1 and current_user.email == "user@nova.ai":
        raise HTTPException(status_code=401, detail="Please sign in first before upgrading to PRO.")
    plan_key, amount_inr, _ = normalize_pro_plan(req.plan)
    key_id = (os.getenv("RAZORPAY_KEY_ID") or "").strip()
    key_secret = (os.getenv("RAZORPAY_KEY_SECRET") or "").strip()

    if not key_id or not key_secret:
        raise HTTPException(
            status_code=400,
            detail="Razorpay keys are not configured. Please use Direct UPI QR / Bank Transfer or set RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET."
        )

    client = razorpay.Client(auth=(key_id, key_secret))
    amount_paise = amount_inr * 100
    try:
        order = client.order.create({
            "amount": amount_paise,
            "currency": "INR",
            "payment_capture": 1,
            "notes": {
                "user_id": str(current_user.id),
                "plan": plan_key
            }
        })
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to create Razorpay order: {exc}")

    order_id = order["id"]
    current_user.razorpay_order_id = order_id

    payment_log = models.Payment(
        user_id=current_user.id,
        payment_method="razorpay",
        plan=plan_key,
        amount=amount_inr,
        currency="INR",
        order_id=order_id,
        payment_id_or_utr=f"order_{order_id}",
        status="created",
    )
    db.add(payment_log)
    db.commit()

    return {
        "order_id": order_id,
        "amount": amount_paise,
        "amount_inr": amount_inr,
        "currency": "INR",
        "key_id": key_id,
        "plan": plan_key,
        "user_name": current_user.name,
        "user_email": current_user.email,
    }


@app.post("/api/payment/verify")
def verify_razorpay_payment(
    req: PaymentVerifyRequest,
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Mode A: Verifies Razorpay payment signature and unlocks NOVA PRO immediately."""
    if current_user.id == 1 and current_user.email == "user@nova.ai":
        raise HTTPException(status_code=401, detail="Please sign in first before verifying payment.")
    plan_key, amount_inr, days = normalize_pro_plan(req.plan)
    key_id = (os.getenv("RAZORPAY_KEY_ID") or "").strip()
    key_secret = (os.getenv("RAZORPAY_KEY_SECRET") or "").strip()

    if not key_id or not key_secret:
        raise HTTPException(status_code=400, detail="Razorpay keys are not configured.")

    existing_paid = db.query(models.Payment).filter(
        models.Payment.payment_id_or_utr == req.razorpay_payment_id,
        models.Payment.status == "paid"
    ).first()
    if existing_paid:
        raise HTTPException(status_code=400, detail="This payment has already been verified.")

    client = razorpay.Client(auth=(key_id, key_secret))
    try:
        client.utility.verify_payment_signature({
            "razorpay_order_id": req.razorpay_order_id,
            "razorpay_payment_id": req.razorpay_payment_id,
            "razorpay_signature": req.razorpay_signature,
        })
    except Exception:
        order_row = db.query(models.Payment).filter(
            models.Payment.order_id == req.razorpay_order_id
        ).first()
        if order_row:
            order_row.status = "failed"
            db.commit()
        raise HTTPException(status_code=400, detail="Razorpay signature verification failed.")

    expiry_dt = activate_user_pro_plan(
        current_user,
        plan_key=plan_key,
        days=days,
        currency="INR",
        razorpay_order_id=req.razorpay_order_id,
        razorpay_payment_id=req.razorpay_payment_id,
    )

    payment_row = db.query(models.Payment).filter(
        models.Payment.order_id == req.razorpay_order_id
    ).first()
    if payment_row:
        payment_row.payment_id_or_utr = req.razorpay_payment_id
        payment_row.status = "paid"
    else:
        db.add(models.Payment(
            user_id=current_user.id,
            payment_method="razorpay",
            plan=plan_key,
            amount=amount_inr,
            currency="INR",
            order_id=req.razorpay_order_id,
            payment_id_or_utr=req.razorpay_payment_id,
            status="paid",
        ))

    db.commit()
    db.refresh(current_user)

    return {
        "status": "ok",
        "message": f"🎉 Payment verified! NOVA PRO ({plan_key}) activated.",
        "is_pro": True,
        "pro_expiry": expiry_dt.isoformat(),
        "user": UserResponse.model_validate(current_user),
    }


@app.get("/api/payment/direct-details")
def get_direct_payment_details(
    plan: str = Query("monthly"),
    current_user: models.User = Depends(auth.get_current_user_optional),
):
    """Mode B: Returns merchant UPI/Bank details from env and a dynamic upi://pay deep-link URI."""
    plan_key, amount_inr, _ = normalize_pro_plan(plan)
    details = get_merchant_payout_details()
    upi_uri = (
        f"upi://pay?pa={urllib.parse.quote(details['merchant_upi_id'])}"
        f"&pn={urllib.parse.quote(details['merchant_name'])}"
        f"&am={amount_inr}&cu=INR"
        f"&tn={urllib.parse.quote(f'NOVA PRO {plan_key.title()}')}"
    )
    return {
        **details,
        "plan": plan_key,
        "amount": amount_inr,
        "currency": "INR",
        "upi_uri": upi_uri,
        "razorpay_configured": bool((os.getenv("RAZORPAY_KEY_ID") or "").strip() and (os.getenv("RAZORPAY_KEY_SECRET") or "").strip()),
    }


PROOFS_UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "uploads", "proofs")
ALLOWED_PROOF_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".heic", ".heif", ".bmp"}
MAX_PROOF_BYTES = 15 * 1024 * 1024  # 15 MB

DUMMY_UTR_PATTERNS = {
    "123456789012",
    "012345678901",
    "987654321098",
    "210987654321",
    "123456123456",
    "112233445566",
    "001122334455",
}


def is_dummy_utr(utr: str) -> bool:
    """Rejects obvious fake/dummy 12-digit UTR patterns."""
    if len(set(utr)) == 1:
        return True
    if utr in DUMMY_UTR_PATTERNS:
        return True
    # Reject repeating 2-digit, 3-digit, or 4-digit cycles (e.g. 121212121212, 123123123123)
    for period in (2, 3, 4):
        if utr[:period] * (12 // period) == utr:
            return True
    return False


def save_payment_proof_file(proof_file: UploadFile) -> str:
    """Validates and saves uploaded screenshot proof safely, returning its /static/uploads/proofs URL."""
    orig_name = os.path.basename(proof_file.filename or "proof.png")
    _, ext = os.path.splitext(orig_name.lower())
    content_type = (proof_file.content_type or "").lower()

    if ext not in ALLOWED_PROOF_EXTS:
        if "png" in content_type:
            ext = ".png"
        elif "webp" in content_type:
            ext = ".webp"
        elif "gif" in content_type:
            ext = ".gif"
        elif "heic" in content_type or "heif" in content_type:
            ext = ".heic"
        elif "jpeg" in content_type or "jpg" in content_type or content_type.startswith("image/"):
            ext = ".jpg"
        else:
            print(f"[SUBMIT-UTR 400] Invalid file type: name={orig_name}, content_type={content_type}")
            raise HTTPException(status_code=400, detail="Please upload a valid payment screenshot image (PNG, JPG, WEBP, HEIC).")

    data = proof_file.file.read(MAX_PROOF_BYTES + 1)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded payment screenshot is empty.")
    if len(data) > MAX_PROOF_BYTES:
        raise HTTPException(status_code=400, detail="Payment screenshot must be 5 MB or smaller.")

    os.makedirs(PROOFS_UPLOAD_DIR, exist_ok=True)
    safe_name = f"utr_{uuid.uuid4().hex}{ext}"
    dest_path = os.path.join(PROOFS_UPLOAD_DIR, safe_name)
    with open(dest_path, "wb") as f:
        f.write(data)
    return f"/static/uploads/proofs/{safe_name}"


@app.post("/api/payment/submit-utr")
def submit_direct_utr(
    plan: str = Form("monthly"),
    amount: Optional[int] = Form(None),
    utr_number: str = Form(...),
    proof_file: UploadFile = File(...),
    current_user: models.User = Depends(auth.get_current_user_optional),
    db: Session = Depends(get_db)
):
    """Mode B: Validates 12-digit UTR + screenshot proof and queues for admin approval (never unlocks PRO immediately)."""
    if current_user.id == 1 and current_user.email == "user@nova.ai":
        raise HTTPException(status_code=401, detail="Please sign in first before submitting payment details.")
    plan_key, expected_amount, _ = normalize_pro_plan(plan)
    utr_clean = re.sub(r"\s+", "", utr_number or "")

    if not re.fullmatch(r"\d{12}", utr_clean):
        print(f"[SUBMIT-UTR 400] Invalid 12-digit UTR: {utr_clean!r}")
        raise HTTPException(status_code=400, detail="Please enter a valid 12-digit UTR / Reference number.")

    if is_dummy_utr(utr_clean):
        print(f"[SUBMIT-UTR 400] Dummy UTR rejected: {utr_clean!r}")
        raise HTTPException(status_code=400, detail="Invalid or dummy UTR pattern detected. Please enter your real bank/UPI UTR number.")

    if amount is not None and int(amount) != expected_amount:
        print(f"[SUBMIT-UTR 400] Amount mismatch: got={amount}, expected={expected_amount}")
        raise HTTPException(status_code=400, detail=f"Amount mismatch. Expected ₹{expected_amount} for {plan_key} plan.")

    existing = db.query(models.Payment).filter(
        models.Payment.payment_id_or_utr == utr_clean
    ).first()
    if existing:
        print(f"[SUBMIT-UTR 400] Duplicate UTR rejected: {utr_clean!r}")
        raise HTTPException(status_code=400, detail="This UTR number has already been submitted.")

    proof_url = save_payment_proof_file(proof_file)

    payment_log = models.Payment(
        user_id=current_user.id,
        payment_method="direct_upi_bank",
        plan=plan_key,
        amount=expected_amount,
        currency="INR",
        order_id=None,
        payment_id_or_utr=utr_clean,
        proof_url=proof_url,
        status="pending_verification",
    )
    db.add(payment_log)
    db.commit()
    db.refresh(payment_log)

    return {
        "status": "pending_verification",
        "message": "Payment details submitted! Your payment will be verified within 24 hours, after which your PRO plan will be unlocked automatically.",
        "payment_id": payment_log.id,
        "utr_number": utr_clean,
        "proof_url": proof_url,
        "is_pro": bool(current_user.is_pro),
    }


# =====================================================================
# ADMIN PAYMENT VERIFICATION ENDPOINTS (BUILT-IN ADMIN: dhanujdvg@gmail.com)
# =====================================================================

@app.get("/api/admin/payments")
def list_all_admin_payments(
    admin_user: models.User = Depends(auth.get_current_admin_user),
    db: Session = Depends(get_db)
):
    """Lists all UTR payment submissions (pending_verification first, plus approved/declined history)."""
    rows = db.query(models.Payment).order_by(models.Payment.id.desc()).all()
    # Sort pending_verification to the top while keeping newest-first order
    rows.sort(key=lambda p: 0 if p.status == "pending_verification" else 1)

    results = []
    for p in rows:
        user = db.query(models.User).filter(models.User.id == p.user_id).first()
        results.append({
            "payment_id": p.id,
            "user_id": p.user_id,
            "user_email": user.email if user else "unknown",
            "user_name": user.name if user else "Unknown",
            "payment_method": p.payment_method,
            "plan": p.plan,
            "amount": p.amount,
            "currency": p.currency,
            "utr_number": p.payment_id_or_utr,
            "proof_url": p.proof_url,
            "status": p.status,
            "rejection_reason": p.rejection_reason,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        })
    return {"payments": results, "count": len(results)}


@app.post("/api/admin/payments/{payment_id}/approve")
def approve_pending_payment(
    payment_id: int,
    admin_user: models.User = Depends(auth.get_current_admin_user),
    db: Session = Depends(get_db)
):
    """Approves a pending UTR payment (status='approved') and unlocks PRO for the user."""
    payment = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found.")
    if payment.status in ("approved", "paid"):
        raise HTTPException(status_code=400, detail="Payment is already approved.")

    user = db.query(models.User).filter(models.User.id == payment.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Associated user not found.")

    plan_key, _, days = normalize_pro_plan(payment.plan)
    expiry_dt = activate_user_pro_plan(user, plan_key=plan_key, days=days, currency=payment.currency or "INR")
    payment.status = "approved"
    payment.rejection_reason = None
    db.commit()
    db.refresh(user)

    return {
        "status": "approved",
        "message": f"Payment #{payment_id} approved. PRO unlocked for {user.email}.",
        "payment_id": payment.id,
        "user_id": user.id,
        "is_pro": True,
        "pro_expiry": expiry_dt.isoformat(),
    }


@app.post("/api/admin/payments/{payment_id}/decline")
@app.post("/api/admin/payments/{payment_id}/reject")
def decline_pending_payment(
    payment_id: int,
    req: Optional[AdminPaymentRejectRequest] = None,
    admin_user: models.User = Depends(auth.get_current_admin_user),
    db: Session = Depends(get_db)
):
    """Declines a pending UTR payment (status='declined') and keeps user.is_pro = False."""
    payment = db.query(models.Payment).filter(models.Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found.")
    if payment.status in ("approved", "paid"):
        raise HTTPException(status_code=400, detail="Cannot decline an already approved payment.")

    user = db.query(models.User).filter(models.User.id == payment.user_id).first()
    if user:
        user.is_pro = False

    payment.status = "declined"
    payment.rejection_reason = (req.reason.strip() if req and req.reason else "UTR/proof verification declined")
    db.commit()

    return {
        "status": "declined",
        "message": f"Payment #{payment_id} declined.",
        "payment_id": payment.id,
        "reason": payment.rejection_reason,
    }



# =====================================================================
# STATIC WEB & PWA FRONTEND
# =====================================================================

static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/static", StaticFiles(directory=static_dir), name="static")

    @app.get("/")
    def serve_index():
        return FileResponse(os.path.join(static_dir, "index.html"))

    @app.get("/admin")
    def serve_admin():
        return FileResponse(os.path.join(static_dir, "admin.html"))

    @app.get("/app")
    def serve_app():
        return FileResponse(os.path.join(static_dir, "index.html"))
else:
    @app.get("/")
    def home():
        return {
            "name": "NOVA AI Assistant API",
            "version": "2.1.0",
            "status": "online",
            "docs": "/docs"
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)