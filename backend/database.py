from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
import sqlite3
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "assistant.db")
DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Initializes tables and ensures schema migrations are applied."""
    from models import User, Task, Note, StickyNote, Habit, Subscription, Project, EnergyLog, Flashcard, ChatHistory, OTPCode, Payment
    Base.metadata.create_all(bind=engine)

    # Safely check and add any missing columns in tasks, notes, users, chat_history
    try:
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()

        # Migrate tasks table
        c.execute("PRAGMA table_info(tasks)")
        task_cols = [row[1] for row in c.fetchall()]

        schema_updates = [
            ("user_id", "INTEGER DEFAULT 1"),
            ("priority", "TEXT DEFAULT 'Medium'"),
            ("category", "TEXT DEFAULT 'General'"),
            ("subtasks", "TEXT DEFAULT '[]'"),
            ("recurrence", "TEXT DEFAULT 'none'"),
            ("status", "TEXT DEFAULT 'todo'"),
            ("quadrant", "TEXT DEFAULT 'q2'"),
            ("assigned_to", "TEXT"),
            ("project_id", "INTEGER"),
            ("created_at", "TEXT"),
            ("updated_at", "TEXT")
        ]
        for col_name, col_def in schema_updates:
            if col_name not in task_cols:
                c.execute(f"ALTER TABLE tasks ADD COLUMN {col_name} {col_def}")

        # Migrate notes table
        c.execute("PRAGMA table_info(notes)")
        note_cols = [row[1] for row in c.fetchall()]
        if "user_id" not in note_cols:
            c.execute("ALTER TABLE notes ADD COLUMN user_id INTEGER DEFAULT 1")

        # Migrate chat_history table
        c.execute("PRAGMA table_info(chat_history)")
        chat_cols = [row[1] for row in c.fetchall()]
        if "user_id" not in chat_cols:
            c.execute("ALTER TABLE chat_history ADD COLUMN user_id INTEGER DEFAULT 1")

        # Migrate users table
        c.execute("PRAGMA table_info(users)")
        user_cols = [row[1] for row in c.fetchall()]
        if "reset_code" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN reset_code TEXT")
        if "pin_code" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN pin_code TEXT")
        if "telegram_chat_id" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN telegram_chat_id TEXT")
        if "telegram_bot_token" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN telegram_bot_token TEXT")
        if "persona" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN persona TEXT DEFAULT 'default'")
        if "is_admin" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT 0")
        if "is_pro" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN is_pro BOOLEAN DEFAULT 0")
        if "trial_ends_at" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN trial_ends_at TEXT")
        if "pro_expires_at" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN pro_expires_at TEXT")
        if "pro_expiry" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN pro_expiry DATETIME")
        if "razorpay_order_id" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN razorpay_order_id TEXT")
        if "razorpay_payment_id" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN razorpay_payment_id TEXT")

        # Migrate payments table
        c.execute("PRAGMA table_info(payments)")
        pay_cols = [row[1] for row in c.fetchall()]
        if "proof_url" not in pay_cols:
            c.execute("ALTER TABLE payments ADD COLUMN proof_url TEXT")
        if "rejection_reason" not in pay_cols:
            c.execute("ALTER TABLE payments ADD COLUMN rejection_reason TEXT")
        if "subscription_plan" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN subscription_plan TEXT DEFAULT 'trial'")
        if "subscription_currency" not in user_cols:
            c.execute("ALTER TABLE users ADD COLUMN subscription_currency TEXT DEFAULT 'USD'")

        # Ensure default user (ID 1) exists for guest/backwards compatibility
        c.execute("SELECT id FROM users WHERE id = 1")
        if not c.fetchone():
            c.execute(
                "INSERT INTO users (id, email, name, provider, created_at) VALUES (1, 'user@nova.ai', 'NOVA Explorer', 'local', datetime('now'))"
            )

        conn.commit()
        conn.close()
    except Exception as e:
        print("Database migration notice:", e)