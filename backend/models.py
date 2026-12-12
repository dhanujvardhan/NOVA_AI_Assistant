from sqlalchemy import Column, Integer, String, Boolean, Text, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from database import Base
import datetime


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, nullable=True)
    name = Column(String, nullable=False)
    hashed_password = Column(String, nullable=True)
    provider = Column(String, default="local")  # "local", "google", "phone"
    reset_code = Column(String, nullable=True)
    pin_code = Column(String, nullable=True)  # Biometric / App PIN Lock
    telegram_chat_id = Column(String, nullable=True)  # Telegram Real-time Alerts
    telegram_bot_token = Column(String, nullable=True)  # Custom Telegram Bot Token
    persona = Column(String, default="default")  # default, drill_sergeant, study_buddy, executive, zen
    is_admin = Column(Boolean, default=False)  # Built-in Admin Flag
    is_pro = Column(Boolean, default=False)  # PRO Subscriber
    trial_ends_at = Column(String, default=lambda: (datetime.datetime.now() + datetime.timedelta(days=3)).isoformat())  # 3-Day Free Trial
    pro_expires_at = Column(String, nullable=True)  # Pro Subscription Expiry (ISO String)
    pro_expiry = Column(DateTime, nullable=True)  # Pro Subscription Expiry (DateTime)
    razorpay_order_id = Column(String, nullable=True)
    razorpay_payment_id = Column(String, nullable=True)
    subscription_plan = Column(String, default="trial")  # trial, pro_monthly, pro_yearly, free_expired
    subscription_currency = Column(String, default="USD")  # USD ($1/mo) or INR (Rs 89/mo)
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())

    tasks = relationship("Task", back_populates="owner", cascade="all, delete-orphan")
    notes = relationship("Note", back_populates="owner", cascade="all, delete-orphan")
    sticky_notes = relationship("StickyNote", back_populates="owner", cascade="all, delete-orphan")
    habits = relationship("Habit", back_populates="owner", cascade="all, delete-orphan")
    subscriptions = relationship("Subscription", back_populates="owner", cascade="all, delete-orphan")
    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")
    energy_logs = relationship("EnergyLog", back_populates="owner", cascade="all, delete-orphan")
    flashcards = relationship("Flashcard", back_populates="owner", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="owner", cascade="all, delete-orphan")


class Task(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    title = Column(String, nullable=False)
    description = Column(String, nullable=True)
    date = Column(String, nullable=True)  # YYYY-MM-DD
    time = Column(String, nullable=True)  # HH:MM
    priority = Column(String, default="Medium")  # High, Medium, Low
    category = Column(String, default="General")  # Work, Personal, Study, Health, Finance, etc.
    recurrence = Column(String, default="none")  # none, daily, weekdays, weekly, monthly
    status = Column(String, default="todo")  # todo, in_progress, review, done (for Kanban Board)
    quadrant = Column(String, default="q2")  # q1, q2, q3, q4 (for Eisenhower Matrix)
    assigned_to = Column(String, nullable=True)  # Team/Family member name e.g. "Dhanu", "Alex"
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    completed = Column(Boolean, default=False)
    subtasks = Column(Text, default="[]")  # JSON string: [{"id": 1, "title": "...", "done": false}]
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.datetime.now().isoformat(), onupdate=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="tasks")
    project = relationship("Project", back_populates="tasks")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    title = Column(String, nullable=False)
    amount = Column(String, nullable=False)  # e.g., "499", "9.99"
    currency = Column(String, default="₹")
    billing_cycle = Column(String, default="monthly")  # monthly, yearly, quarterly
    next_due_date = Column(String, nullable=False)  # YYYY-MM-DD
    category = Column(String, default="Entertainment")  # Entertainment, Utilities, Software, Health, Finance
    auto_renew = Column(Boolean, default=True)
    notes = Column(String, nullable=True)
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.datetime.now().isoformat(), onupdate=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="subscriptions")


