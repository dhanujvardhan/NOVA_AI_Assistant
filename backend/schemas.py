from pydantic import BaseModel, Field, field_validator
from typing import Optional, List, Dict, Any, Union
import datetime
import json


class SubTaskItem(BaseModel):
    id: Optional[int] = None
    title: str
    done: bool = False


class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None
    priority: Optional[str] = "Medium"
    category: Optional[str] = "General"
    recurrence: Optional[str] = "none"  # none, daily, weekdays, weekly, monthly
    status: Optional[str] = "todo"  # todo, in_progress, review, done
    quadrant: Optional[str] = "q2"  # q1, q2, q3, q4
    assigned_to: Optional[str] = None
    project_id: Optional[int] = None
    subtasks: Optional[List[Union[SubTaskItem, str]]] = Field(default_factory=list)


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None
    priority: Optional[str] = None
    category: Optional[str] = None
    recurrence: Optional[str] = None
    status: Optional[str] = None
    quadrant: Optional[str] = None
    assigned_to: Optional[str] = None
    project_id: Optional[int] = None
    completed: Optional[bool] = None
    subtasks: Optional[List[SubTaskItem]] = None


class KanbanMoveRequest(BaseModel):
    status: str  # todo, in_progress, review, done


class EisenhowerMoveRequest(BaseModel):
    quadrant: str  # q1, q2, q3, q4


class TaskResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None
    priority: str = "Medium"
    category: str = "General"
    recurrence: str = "none"
    status: str = "todo"
    quadrant: str = "q2"
    assigned_to: Optional[str] = None
    project_id: Optional[int] = None
    completed: bool = False
    subtasks: List[SubTaskItem] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    @field_validator("subtasks", mode="before")
    @classmethod
    def parse_subtasks(cls, v):
        if isinstance(v, str):
            try:
                data = json.loads(v)
                if isinstance(data, list):
                    res = []
                    for idx, item in enumerate(data):
                        if isinstance(item, str):
                            res.append({"id": idx + 1, "title": item, "done": False})
                        elif isinstance(item, dict):
                            res.append(item)
                    return res
            except Exception:
                return []
        elif isinstance(v, list):
            res = []
            for idx, item in enumerate(v):
                if isinstance(item, str):
                    res.append({"id": idx + 1, "title": item, "done": False})
                elif isinstance(item, dict) or isinstance(item, SubTaskItem):
                    res.append(item)
            return res
        return []

    class Config:
        from_attributes = True


class TaskStatsResponse(BaseModel):
    total_tasks: int
    completed_tasks: int
    pending_tasks: int
    completion_rate: float
    overdue_tasks: int
    today_tasks: int
    high_priority_tasks: int
    by_category: Dict[str, int]
    by_priority: Dict[str, int]


# --- Note Schemas ---

class NoteCreate(BaseModel):
    title: str
    content: str
    tags: Optional[str] = None
    category: Optional[str] = "General"


class NoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[str] = None
    category: Optional[str] = None


class NoteResponse(BaseModel):
    id: int
    title: str
    content: str
    tags: Optional[str] = None
    category: str = "General"
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    class Config:
        from_attributes = True


# --- Sticky Note Schemas ---

class StickyNoteCreate(BaseModel):
    title: Optional[str] = ""
    content: str
    color: Optional[str] = "yellow"
    is_pinned: Optional[bool] = False
    tags: Optional[str] = None


class StickyNoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    color: Optional[str] = None
    is_pinned: Optional[bool] = None
    tags: Optional[str] = None


class StickyNoteResponse(BaseModel):
    id: int
    title: Optional[str] = ""
    content: str
    color: str = "yellow"
    is_pinned: bool = False
    tags: Optional[str] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    class Config:
        from_attributes = True


class AIPolishNoteRequest(BaseModel):
    text: str
    style: Optional[str] = "bullet_points"  # "bullet_points", "grammar_fix", "action_items", "summary"


class AIPolishNoteResponse(BaseModel):
    polished_text: str
    title_suggestion: Optional[str] = None



# --- AI Feature Schemas ---

class AIChatRequest(BaseModel):
    message: str
    lang: Optional[str] = "en"


class AIChatResponse(BaseModel):
    reply: str
    action_type: Optional[str] = "none"  # "task_created", "tasks_listed", "briefing", "none"
    data: Optional[Any] = None