class Habit(Base):
    __tablename__ = "habits"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    title = Column(String, nullable=False)
    category = Column(String, default="Health")  # Health, Productivity, Study, Fitness, Mindset
    frequency = Column(String, default="daily")  # daily, weekdays, weekly
    target_days = Column(Integer, default=7)
    streak = Column(Integer, default=0)
    best_streak = Column(Integer, default=0)
    xp = Column(Integer, default=0)
    completed_dates = Column(Text, default="[]")  # JSON string of ["2026-09-29", "2026-09-30"]
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.datetime.now().isoformat(), onupdate=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="habits")


class Note(Base):
    __tablename__ = "notes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    title = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    tags = Column(String, nullable=True)
    category = Column(String, default="General")
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.datetime.now().isoformat(), onupdate=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="notes")


class StickyNote(Base):
    __tablename__ = "sticky_notes"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    title = Column(String, nullable=True)
    content = Column(Text, nullable=False)
    color = Column(String, default="yellow")  # yellow, green, pink, blue, purple, orange
    is_pinned = Column(Boolean, default=False)
    tags = Column(String, nullable=True)
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.datetime.now().isoformat(), onupdate=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="sticky_notes")


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    title = Column(String, nullable=False)
    description = Column(String, nullable=True)
    category = Column(String, default="General")  # Career, Study, Coding, Fitness, Startup
    color = Column(String, default="#00f0ff")
    start_date = Column(String, nullable=True)  # YYYY-MM-DD
    end_date = Column(String, nullable=True)  # YYYY-MM-DD
    progress = Column(Integer, default=0)  # 0 to 100
    status = Column(String, default="active")  # active, completed, on_hold
    milestones = Column(Text, default="[]")  # JSON: [{"id": 1, "title": "Milestone 1", "done": false, "due_date": "2026-10-15"}]
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())
    updated_at = Column(String, default=lambda: datetime.datetime.now().isoformat(), onupdate=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="projects")
    tasks = relationship("Task", back_populates="project")


class EnergyLog(Base):
    __tablename__ = "energy_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    date = Column(String, nullable=False)  # YYYY-MM-DD
    energy_score = Column(Integer, default=3)  # 1 to 5
    mood = Column(String, default="focused")  # happy, focused, calm, tired, stressed
    notes = Column(String, nullable=True)
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="energy_logs")


class Flashcard(Base):
    __tablename__ = "flashcards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    deck_name = Column(String, default="General Knowledge")
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    interval_days = Column(Integer, default=1)
    ease_factor = Column(String, default="2.5")
    review_count = Column(Integer, default=0)
    next_review_date = Column(String, default=lambda: datetime.datetime.now().strftime("%Y-%m-%d"))
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())

    owner = relationship("User", back_populates="flashcards")


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    role = Column(String, nullable=False)  # 'user' or 'assistant'
    content = Column(Text, nullable=False)
    timestamp = Column(String, default=lambda: datetime.datetime.now().isoformat())


class OTPCode(Base):
    __tablename__ = "otp_codes"

    id = Column(Integer, primary_key=True, index=True)
    identifier = Column(String, index=True, nullable=False)
    channel = Column(String, nullable=False)  # "email" or "phone"
    purpose = Column(String, default="login")  # "login", "register", "reset"
    otp_hash = Column(String, nullable=False)
    expires_at = Column(String, nullable=False)
    attempts = Column(Integer, default=0)
    used = Column(Boolean, default=False)
    created_at = Column(String, default=lambda: datetime.datetime.now().isoformat())


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1, index=True)
    payment_method = Column(String, nullable=False)  # "razorpay" or "direct_upi_bank"
    plan = Column(String, nullable=False)  # "monthly" or "yearly"
    amount = Column(Integer, nullable=False)
    currency = Column(String, default="INR")
    order_id = Column(String, nullable=True, index=True)
    payment_id_or_utr = Column(String, unique=True, index=True, nullable=False)
    proof_url = Column(String, nullable=True)
    rejection_reason = Column(String, nullable=True)
    status = Column(String, default="created")  # created, pending_verification, paid, rejected, failed
    created_at = Column(DateTime, default=datetime.datetime.now)

    owner = relationship("User", back_populates="payments")