class AIParsedTaskRequest(BaseModel):
    prompt: str
    auto_create: bool = False


class AIParsedTaskResponse(BaseModel):
    task: TaskCreate
    message: str
    created_task: Optional[TaskResponse] = None


class AISubtaskRequest(BaseModel):
    task_title: str
    task_description: Optional[str] = None


class AISubtaskResponse(BaseModel):
    task_title: str
    subtasks: List[str]


class AIBriefingResponse(BaseModel):
    date: str
    greeting: str
    summary: str
    overdue_count: int
    today_count: int
    urgent_count: int
    urgent_tasks: List[Dict[str, Any]]
    today_tasks: List[Dict[str, Any]]
    productivity_tip: str


# --- User Authentication Schemas ---

class UserRegister(BaseModel):
    name: str
    email: str
    password: str
    phone: Optional[str] = None


class UserLogin(BaseModel):
    identifier: str  # Email or Phone
    password: str


class GoogleAuthRequest(BaseModel):
    email: str
    name: str
    password: Optional[str] = None
    google_id: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    identifier: str  # Email or phone


class ResetPasswordRequest(BaseModel):
    identifier: str
    reset_code: str
    new_password: str


class OTPSendRequest(BaseModel):
    identifier: str  # Email address or mobile number
    channel: Optional[str] = None  # "email" or "phone" (auto-detected if omitted)
    purpose: Optional[str] = "login"  # "login" or "reset"


class OTPSendResponse(BaseModel):
    message: str
    channel: str
    identifier: str
    expires_in_seconds: int = 300
    delivery_mode: str  # "smtp", "sms", or "local_dev"
    dev_otp: Optional[str] = None


class OTPVerifyRequest(BaseModel):
    identifier: str
    otp: str
    channel: Optional[str] = None
    name: Optional[str] = None
    password: Optional[str] = None


class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    phone: Optional[str] = None
    provider: str
    is_admin: bool = False
    is_pro: bool = False
    trial_ends_at: Optional[str] = None
    pro_expires_at: Optional[str] = None
    pro_expiry: Optional[datetime.datetime] = None
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    subscription_plan: str = "trial"
    subscription_currency: str = "USD"
    created_at: Optional[str] = None

    class Config:
        from_attributes = True


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Habit Tracker Schemas ---

class HabitCreate(BaseModel):
    title: str
    category: Optional[str] = "Health"
    frequency: Optional[str] = "daily"  # daily, weekdays, weekly
    target_days: Optional[int] = 7


class HabitUpdate(BaseModel):
    title: Optional[str] = None
    category: Optional[str] = None
    frequency: Optional[str] = None
    target_days: Optional[int] = None


class HabitResponse(BaseModel):
    id: int
    title: str
    category: str = "Health"
    frequency: str = "daily"
    target_days: int = 7
    streak: int = 0
    best_streak: int = 0
    xp: int = 0
    completed_dates: List[str] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    @field_validator("completed_dates", mode="before")
    @classmethod
    def parse_completed_dates(cls, v):
        if isinstance(v, str):
            try:
                data = json.loads(v)
                if isinstance(data, list):
                    return data
            except Exception:
                return []
        elif isinstance(v, list):
            return v
        return []

    class Config:
        from_attributes = True


class HabitToggleResponse(BaseModel):
    habit: HabitResponse
    date: str
    completed: bool
    current_streak: int
    xp_earned: int
    level: int
    badge: Optional[str] = None


class HabitStatsResponse(BaseModel):
    total_habits: int
    total_xp: int
    level: int
    level_title: str
    today_completed_count: int
    best_overall_streak: int
    active_badges: List[Dict[str, Any]]


# --- OCR Scanner Schemas ---

class OCRScanRequest(BaseModel):
    image_base64: str  # Base64 data URI of captured image or document
    scan_type: Optional[str] = "auto"  # "auto", "tasks", "sticky_note"


class OCRScanResponse(BaseModel):
    extracted_text: str
    detected_tasks: List[TaskCreate] = Field(default_factory=list)
    detected_notes: List[Dict[str, Any]] = Field(default_factory=list)
    summary: str


# --- App PIN / Biometric Lock Schemas ---

class PINLockRequest(BaseModel):
    pin_code: str  # 4-6 digit PIN


class PINVerifyRequest(BaseModel):
    pin_code: str


class PINStatusResponse(BaseModel):
    has_pin: bool
    pin_configured: bool = False


# --- Subscription & Bill Manager Schemas ---

class SubscriptionCreate(BaseModel):
    title: str
    amount: Union[str, float, int]
    currency: Optional[str] = "₹"
    billing_cycle: Optional[str] = "monthly"  # monthly, yearly, quarterly
    next_due_date: str  # YYYY-MM-DD
    category: Optional[str] = "Entertainment"
    auto_renew: Optional[bool] = True
    notes: Optional[str] = None


class SubscriptionUpdate(BaseModel):
    title: Optional[str] = None
    amount: Optional[Union[str, float, int]] = None
    currency: Optional[str] = None
    billing_cycle: Optional[str] = None
    next_due_date: Optional[str] = None
    category: Optional[str] = None
    auto_renew: Optional[bool] = None
    notes: Optional[str] = None


class SubscriptionResponse(BaseModel):
    id: int
    title: str
    amount: Union[str, float]
    currency: str = "₹"
    billing_cycle: str = "monthly"
    next_due_date: str
    category: str = "Entertainment"
    auto_renew: bool = True
    notes: Optional[str] = None
    days_until_due: Optional[int] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    class Config:
        from_attributes = True


class SubscriptionSummaryResponse(BaseModel):
    total_monthly_spend: float
    total_subscriptions: int
    upcoming_due_count: int
    subscriptions: List[SubscriptionResponse]


# --- NOVA Pro App Subscription & Trial Paywall Schemas ---

class AppSubscriptionStatusResponse(BaseModel):
    is_pro: bool
    is_trial_active: bool
    trial_days_left: int
    trial_hours_left: int
    trial_ends_at: str
    pro_expires_at: Optional[str] = None
    subscription_plan: str
    subscription_currency: str
    can_access_pro: bool
    pricing: Dict[str, Any]


class AppSubscriptionActivateRequest(BaseModel):
    plan: Optional[str] = "pro_monthly"  # pro_monthly, pro_yearly
    currency: Optional[str] = "USD"  # USD ($1/mo) or INR (₹89/mo)
    payment_method: Optional[str] = "upi"  # upi, card, gpay, phonepe, stripe, paypal


# --- AI Productivity Coach & Retrospective Schemas ---

class ProductivityCoachResponse(BaseModel):
    overall_score: int  # 0 to 100
    level_title: str
    weekly_summary: str
    strengths: List[str]
    growth_areas: List[str]
    procrastination_index: str  # "Low", "Moderate", "High"
    focus_analysis: str
    ai_recommendations: List[str]
    generated_at: str


# --- Telegram Real-Time Notification Schemas ---

class TelegramConfigRequest(BaseModel):
    telegram_chat_id: Optional[str] = None
    telegram_bot_token: Optional[str] = None


class TelegramBroadcastRequest(BaseModel):
    bot_token: Optional[str] = None
    chat_id: Optional[str] = None
    message: str
    save_chat_id: bool = False


# --- Persona Schemas ---

class PersonaUpdateRequest(BaseModel):
    persona: str  # default, drill_sergeant, study_buddy, executive, zen


# --- Project & Milestone Roadmap Schemas ---

class MilestoneItem(BaseModel):
    id: Optional[int] = None
    title: str
    done: bool = False
    due_date: Optional[str] = None


class ProjectCreate(BaseModel):
    title: str
    description: Optional[str] = None
    category: Optional[str] = "General"
    color: Optional[str] = "#00f0ff"
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    milestones: Optional[List[MilestoneItem]] = Field(default_factory=list)


class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    color: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    progress: Optional[int] = None
    status: Optional[str] = None
    milestones: Optional[List[MilestoneItem]] = None


class ProjectProgressUpdate(BaseModel):
    progress: int  # 0 to 100


class ProjectResponse(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    category: str = "General"
    color: str = "#00f0ff"
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    progress: int = 0
    status: str = "active"
    milestones: List[MilestoneItem] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    @field_validator("milestones", mode="before")
    @classmethod
    def parse_milestones(cls, v):
        if isinstance(v, str):
            try:
                data = json.loads(v)
                if isinstance(data, list):
                    return data
            except Exception:
                return []
        elif isinstance(v, list):
            return v
        return []

    class Config:
        from_attributes = True


# --- Energy & Mood vs Productivity Schemas ---

class EnergyLogCreate(BaseModel):
    date: Optional[str] = None
    energy_score: int = Field(default=3, ge=1, le=5)  # 1 to 5
    mood: str = "focused"  # happy, focused, calm, tired, stressed
    notes: Optional[str] = None


class EnergyLogResponse(BaseModel):
    id: int
    date: str
    energy_score: int
    mood: str
    notes: Optional[str] = None
    created_at: Optional[str] = None

    class Config:
        from_attributes = True


class EnergyAnalyticsResponse(BaseModel):
    average_energy: float
    dominant_mood: str
    best_productivity_energy: str
    burnout_risk: str  # "Low", "Moderate", "High"
    recent_logs: List[EnergyLogResponse]


# --- Flashcards & Spaced Repetition (SRS) Schemas ---

class FlashcardCreate(BaseModel):
    deck_name: Optional[str] = "General Knowledge"
    question: str
    answer: str


class FlashcardUpdate(BaseModel):
    deck_name: Optional[str] = None
    question: Optional[str] = None
    answer: Optional[str] = None


class FlashcardReviewRequest(BaseModel):
    rating: str  # "again", "hard", "good", "easy"


class FlashcardResponse(BaseModel):
    id: int
    deck_name: str
    question: str
    answer: str
    interval_days: int
    ease_factor: str
    review_count: int
    next_review_date: str
    created_at: Optional[str] = None

    class Config:
        from_attributes = True


class GenerateFlashcardsRequest(BaseModel):
    text: str
    deck_name: Optional[str] = "Auto-Generated Deck"


class GenerateFlashcardsResponse(BaseModel):
    deck_name: str
    cards_generated: int
    flashcards: List[FlashcardCreate]


# --- Audio Transcribe & Meeting Action Item Schemas ---

class AudioTranscribeRequest(BaseModel):
    audio_base64: Optional[str] = None
    transcript_text: Optional[str] = None
    meeting_title: Optional[str] = "Audio Meeting / Lecture Memo"


class AudioTranscribeResponse(BaseModel):
    title: str
    summary: str
    key_takeaways: List[str]
    action_tasks: List[TaskCreate]
    cleaned_transcript: str


# --- Web Clipper & Smart Article Summarizer Schemas ---

class WebClipRequest(BaseModel):
    url: Optional[str] = None
    raw_text: Optional[str] = None
    create_note: bool = True
    create_tasks: bool = True


class WebClipResponse(BaseModel):
    title: str
    url: Optional[str] = None
    summary: str
    key_points: List[str]
    action_items: List[str]
    note_id: Optional[int] = None


# --- App Subscription & 3-Day Trial Schemas ---

class AppSubscriptionPricing(BaseModel):
    currency: str  # USD or INR
    symbol: str  # $ or ₹
    monthly_price: float
    yearly_price: float
    monthly_formatted: str
    yearly_formatted: str


class AppSubscriptionStatusResponse(BaseModel):
    user_id: int
    name: str
    email: str
    is_admin: bool = False
    is_pro: bool
    subscription_plan: str  # trial, pro_monthly, pro_yearly, free_expired
    subscription_currency: str  # USD or INR
    trial_ends_at: Optional[str] = None
    trial_days_left: int = 0
    trial_hours_left: int = 0
    trial_is_active: bool = False
    pro_expires_at: Optional[str] = None
    can_access_pro: bool = True
    has_pending_payment: bool = False
    pending_utr: Optional[str] = None
    free_features: List[str] = ["tasks", "sticky-notes"]
    pro_features: List[str] = [
        "chat", "habits", "notes", "subscriptions", "projects", 
        "flashcards", "analytics", "playstore", "jarvis_voice", 
        "audio_recorder", "web_clipper", "energy_tracker", "telegram_alerts"
    ]
    pricing: Dict[str, AppSubscriptionPricing]


class AppSubscriptionActivateRequest(BaseModel):
    plan: str = "pro_monthly"  # pro_monthly, pro_yearly
    currency: str = "USD"  # USD or INR
    payment_method: str = "card"  # upi, qr, card, gpay, phonepe, stripe


class PaymentCreateOrderRequest(BaseModel):
    plan: str = "monthly"  # monthly or yearly


class PaymentVerifyRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    plan: str = "monthly"


class PaymentSubmitUTRRequest(BaseModel):
    plan: str = "monthly"
    amount: Optional[int] = None
    utr_number: str


class AdminPaymentRejectRequest(BaseModel):
    reason: Optional[str] = None