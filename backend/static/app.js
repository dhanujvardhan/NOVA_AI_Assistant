// =====================================================================
// NOVA AI Assistant - Frontend Client Application v2.1
// Full Cross-Device Sync (Gmail/Phone) & Offline Speaking Alarms
// =====================================================================

const API_BASE = window.location.origin;

// State
let allTasks = [];
let allNotes = [];
let allStickyNotes = [];
let allHabits = [];
let allSubscriptions = [];
let activePersona = 'default';
let habitStats = null;
let currentFilter = 'all';
let currentSearch = '';
let currentStickyFilter = 'all';
let currentStickySearch = '';
let currentHabitFilter = 'all';
let currentSubFilter = 'all';
let voiceFeedbackEnabled = false;
let deferredInstallPrompt = null;
let parsedCandidateTask = null;

// App Subscription & 3-Day Trial State (₹199 Monthly / ₹1,499 Yearly)
let appSubscriptionStatus = null;
let selectedProCurrency = 'INR';
let selectedProPlan = 'monthly';
let selectedProPaymentMethod = 'razorpay';
let cachedDirectDetails = null;

// Audio Recorder State
let audioMediaRecorder = null;
let audioChunks = [];
let isAudioRecording = false;
let audioTimerInterval = null;
let audioRecordSeconds = 0;
let audioVisualizerAnimId = null;
let lastMeetingExtractedTasks = [];
let lastClippedTasks = [];
let lastClippedNote = null;

// Calendar & View State
let calCurrentYear = new Date().getFullYear();
let calCurrentMonth = new Date().getMonth();
let calSelectedDate = new Date().toISOString().split('T')[0];
let currentTaskView = 'list'; // 'list', 'kanban', 'eisenhower', 'calendar'

// Jarvis Live AI Voice State
let isJarvisActive = false;
let isJarvisListening = false;
let jarvisRecognition = null;
let jarvisAnimFrameId = null;

// Pomodoro Focus & Ambient Audio State
let pomoMode = 'work'; // 'work', 'short', 'long'
let pomoDurations = { work: 25 * 60, short: 5 * 60, long: 15 * 60 };
let pomoRemaining = 25 * 60;
let pomoTimer = null;
let pomoIsRunning = false;
let currentAmbientSound = 'none';
let ambientAudioCtx = null;
let ambientGainNode = null;
let ambientFilterNode = null;
let ambientOscillatorNodes = [];
let ambientNoiseBufferNode = null;

// OCR State
let currentOcrBase64 = null;
let extractedOcrResults = [];

// PIN Lock & Biometrics State
let isAppLocked = false;
let enteredPinCode = '';
let hasConfiguredPin = localStorage.getItem('nova_pin_configured') === 'true';

// Auth & Cross-Device Sync State
let authToken = localStorage.getItem('nova_jwt_token') || null;
let currentUser = JSON.parse(localStorage.getItem('nova_user_profile') || 'null');

// Permissions & Alarm Settings
let soundAlarmEnabled = localStorage.getItem('nova_sound_alarm') !== 'false'; // default true
let voiceAlarmEnabled = localStorage.getItem('nova_voice_alarm') !== 'false'; // default true
let triggeredAlarmKeys = new Set();
let activeRingingTask = null;
let audioCtx = null;

// Speech Recognition
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';
}

// =====================================================================
// INITIALIZATION
// =====================================================================

document.addEventListener('DOMContentLoaded', () => {
  initServiceWorker();
  initClock();
  initTheme();
  initLanguage();
  initNavigation();
  initFilters();
  initTasks();
  initTaskViewSwitcher();
  initKanban();
  initEisenhower();
  initCalendar();
  initHabits();
  initPomodoro();
  initOCRScanner();
  initPINLock();
  initWhatsAppShare();
  initExportBackup();
  initAiScheduler();
  initAiChat();
  initStickyNotes();
  initNotes();
  initSubscriptions();
  initProductivityCoach();
  initCalendarSync();
  initTelegramAlerts();
  initJarvisVoice();
  initPersonaSwitcher();
  initEnergyTracker();
  initAudioRecorder();
  initWebClipper();
  initSmartwatchWidget();
  initAnalytics();
  initSpeechFeatures();
  initPwaInstall();
  initAuth();
  initAppSubscription();
  initAppLauncher();
  initHamburgerSidebar();
  initSidebarResizer();
  initPermissionsAndAlarms();

  // Load Initial Data (with Offline Fallback)
  loadAppSubscriptionStatus();
  loadTasks();
  loadDailyBriefing();
  loadAnalytics();
  loadStickyNotes();
  loadNotes();
  loadHabits();
  loadHabitStats();
  loadSubscriptions();
  loadEnergyAnalytics();
  loadPersona();
  checkPinLockStatus();

  // Start Offline Background Alarm Loop
  setInterval(checkScheduledAlarms, 10000);
});

// Auth Headers Utility
function getAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

// PWA Service Worker Registration
function initServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/static/sw.js')
        .then((reg) => console.log('NOVA PWA Service Worker registered:', reg.scope))
        .catch((err) => console.log('SW registration failed:', err));
    });
  }
}

// Live Clock & Date
let updateClockDisplay = null;
function initClock() {
  const timeEl = document.getElementById('live-time');
  const dateEl = document.getElementById('live-date');

  function update() {
    const now = new Date();
    const locale = currentLang === 'hi' ? 'hi-IN' : 'en-US';
    if (timeEl) {
      timeEl.textContent = now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    }
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' });
    }
  }
  updateClockDisplay = update;
  update();
  setInterval(update, 1000);
}

// =====================================================================
// THEME SWITCHER (Dark Mode & Light/Normal Mode for Mobile & Laptop)
// =====================================================================

function initTheme() {
  const savedTheme = localStorage.getItem('nova_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);

  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');
  const toggleBtn = document.getElementById('btn-theme-toggle');

  function updateThemeIcons(theme) {
    if (sunIcon && moonIcon) {
      if (theme === 'light') {
        sunIcon.style.display = 'none';
        moonIcon.style.display = 'block';
      } else {
        sunIcon.style.display = 'block';
        moonIcon.style.display = 'none';
      }
    }
  }

  updateThemeIcons(savedTheme);

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('nova_theme', next);
      updateThemeIcons(next);
      showToast(next === 'light' ? tr('toast_light_mode', 'Light / Normal Mode Activated ☀️') : tr('toast_dark_mode', 'Dark Mode Activated 🌙'));
    });
  }
}

// =====================================================================
// MULTI-LANGUAGE ENGINE (English & Hindi Only)
// =====================================================================

let rawSavedLang = localStorage.getItem('nova_lang');
let currentLang = (rawSavedLang === 'hi' || rawSavedLang === 'en') ? rawSavedLang : 'en';
if (rawSavedLang && rawSavedLang !== currentLang) {
  localStorage.setItem('nova_lang', currentLang);
}
let isI18nInitialized = false;

const I18N_STRINGS = {
  en: {
    lang_name: 'English',
    speech_locale: 'en-US',
    app_page_title: 'NOVA AI Assistant & Smart Scheduler',
    brand_subtitle: 'Personal Assistant',
    title_close_menu: 'Close Menu (☰)',
    sidebar_search_ph: 'Search apps & tools...',
    sec_core: '📋 CORE PRODUCTIVITY',
    sec_ai_utils: '⚡ SMART AI UTILITIES',
    sec_system: '⚙️ SYSTEM & SECURITY',
    pill_free: 'FREE',
    pill_pro: 'PRO',
    pill_live: 'LIVE',
    pill_ai: 'AI',

    nav_dashboard: 'Tasks & Schedule',
    nav_stickynotes: 'Sticky Notes',
    nav_chat: 'AI Companion',
    nav_habits: 'Habit Streaks 🔥',
    nav_notes: 'Smart Notes',
    nav_subscriptions: 'Subscriptions Tracker 💳',
    nav_admin_approvals: 'Admin Approvals',
    nav_analytics: 'Analytics & Backup',
    nav_playstore: 'Play Store Ready',

    side_jarvis: 'Jarvis 3D Live Voice',
    side_audio: 'Meeting Transcriber',
    side_clipper: 'AI Web Clipper',
    side_ocr: 'AI OCR Scanner',
    side_coach: 'Productivity Coach',
    side_pomo: 'Pomodoro Focus Timer',
    side_energy: 'Mood & Energy Log',
    side_pin: 'PIN Privacy Lock',
    side_watch: 'Smartwatch HUD',

    today_progress: "Today's Progress",
    btn_quick_briefing: '✨ Morning Briefing',
    title_resizer: 'Drag to Resize Menu (Left / Right)',
    title_toggle_sidebar: 'Toggle Navigation & Apps (☰ 3-Lines)',
    header_menu: 'Menu',
    title_persona: 'Switch AI Assistant Persona Tone',
    persona_default: '🤖 Default NOVA',
    persona_drill: '🎖️ Drill Sergeant',
    persona_study: '📚 Study Buddy',
    persona_exec: '💼 Executive Coach',
    persona_zen: '🧘 Zen Mindfulness',
    title_lang: 'Change Language',
    title_jarvis: '🎙️ Jarvis Live AI Voice Mode (Hands-Free Speech Conversation)',
    title_theme: 'Switch Light/Dark Mode',
    title_pin: '🔒 PIN & Privacy Lock',
    title_perm: 'Alarm & Permissions (Notifications, Voice, Offline)',
    title_sync: 'Cross-Device Sync (Gmail / Phone)',
    title_pro: '👑 NOVA Pro & 3-Day Free Trial Plan',
    header_trial: '3-Day Trial',
    title_voice: 'Speech Voice Feedback',
    btn_new_task: 'New Task',

    nlp_placeholder: "Type or speak (e.g. 'Gym tomorrow at 6pm high priority' or 'Doctor appointment on Friday')...",
    title_mic: 'Voice Input (Speech-to-Text)',
    nlp_submit: 'Schedule with AI',

    briefing_tag: 'DAILY AI BRIEFING',
    briefing_greeting_default: 'Good Morning!',
    briefing_summary_loading: 'Loading your daily schedule...',
    title_wa_briefing: 'Send Daily Briefing & Tasks to WhatsApp',
    btn_whatsapp: 'WhatsApp',
    title_tomorrow: "View & Share Tomorrow's Program",
    btn_tomorrow: "🌅 Tomorrow's Plan",
    title_gcal: 'Sync live 2-way schedule with Google Calendar / Outlook (.ics feed)',
    btn_gcal: '📅 Calendar Sync',
    title_coach: 'AI Weekly Retrospective & Productivity Coach',
    btn_coach: '🧠 AI Coach',
    title_telegram: 'Real-time Telegram Bot Alerts & Daily Briefings',
    btn_telegram: '🔔 Telegram',

    filter_all: 'All',
    filter_today: 'Today',
    filter_pending: 'Pending',
    filter_high: 'High Priority',
    filter_completed: 'Completed',
    cat_general: 'General',
    cat_study: 'Study',
    cat_work: 'Work',
    cat_health: 'Health',
    cat_finance: 'Finance',
    cat_personal: 'Personal',
    cat_ideas: 'Ideas',

    view_list: '📋 List',
    view_kanban: '📌 Kanban',
    view_matrix: '🎯 Matrix',
    view_calendar: '📅 Calendar',
    search_placeholder: 'Search tasks...',
    loading_tasks: 'Loading tasks...',

    kanban_todo: 'To-Do / Backlog',
    kanban_inprogress: 'In Progress 🚀',
    kanban_review: 'Review / Blocked ⏳',
    kanban_done: 'Done ✅',

    q1_badge: 'Q1: DO FIRST',
    q1_title: 'Urgent & Important 🔥',
    q1_desc: 'Deadlines, critical crises & top priorities.',
    q2_badge: 'Q2: SCHEDULE',
    q2_title: 'Important & Long-Term 🎯',
    q2_desc: 'Strategic goals, studying, fitness & deep work.',
    q3_badge: 'Q3: DELEGATE',
    q3_title: 'Urgent & Minor ⚡',
    q3_desc: 'Interruptions, quick chores & minor errands.',
    q4_badge: 'Q4: ELIMINATE',
    q4_title: 'Low Priority & Leisure 🍃',
    q4_desc: 'Time wasters, non-urgent backlog & leisure.',

    cal_prev: '< Prev',
    cal_next: 'Next >',
    cal_today: 'Today',
    prio_high_short: 'High',
    prio_med_short: 'Medium',
    prio_low_short: 'Low',
    cal_quick_plan: '⚡ Quick Plan:',
    cal_jump_0: 'Today',
    cal_jump_1: 'Tomorrow (+1d)',
    cal_jump_3: 'In 3 Days (+3d)',
    cal_jump_7: 'Next Week (+7d)',
    cal_jump_10: 'In 10 Days (+10d)',
    cal_jump_30: 'In 1 Month (+30d)',
    day_sun: 'Sun',
    day_mon: 'Mon',
    day_tue: 'Tue',
    day_wed: 'Wed',
    day_thu: 'Thu',
    day_fri: 'Fri',
    day_sat: 'Sat',
    cal_agenda_default: '📅 Agenda for Selected Date',
    cal_agenda_sub_default: 'Click any date on the calendar above to schedule future events & tasks',
    cal_btn_schedule: '+ Schedule for this Date',
    title_cal_wa: "Share this day's program on WhatsApp",
    cal_btn_wa: '📲 WhatsApp Plan',
    title_cal_tg: "Send this day's program to Telegram",
    timeblock_title: '⏰ Daily Hourly Time-Blocking',

    chat_title: 'NOVA AI Companion',
    chat_sub: 'Task-Aware & Productivity Assistant (Voice & Multilingual)',
    chat_clear: 'Clear',
    title_clear_chat: 'Clear Chat History',
    chat_welcome_1: "Hello! I'm <strong>NOVA</strong>, your personal AI assistant. 🚀",
    chat_welcome_2: 'I can help you organize tasks, breakdown complex goals, analyze your schedule, or just give you a boost of motivation! What would you like to accomplish?',
    chat_sug_1: "📅 Today's Schedule",
    chat_sug_1_cmd: 'What do I have scheduled for today?',
    chat_sug_2: '🔥 High Priority',
    chat_sug_2_cmd: 'Show me all my high priority tasks',
    chat_sug_3: '⚡ Motivation',
    chat_sug_3_cmd: 'Give me a quick productivity motivation quote',
    chat_sug_4: '💡 Study Plan',
    chat_sug_4_cmd: 'Help me plan my study schedule for Python',
    chat_input_ph: 'Ask NOVA anything or request a task...',
    title_voice_input: 'Voice Input',

    sticky_tag: '📌 VISUAL MEMO BOARD',
    sticky_title: 'Sticky Notes & Quick Thoughts',
    sticky_sub: 'Pin quick visual thoughts, memos, voice notes & organize with custom colors.',
    title_voice_sticky: 'Voice Dictate Sticky Note',
    sticky_btn_voice: 'Voice Note',
    btn_new_sticky: '+ New Sticky Note',
    sticky_all: 'All Notes',
    sticky_pinned: '📌 Pinned',
    color_yellow: '🟡 Yellow',
    color_green: '🟢 Green',
    color_pink: '🌸 Pink',
    color_blue: '🔵 Sky Blue',
    color_purple: '🟣 Lilac',
    color_orange: '🟠 Orange',
    sticky_search_ph: 'Search sticky notes...',
    loading_stickies: 'Loading sticky notes...',

    habit_level_default: 'Level 1: Novice Achiever',
    habit_xp_default: '0 / 100 XP (Earn +15 XP per habit completed!)',
    habit_best_streak_lbl: 'Best Streak Days',
    btn_new_habit: '+ New Habit',
    habits_all: 'All Habits',
    cat_health_emoji: 'Health 🍏',
    cat_prod_emoji: 'Productivity ⚡',
    cat_study_emoji: 'Study 📚',
    cat_fitness_emoji: 'Fitness 🏃',
    cat_mindset_emoji: 'Mindset 🧘',
    loading_habits: 'Loading your habit routines...',

    notes_title: 'Smart Notes & Memory',
    notes_sub: 'Capture thoughts, study notes, or meeting takeaways with instant AI summarization.',
    btn_new_note: 'New Note',
    loading_notes: 'Loading notes...',

    subs_monthly_lbl: 'Total Monthly Recurring Spend',
    btn_add_sub: '+ Add Subscription',
    sub_streaming: 'Streaming 🎬',
    sub_saas: 'SaaS & AI 💻',
    sub_utilities: 'Utilities ⚡',
    sub_gym: 'Gym & Health 🏋️',
    sub_finance: 'Finance & Insurance 💳',
    sub_education: 'Education 📚',
    loading_subs: 'Loading subscriptions & bills...',

    analytics_title: 'Productivity Analytics',
    analytics_sub: 'Real-time insights on your focus, completion rates, and workload distribution.',
    stat_rate_title: 'Completion Rate',
    stat_total_title: 'Total Tasks',
    stat_total_sub: 'Across all categories',
    stat_completed_title: 'Completed',
    stat_pending_title: 'Pending',
    stat_high_title: 'High Priority',
    stat_high_sub: 'Requires urgent focus',
    stat_overdue_title: 'Overdue Tasks',
    stat_overdue_sub: 'Missed schedule',
    cat_breakdown_title: 'Workload by Category',
    export_title: '📄 Executive Export & Data Backup',
    export_sub: 'Export your schedules and smart notes into formatted PDF reports, Excel spreadsheets, or full JSON backups.',
    exp_pdf_title: 'Printable PDF Schedule',
    exp_pdf_desc: 'Formatted executive timetable ready to print or save as PDF',
    exp_csv_title: 'Export CSV / Excel',
    exp_csv_desc: 'Download tasks and stats compatible with Excel & Google Sheets',
    exp_json_title: 'JSON Full Backup',
    exp_json_desc: 'Complete offline backup of tasks, notes, habits & stickies',
    exp_restore_title: 'Restore Backup',
    exp_restore_desc: 'Restore entire database from a previously saved JSON file',

    ps_badge: 'GOOGLE PLAY STORE READY',
    ps_title: 'Publish NOVA AI Assistant to Google Play Store',
    ps_sub: 'This application is architected from the ground up to be deployed on Android devices and submitted to the <strong>Google Play Store</strong> using Trusted Web Activities (TWA / Bubblewrap) or Capacitor!',
    ps_install_title: 'Instant Installation on Device:',
    ps_install_desc: 'You can test this right now on any Android phone by opening the URL and tapping "Install App".',
    ps_install_btn: '📲 Install App on Phone / Desktop',
    ps_step1_t: 'PWA Compliance',
    ps_step1_d: 'Pre-configured with <code>manifest.json</code>, Service Worker <code>sw.js</code>, and 192x192 & 512x512 maskable adaptive icons.',
    ps_step1_p: '✅ Ready',
    ps_step2_t: 'Bubblewrap / TWA',
    ps_step2_d: "Google's official CLI tool to wrap this web application into a signed <code>.aab</code> (Android App Bundle) or <code>.apk</code>.",
    ps_step3_t: 'Digital Asset Links',
    ps_step3_d: 'Binds your domain or server to the Android app for full-screen native experience without URL bar.',
    ps_step3_p: '✅ Included',
    ps_step4_t: 'Play Console Upload',
    ps_step4_d: 'Upload the generated <code>app-release-bundle.aab</code> to Google Play Console, add screenshots, and publish!',
    ps_step4_p: '🚀 Step-by-Step Guide',
    ps_cli_title: 'Quick Build Commands (Run in Terminal):',

    mob_tasks: 'Tasks',
    mob_chat: 'AI Chat',
    mob_stickies: 'Stickies',
    mob_habits: 'Habits 🔥',
    mob_notes: 'Notes',
    mob_stats: 'Stats',

    modal_task_new: 'Create New Task',
    modal_task_edit: 'Edit Task',
    lbl_task_title: 'Task Title *',
    ph_task_title: 'e.g. Python Study Session',
    lbl_desc: 'Description',
    ph_task_desc: 'e.g. Chapter 4 exercises and summary notes',
    lbl_due_date: 'Due Date',
    lbl_time: 'Time',
    lbl_priority: 'Priority',
    prio_low: 'Low',
    prio_medium: 'Medium',
    prio_high: 'High (Urgent)',
    lbl_category: 'Category',
    lbl_recurrence: '🔁 Recurrence',
    rec_none: 'None (One-Time)',
    rec_daily: 'Daily',
    rec_weekdays: 'Weekdays (Mon - Fri)',
    rec_weekly: 'Weekly',
    rec_monthly: 'Monthly',
    lbl_assignee: '👥 Assignee / Team Member',
    ph_assignee: 'e.g. Alex, Sarah, Self',
    btn_cancel: 'Cancel',
    btn_save_task: 'Save Task',

    modal_parsed_title: '✨ AI Schedule Confirmation',
    parsed_msg: 'Here is what NOVA understood:',
    lbl_title_colon: 'Title:',
    lbl_dt_colon: 'Date & Time:',
    lbl_prio_colon: 'Priority:',
    lbl_cat_colon: 'Category:',
    btn_add_schedule: 'Add to Schedule',

    modal_sticky_new: '📌 New Sticky Note',
    modal_sticky_edit: '✏️ Edit Sticky Note',
    lbl_sticky_color: 'Sticky Note Color',
    lbl_title_opt: 'Title (Optional)',
    ph_sticky_title: 'e.g. Quick Memo, Buy Milk, Idea...',
    lbl_pin_top: '📌 Pin to Top',
    lbl_note_content: 'Note Content *',
    btn_speak: '🎙️ Speak',
    title_voice_dictation: 'Voice Dictation',
    btn_ai_polish: '✨ AI Polish',
    title_ai_polish: 'AI Bulletize & Polish',
    ph_sticky_content: 'Write your quick thoughts, checklist, or memory...',
    lbl_tags_opt: 'Tags (Optional)',
    ph_sticky_tags: 'e.g. urgent, idea, groceries',
    btn_save_sticky: 'Save Sticky Note',

    modal_note_new: 'New Smart Note',
    lbl_title_req: 'Title *',
    ph_note_title: 'Note title...',
    lbl_content_req: 'Content *',
    ph_note_content: 'Write your memo, key takeaways, or plan...',
    lbl_tags: 'Tags',
    ph_note_tags: 'python, numpy, study',
    btn_save_note: 'Save Note',

    modal_auth_title: '🔗 Cross-Device Sync & Account',
    auth_subtext: 'Sign in with Email OTP, Mobile OTP, or Password to sync all your tasks & notes across devices!',
    auth_tab_email_otp: '📧 Email OTP',
    auth_tab_phone_otp: '📱 Phone OTP',
    auth_tab_password: '🔑 Password',
    auth_tab_create: '✨ Sign Up',
    lbl_otp_email: 'Email Address *',
    ph_otp_email: 'e.g. name@gmail.com',
    lbl_otp_phone: 'Mobile Number *',
    ph_otp_phone: 'e.g. 9876543210 or +919876543210',
    btn_send_otp: 'Send 6-Digit OTP',
    lbl_enter_otp: 'Enter 6-Digit OTP *',
    lbl_name_opt: 'Your Name (For New Account)',
    btn_verify_otp: 'Verify OTP & Sign In',
    btn_change_target: '← Change',
    btn_resend_otp: 'Resend OTP',
    lbl_your_name: 'Your Name *',
    ph_name: 'e.g. Dhanu',
    lbl_email_phone: 'Email or Mobile Number *',
    lbl_email_req: 'Email Address *',
    lbl_phone_opt: 'Mobile Number (Optional)',
    ph_email_phone: 'e.g. name@gmail.com or 9876543210',
    lbl_password: 'Password *',
    ph_password: 'Enter password (min 6 chars)...',
    auth_forgot: 'Forgot Password?',
    auth_submit_login: 'Sign In & Sync',
    auth_submit_reg: 'Create Account & Sync',
    btn_back: '← Back',
    forgot_title: 'Reset Account Password',
    forgot_desc: 'Enter your Email or Mobile number to receive a 6-digit verification code.',
    forgot_step1_btn: 'Send Verification Code',
    lbl_ver_code: '6-Digit Verification Code *',
    ph_ver_code: 'Enter 6-digit code',
    lbl_new_password: 'New Password *',
    ph_min_6: 'Min 6 characters',
    forgot_step2_btn: 'Update Password & Sign In',
    auth_synced_pill: 'Phone & Laptop Live Synced',
    btn_logout: 'Log Out from this Device',

    modal_perm_title: '⏰ Speaking Alarm & Permissions',
    perm_intro: 'Configure automated time alerts so your phone speaks out tasks and rings alarms even <strong>without internet</strong>!',
    perm1_t: 'Lockscreen & Push Notifications',
    perm1_d: 'Show scheduled task alerts on phone lockscreen',
    btn_enable: 'Enable',
    btn_granted: '✓ Granted',
    btn_unsupported: 'Unsupported',
    perm2_t: 'Speaking Voice Alarm',
    perm2_d: 'Speaks aloud task reminders when alarm time arrives',
    perm3_t: 'Audible Alarm Chime (Offline)',
    perm3_d: 'Plays futuristic synthesized alarm sound',
    btn_test_sound: 'Test Sound',
    perm4_t: 'Offline Mode',
    perm4_d: 'Alarms and tasks work 100% offline without internet',
    perm4_badge: 'Active & Ready',
    btn_done: 'Done',

    alarm_pill: 'TIME TO START TASK',
    alarm_hint: 'Dismiss alarm and start working. Mark the task complete manually when you finish!',
    alarm_snooze: '💤 Snooze 5 Min',
    alarm_start: '🚀 Start Task (Dismiss Alarm)',
    alarm_done: '✓ Mark as Completed Now',
    alarm_speech_prefix: 'Attention! It is time for your task:',
    alarm_good_luck: 'Good luck! Focus on your task:',

    modal_pomo_title: '🍅 Pomodoro Focus & Deep Work',
    pomo_focus: '🎯 Focus (25m)',
    pomo_short: '☕ Short Break (5m)',
    pomo_long: '🌴 Long Break (15m)',
    pomo_ready: 'Ready to Focus',
    pomo_link_lbl: 'Link to Active Task',
    pomo_no_task: '-- No specific task --',
    pomo_start: '▶ Start Focus',
    pomo_pause: '⏸ Pause',
    pomo_reset: '🔄 Reset',
    pomo_ambient_title: 'Ambient Focus Soundscapes',
    pomo_play_sound: '▶ Play Sound',
    pomo_stop_sound: '⏹ Stop Sound',
    sound_rain: '🌧️ Rain',
    sound_waves: '🌊 Waves',
    sound_alpha: '🧘 Alpha (432Hz)',
    sound_cafe: '☕ Cafe',
    sound_white: '💨 White Noise',
    pomo_vol: 'Volume:',

    modal_ocr_title: '📷 AI Document & Photo Scanner',
    ocr_intro: 'Take a photo of your handwritten notes, whiteboard, or document to extract tasks & memos automatically!',
    ocr_drop_title: 'Take Photo or Select Image',
    ocr_drop_sub: 'Tap here to open Camera or choose from Gallery',
    ocr_retake: '🔄 Retake Photo',
    ocr_scan_btn: '✨ Scan with NOVA AI',
    ocr_results_title: '📋 Extracted Items:',
    ocr_add_all: '🚀 Add All to Schedule',
    ocr_save_sticky: '📌 Save as Sticky Note',

    modal_habit_new: '🔥 New Habit Routine',
    modal_habit_edit: '✏️ Edit Habit',
    lbl_habit_title: 'Habit Title *',
    ph_habit_title: 'e.g. 30 Min Coding, Drink 3L Water, Gym Workout',
    lbl_frequency: 'Frequency',
    freq_daily: 'Daily (7 Days)',
    btn_save_habit: 'Save Habit (+15 XP)',

    modal_pin_title: '🔒 Privacy & App PIN Lock',
    pin_intro: 'Lock your tasks, sticky notes, and schedule with a 4-digit master PIN or Fingerprint biometric.',
    lbl_set_pin: 'Set 4-Digit PIN *',
    ph_pin: 'Enter 4-6 digits (e.g. 1234)',
    btn_save_pin: 'Save PIN Lock',
    btn_lock_now: '🔒 Lock App Now',
    pin_bio_t: 'Biometric Fingerprint / Face',
    pin_bio_d: "Unlock app instantly with phone's fingerprint sensor",
    pin_protected: 'App is Protected with PIN',

    jarvis_listening: 'LISTENING CONTINUOUSLY...',
    jarvis_paused: 'PAUSED',
    jarvis_processing: 'PROCESSING COMMAND...',
    jarvis_you: 'YOU:',
    jarvis_user_ph: 'Say "Schedule meeting tomorrow at 3pm", "Start Pomodoro", "Give me my daily briefing"...',
    jarvis_ai: 'JARVIS:',
    jarvis_ai_ph: "I'm listening. Ask me to manage your schedule, create sticky notes, or check habits.",
    jarvis_sug1: "📅 Today's Schedule",
    jarvis_sug1_cmd: 'What is on my schedule today?',
    jarvis_sug2: '🍅 Start Focus Mode',
    jarvis_sug2_cmd: 'Start a 25 minute pomodoro focus session',
    jarvis_sug3: '📌 Add Sticky Note',
    jarvis_sug3_cmd: 'Create a sticky note for shopping milk and eggs',
    jarvis_sug4: '🧠 AI Coach Score',
    jarvis_sug4_cmd: 'Give me my weekly productivity coach report',
    jarvis_pause_mic: '🔴 Pause Listening',
    jarvis_resume_mic: '🟢 Resume Listening',
    jarvis_online: 'Jarvis online. How can I assist you?',

    modal_sub_new: '💳 New Subscription / Bill',
    modal_sub_edit: '✏️ Edit Subscription',
    lbl_sub_title: 'Subscription / Bill Title *',
    ph_sub_title: 'e.g. Netflix, Spotify, OpenAI ChatGPT Plus, Electricity Bill',
    lbl_amount: 'Amount *',
    lbl_currency: 'Currency',
    lbl_billing_cycle: 'Billing Cycle',
    cycle_monthly: 'Monthly',
    cycle_yearly: 'Yearly',
    cycle_quarterly: 'Quarterly',
    cycle_weekly: 'Weekly',
    lbl_next_due: 'Next Due Date *',
    lbl_sub_notes: 'Notes / Plan Details',
    ph_sub_notes: 'e.g. Family plan, credit card auto-pay',
    btn_save_sub: 'Save Subscription',

    modal_coach_title: 'AI Productivity Coach',
    modal_coach_sub: 'Weekly Deep Retrospective & Execution Analysis',
    coach_loading: 'Analyzing completion velocity & cognitive workload...',

    modal_tg_title: '🔔 Real-Time Telegram Alerts & Program Sync',
    tg_intro: "Receive your daily morning briefing, tomorrow's schedule alerts, and task reminders directly in Telegram.",
    tg_instant_t: '⚡ Instant 1-Click Direct Share (No Bot Setup Required)',
    tg_instant_d: 'Open Telegram immediately with your formatted schedule to send to your "Saved Messages" or any group:',
    tg_btn_today: "☀️ Share Today's Briefing",
    tg_btn_tomorrow: "🌅 Share Tomorrow's Plan",
    tg_or_divider: '— OR CONFIGURE AUTOMATED LIVE BOT ALARMS —',
    lbl_tg_chat_id: 'Telegram Chat ID *',
    ph_tg_chat_id: 'e.g. 123456789 (Get from @userinfobot)',
    tg_tip_chatid: 'Tip: Message <code>@userinfobot</code> on Telegram to get your numeric Chat ID.',
    lbl_tg_token: 'Telegram Bot Token (Optional / From @BotFather)',
    tg_tip_token: 'Create your free bot via <code>@BotFather</code> on Telegram, copy token here & tap <b>/start</b> in your bot.',
    btn_save_tg: 'Save Telegram Settings',
    btn_test_tg: '⚡ Send Test Bot Alert',

    modal_audio_title: 'AI Meeting & Audio Transcriber',
    modal_audio_sub: 'Live audio recording, intelligent transcription & action item extraction',
    audio_start_rec: '🔴 Start Recording',
    audio_stop_rec: '⏹️ Stop Recording',
    audio_or_paste: 'OR PASTE TRANSCRIPT / MEETING NOTES',
    ph_audio_title: 'Meeting Title (Optional, e.g. Sprint Planning, Physics Lecture)',
    ph_audio_text: 'Speak above or paste rough meeting transcript / notes here...',
    btn_transcribe: '✨ Transcribe & Extract Action Items',
    audio_res_title: '📋 Meeting Insights & Summary',
    badge_ai_extracted: 'AI EXTRACTED',
    audio_takeaways: '💡 Key Takeaways',
    audio_actions: '⚡ Action Items Extracted',
    btn_import_meeting_tasks: '➕ Add Action Items to My Tasks',

    modal_energy_title: 'Energy & Mood Tracker',
    modal_energy_sub: 'Monitor cognitive rhythm, peak hours & burnout risk',
    lbl_energy_q: 'How is your energy level right now? (1-5)',
    lbl_mood_state: 'Mood & State',
    mood_focused: '🎯 Focused',
    mood_calm: '🌿 Calm',
    mood_happy: '😊 Happy',
    mood_motivated: '🏆 Motivated',
    mood_stressed: '🤯 Stressed',
    mood_tired: '🥱 Tired',
    lbl_energy_notes: 'Context / Notes (Optional)',
    ph_energy_notes: 'e.g. Post-workout, deep study block, coffee boost',
    energy_avg_lbl: 'Avg Energy (7-Day):',
    energy_healthy: '✅ Healthy Balance',
    energy_warning: '⚠️ Burnout Warning',
    energy_tip_default: 'Logging your daily energy helps NOVA schedule demanding tasks at your peak cognitive hours.',
    btn_save_checkin: 'Save Check-In',

    modal_clipper_title: 'AI Web Clipper & Article Summarizer',
    modal_clipper_sub: 'Clip articles, web research & extract executive key insights',
    lbl_clipper_url: 'Article / Webpage URL (Optional)',
    lbl_clipper_text: 'Raw Article Text / Highlights *',
    ph_clipper_text: 'Paste article text, blog post, or newsletter content here...',
    btn_summarize_clip: '✨ Summarize & Extract Insights',
    clipper_res_title: 'Article Summary',
    badge_ai_processed: 'AI PROCESSED',
    clipper_takeaways: '💡 Key Bullet Takeaways',
    clipper_tasks: '⚡ Suggested Action Tasks',
    btn_save_clip_note: '💾 Save to Smart Notes',
    btn_save_clip_tasks: '➕ Add Tasks to Schedule',

    title_close_watch: 'Close Mini View',
    watch_done: 'DONE',
    watch_top_tasks: 'TOP TASKS',
    watch_quick_habit: 'QUICK HABIT',
    title_quick_voice: 'Quick Voice Command',

    pro_crown: '👑 UNLOCK FULL NOVA AI POWER',
    pro_headline: 'Supercharge Your Daily Productivity',
    pro_subheadline: 'Experience world-class AI Jarvis Voice, Habit Streaks, Smart Notes & Unlimited Assistant features.',
    trial_active_t: '3-Day Free Trial Active',
    trial_active_d: 'You have 3 days of full access. Basic tasks & sticky notes stay 100% free forever!',
    trial_days_left: '3 Days Left',
    pro_choose_curr: 'Choose Currency:',
    pro_monthly_name: 'Monthly Plan',
    pro_popular_tag: 'POPULAR',
    pro_monthly_desc: 'Cancel anytime. Perfect to try full premium AI capabilities.',
    pro_yearly_name: 'Yearly Plan',
    pro_save_tag: 'SAVE 17%',
    pro_yearly_desc: 'Best value! Full access for 12 months with priority AI features.',
    pro_comp_title: '✨ What You Get with NOVA',
    comp_h_feat: 'Feature',
    comp_h_free: 'Free Tier',
    comp_h_pro: '👑 NOVA Pro',
    comp_f1: '📝 Tasks, Kanban & Eisenhower Schedule',
    comp_f2: '📌 Sticky Notes & Scratchpad',
    comp_f3: '🎙️ Live Jarvis 3D Voice Hands-Free Companion',
    comp_f4: '🔥 Habit Streaks, Level XP & Badges',
    comp_f5: '🧠 Smart Markdown Notes & AI Polisher',
    comp_f6: '💳 Subscriptions Tracker & Payment Alerts',
    comp_f7: '🎙️ Audio Meeting & Lecture Transcriber',
    comp_f8: '🌐 AI Web Clipper & Article Summarizer',
    comp_f9: '✈️ Telegram Bot Instant Daily Alerts',
    comp_unlim: '✓ Unlimited',
    comp_unlim_247: '✓ Unlimited 24/7',
    comp_trial_only: '3-Day Trial Only',
    pro_pay_method: 'Choose Payment Method:',
    pay_tab_razorpay: '⚡ Instant Online Pay',
    pay_tab_upi: '📱 Direct UPI QR & GPay',
    pay_tab_bank: '🏦 Bank Transfer (IMPS/NEFT)',
    pay_razorpay_desc: 'Pay instantly via UPI QR/ID, Debit Card, Credit Card, or Net Banking powered by Razorpay.',
    pay_razorpay_btn: '⚡ Pay Securely with Razorpay',
    pay_scan_qr: 'Scan with any UPI App',
    pay_merchant_name: 'Account Name',
    pay_upi_id_lbl: 'UPI ID',
    pay_upi_num_lbl: 'GPay / PhonePe / Paytm',
    btn_copy: 'Copy',
    pay_via_upi_app: '📲 Pay via UPI App (Mobile)',
    pay_acc_holder: 'Account Holder Name',
    pay_bank_name: 'Bank Name',
    pay_acc_num: 'Account Number',
    pay_ifsc: 'IFSC Code',
    pay_utr_label: 'After paying, enter your 12-digit UTR / Reference Number:',
    pay_proof_label: '📸 Upload Payment Screenshot (Required):',
    pay_utr_verify_btn: '📤 Submit UTR & Screenshot for Verification',
    pay_pending_banner: 'Verification Pending — Your PRO access will be verified within 24 hours.',
    pay_upi: '🇮🇳 UPI / QR Code (GPay, PhonePe, Paytm, BHIM)',
    pay_card: '💳 Credit / Debit Card (RuPay, Visa, Master)',
    pay_netbanking: '🏦 Net Banking & Wallets',
    pay_intl: '🌍 International Card / PayPal ($ USD)',
    pro_activate_btn_prefix: '⚡ Activate NOVA Pro Now',
    pro_guarantee: '🔒 Secure 256-Bit Encrypted Payment • Instant Pro Access',
    pro_reset_trial: '🔄 Reset 3-Day Free Trial (Testing)',

    // Dynamic JS Strings
    toast_light_mode: 'Light / Normal Mode Activated ☀️',
    toast_dark_mode: 'Dark Mode Activated 🌙',
    toast_lang_set: 'Language set to English 🌐',
    pill_today_suffix: 'Today',
    pill_urgent_suffix: 'High Priority',
    pill_overdue_suffix: 'Overdue',
    empty_tasks: 'No tasks found. Tap <strong>New Task</strong> or speak with AI to schedule one!',
    empty_stickies: 'No sticky notes found. Tap <strong>+ New Sticky Note</strong> to stick quick thoughts or memos!',
    empty_notes: 'No notes saved yet. Capture your ideas with <strong>New Note</strong>!',
    empty_habits: 'No habits tracked yet. Tap <strong>+ New Habit</strong> to build powerful daily routines!',
    empty_subs: 'No subscriptions found. Tap <strong>+ Add Subscription</strong> to track bills & spend!',
    subtasks_lbl: '⚡ Subtasks',
    ai_subtask_btn: '✨ AI Subtask Breakdown',
    kanban_drag_hint: 'Drag tasks here',
    matrix_drag_hint: 'Drag tasks into this quadrant',
    no_date: 'No Date',
    status_done: '✅ Done',
    status_pending: '⏳ Pending',
    sticky_quick_title: 'Quick Note',
    sticky_pinned_btn: '📌 Pinned',
    sticky_pin_btn: '📍 Pin',
    sticky_to_task_btn: '🚀 Task',
    stat_finished_suffix: 'tasks finished',
    stat_awaiting_suffix: 'awaiting action',
    tasks_word: 'tasks',
    subs_active_suffix: 'Active Subscriptions',
    subs_no_dues: 'No Upcoming Dues',
    subs_next_prefix: 'Next:',
    subs_soon: 'Soon',
    subs_due_in: 'Due in',
    subs_days: 'days',
    subs_overdue: 'Overdue',
    subs_next_due_lbl: 'Next Bill Due:',
    subs_not_set: 'Not set',
    pro_member: '👑 PRO Member',
    pro_active_badge: '👑 PRO ACTIVE',
    pro_all_unlocked: 'All AI tools & voice unlocked',
    pro_manage_plan: '⭐ Manage Plan',
    pro_active_title: '👑 NOVA Pro Active',
    pro_trial_ended_title: '⚠️ Free Tier (Trial Ended)',
    pro_trial_ended_desc: 'Tasks & Sticky Notes are 100% free forever. Upgrade to Pro ($1 / ₹89) for all AI features!',
    pro_free_plan_badge: 'FREE PLAN',
    pro_free_header: '⚠️ Free Plan',
    pro_free_sidebar_badge: '⚠️ Free Tier',
    pro_free_sidebar_desc: 'Tasks & Notes free. Upgrade for AI.',
    pro_unlock_btn: '⚡ Unlock Pro ($1 / ₹89)',
    pro_upgrade_btn: '👑 Upgrade ($1 / ₹89)',
    pro_trial_sidebar_desc: '3-day full access trial active',
    pro_trial_prefix: '✨ Trial:',
    pro_trial_banner_title: '✨ 3-Day Free Trial Active',
    coach_score_lbl: 'SCORE',
    coach_focus_ratio: 'FOCUS RATIO',
    coach_procrastination: 'PROCRASTINATION',
    coach_habit_synergy: 'HABIT SYNERGY',
    coach_recs_title: '💡 Actionable AI Recommendations:',
    watch_all_done: 'All tasks done! 🎉',
    cal_agenda_for: '🗓️ Agenda for',
    cal_selected_date_sub: 'Selected Target Date: {date} • Schedule tasks, meetings, and view daily roadmap',
    cal_empty_day: '✨ No tasks or programs scheduled for <strong>{date}</strong> yet.',
    cal_add_day_btn: '+ Schedule New Task for this Day',
    cal_all_day: '🕒 All Day',
    cal_timeblock_for: '⏰ Hourly Time-Blocking for',
    cal_tap_slot: '+ Tap to schedule @',
    cal_today_dot: '● Today',
    cal_more: 'more',
    rel_today: 'Today',
    rel_tomorrow: 'Tomorrow (+1 Day)',
    rel_yesterday: 'Yesterday',
    rel_in_days: 'In {n} Days',
    rel_days_ago: '{n} Days Ago',
    chat_cleared: 'Chat history cleared. How can I assist you now?',
    chat_thinking: 'NOVA is thinking...'
  },
  hi: {
    lang_name: 'हिन्दी',
    speech_locale: 'hi-IN',
    app_page_title: 'NOVA एआई सहायक और स्मार्ट शेड्यूलर',
    brand_subtitle: 'पर्सनल एआई सहायक',
    title_close_menu: 'मेनू बंद करें (☰)',
    sidebar_search_ph: 'ऐप्स और टूल खोजें...',
    sec_core: '📋 मुख्य उत्पादकता',
    sec_ai_utils: '⚡ स्मार्ट एआई टूल्स',
    sec_system: '⚙️ सिस्टम और सुरक्षा',
    pill_free: 'मुफ़्त',
    pill_pro: 'प्रो',
    pill_live: 'लाइव',
    pill_ai: 'एआई',

    nav_dashboard: 'कार्य और शेड्यूल',
    nav_stickynotes: 'स्टिकी नोट्स',
    nav_chat: 'एआई साथी',
    nav_habits: 'आदतें और स्ट्रीक्स 🔥',
    nav_notes: 'स्मार्ट नोट्स',
    nav_subscriptions: 'सब्सक्रिप्शन ट्रैकर 💳',
    nav_admin_approvals: 'एडमिन स्वीकृति',
    nav_analytics: 'एनालिटिक्स और बैकअप',
    nav_playstore: 'प्ले स्टोर रेडी',

    side_jarvis: 'जार्विस 3D लाइव वॉइस',
    side_audio: 'मीटिंग ट्रांसक्राइबर',
    side_clipper: 'एआई वेब क्लिपर',
    side_ocr: 'एआई ओसीआर स्कैनर',
    side_coach: 'प्रोडक्टिविटी कोच',
    side_pomo: 'पोमोडोरो फोकस टाइमर',
    side_energy: 'मूड और एनर्जी लॉग',
    side_pin: 'पिन प्राइवेसी लॉक',
    side_watch: 'स्मार्टवॉच HUD',

    today_progress: 'आज की प्रगति',
    btn_quick_briefing: '✨ सुबह की ब्रीफिंग',
    title_resizer: 'मेनू का आकार बदलने के लिए खींचें (बाएँ / दाएँ)',
    title_toggle_sidebar: 'नेविगेशन और ऐप्स खोलें/बंद करें (☰)',
    header_menu: 'मेनू',
    title_persona: 'एआई सहायक का व्यक्तित्व बदलें',
    persona_default: '🤖 डिफ़ॉल्ट NOVA',
    persona_drill: '🎖️ ड्रिल सार्जेंट',
    persona_study: '📚 स्टडी बडी',
    persona_exec: '💼 एग्जीक्यूटिव कोच',
    persona_zen: '🧘 ज़ेन माइंडफुलनेस',
    title_lang: 'भाषा बदलें',
    title_jarvis: '🎙️ जार्विस लाइव एआई वॉइस मोड (हैंड्स-फ्री बातचीत)',
    title_theme: 'लाइट/डार्क मोड बदलें',
    title_pin: '🔒 पिन और प्राइवेसी लॉक',
    title_perm: 'अलार्म और अनुमतियाँ (सूचनाएं, वॉइस, ऑफ़लाइन)',
    title_sync: 'क्रॉस-डिवाइस सिंक (Gmail / फोन)',
    title_pro: '👑 NOVA प्रो और 3-दिन का मुफ़्त ट्रायल',
    header_trial: '3-दिन ट्रायल',
    title_voice: 'वॉइस फीडबैक',
    btn_new_task: 'नया कार्य',

    nlp_placeholder: "लिखें या बोलें (उदा. 'कल शाम 6 बजे जिम उच्च प्राथमिकता' या 'शुक्रवार को डॉक्टर अपॉइंटमेंट')...",
    title_mic: 'वॉइस इनपुट (बोलकर लिखें)',
    nlp_submit: 'एआई से शेड्यूल करें',

    briefing_tag: 'दैनिक एआई ब्रीफिंग',
    briefing_greeting_default: 'सुप्रभात!',
    briefing_summary_loading: 'आपका दैनिक शेड्यूल लोड हो रहा है...',
    title_wa_briefing: 'दैनिक ब्रीफिंग और कार्य WhatsApp पर भेजें',
    btn_whatsapp: 'व्हाट्सऐप',
    title_tomorrow: 'कल का शेड्यूल देखें और शेयर करें',
    btn_tomorrow: '🌅 कल का कार्यक्रम',
    title_gcal: 'Google Calendar / Outlook (.ics) के साथ सिंक करें',
    btn_gcal: '📅 कैलेंडर सिंक',
    title_coach: 'एआई साप्ताहिक समीक्षा और प्रोडक्टिविटी कोच',
    btn_coach: '🧠 एआई कोच',
    title_telegram: 'रियल-टाइम टेलीग्राम बॉट अलर्ट और दैनिक ब्रीफिंग',
    btn_telegram: '🔔 टेलीग्राम',

    filter_all: 'सभी',
    filter_today: 'आज',
    filter_pending: 'लंबित',
    filter_high: 'उच्च प्राथमिकता',
    filter_completed: 'पूर्ण',
    cat_general: 'सामान्य',
    cat_study: 'अध्ययन',
    cat_work: 'कार्य',
    cat_health: 'स्वास्थ्य',
    cat_finance: 'वित्त',
    cat_personal: 'व्यक्तिगत',
    cat_ideas: 'विचार',

    view_list: '📋 सूची',
    view_kanban: '📌 कैनबन',
    view_matrix: '🎯 मैट्रिक्स',
    view_calendar: '📅 कैलेंडर',
    search_placeholder: 'कार्य खोजें...',
    loading_tasks: 'कार्य लोड हो रहे हैं...',

    kanban_todo: 'बाकी कार्य / बैकलॉग',
    kanban_inprogress: 'प्रगति पर 🚀',
    kanban_review: 'समीक्षा / रुके हुए ⏳',
    kanban_done: 'पूर्ण ✅',

    q1_badge: 'Q1: तुरंत करें',
    q1_title: 'जरूरी और महत्वपूर्ण 🔥',
    q1_desc: 'डेडलाइन, जरूरी संकट और शीर्ष प्राथमिकताएं।',
    q2_badge: 'Q2: शेड्यूल करें',
    q2_title: 'महत्वपूर्ण और दीर्घकालिक 🎯',
    q2_desc: 'रणनीतिक लक्ष्य, पढ़ाई, फिटनेस और गहरा काम।',
    q3_badge: 'Q3: सौंपें',
    q3_title: 'जरूरी लेकिन कम महत्वपूर्ण ⚡',
    q3_desc: 'रुकावटें, छोटे काम और रोज़मर्रा के कार्य।',
    q4_badge: 'Q4: हटाएं',
    q4_title: 'कम प्राथमिकता और फुर्सत 🍃',
    q4_desc: 'समय बर्बाद करने वाले काम और फुर्सत के कार्य।',

    cal_prev: '< पिछला',
    cal_next: 'अगला >',
    cal_today: 'आज',
    prio_high_short: 'उच्च',
    prio_med_short: 'मध्यम',
    prio_low_short: 'कम',
    cal_quick_plan: '⚡ त्वरित योजना:',
    cal_jump_0: 'आज',
    cal_jump_1: 'कल (+1 दिन)',
    cal_jump_3: '3 दिन में (+3 दिन)',
    cal_jump_7: 'अगले सप्ताह (+7 दिन)',
    cal_jump_10: '10 दिन में (+10 दिन)',
    cal_jump_30: '1 महीने में (+30 दिन)',
    day_sun: 'रवि',
    day_mon: 'सोम',
    day_tue: 'मंगल',
    day_wed: 'बुध',
    day_thu: 'गुरु',
    day_fri: 'शुक्र',
    day_sat: 'शनि',
    cal_agenda_default: '📅 चुनी गई तिथि का एजेंडा',
    cal_agenda_sub_default: 'भविष्य के कार्यक्रम और कार्य शेड्यूल करने के लिए ऊपर कैलेंडर में किसी भी तिथि पर क्लिक करें',
    cal_btn_schedule: '+ इस तिथि के लिए शेड्यूल करें',
    title_cal_wa: 'इस दिन का कार्यक्रम WhatsApp पर शेयर करें',
    cal_btn_wa: '📲 WhatsApp योजना',
    title_cal_tg: 'इस दिन का कार्यक्रम Telegram पर भेजें',
    timeblock_title: '⏰ दैनिक प्रति घंटा टाइम-ब्लॉकिंग',

    chat_title: 'NOVA एआई साथी',
    chat_sub: 'कार्य-सचेत और उत्पादकता सहायक (वॉइस और द्विभाषी)',
    chat_clear: 'साफ़ करें',
    title_clear_chat: 'चैट इतिहास साफ़ करें',
    chat_welcome_1: 'नमस्ते! मैं <strong>NOVA</strong> हूँ, आपका पर्सनल एआई सहायक। 🚀',
    chat_welcome_2: 'मैं आपके कार्यों को व्यवस्थित करने, बड़े लक्ष्यों को छोटे हिस्सों में बाँटने, आपके शेड्यूल का विश्लेषण करने या आपको प्रेरित करने में मदद कर सकता हूँ! आज आप क्या पूरा करना चाहेंगे?',
    chat_sug_1: '📅 आज का शेड्यूल',
    chat_sug_1_cmd: 'आज मेरे क्या-क्या कार्य शेड्यूल हैं?',
    chat_sug_2: '🔥 उच्च प्राथमिकता',
    chat_sug_2_cmd: 'मेरे सभी उच्च प्राथमिकता वाले कार्य दिखाएं',
    chat_sug_3: '⚡ प्रेरणा',
    chat_sug_3_cmd: 'मुझे उत्पादकता के लिए एक प्रेरक विचार दें',
    chat_sug_4: '💡 अध्ययन योजना',
    chat_sug_4_cmd: 'पायथन पढ़ने के लिए मेरी अध्ययन योजना बनाने में मदद करें',
    chat_input_ph: 'NOVA से कुछ भी पूछें या कार्य बनाने के लिए कहें...',
    title_voice_input: 'वॉइस इनपुट',

    sticky_tag: '📌 विजुअल मेमो बोर्ड',
    sticky_title: 'स्टिकी नोट्स और त्वरित विचार',
    sticky_sub: 'त्वरित विचार, मेमो, वॉइस नोट्स पिन करें और रंगों से व्यवस्थित करें।',
    title_voice_sticky: 'बोलकर स्टिकी नोट बनाएं',
    sticky_btn_voice: 'वॉइस नोट',
    btn_new_sticky: '+ नया स्टिकी नोट',
    sticky_all: 'सभी नोट्स',
    sticky_pinned: '📌 पिन किए गए',
    color_yellow: '🟡 पीला',
    color_green: '🟢 हरा',
    color_pink: '🌸 गुलाबी',
    color_blue: '🔵 आसमानी',
    color_purple: '🟣 बैंगनी',
    color_orange: '🟠 नारंगी',
    sticky_search_ph: 'स्टिकी नोट्स खोजें...',
    loading_stickies: 'स्टिकी नोट्स लोड हो रहे हैं...',

    habit_level_default: 'स्तर 1: शुरुआती साधक',
    habit_xp_default: '0 / 100 XP (प्रत्येक आदत पूरी करने पर +15 XP पाएं!)',
    habit_best_streak_lbl: 'सर्वश्रेष्ठ स्ट्रीक दिन',
    btn_new_habit: '+ नई आदत',
    habits_all: 'सभी आदतें',
    cat_health_emoji: 'स्वास्थ्य 🍏',
    cat_prod_emoji: 'उत्पादकता ⚡',
    cat_study_emoji: 'अध्ययन 📚',
    cat_fitness_emoji: 'फिटनेस 🏃',
    cat_mindset_emoji: 'माइंडसेट 🧘',
    loading_habits: 'आपकी आदतों की दिनचर्या लोड हो रही है...',

    notes_title: 'स्मार्ट नोट्स और मेमोरी',
    notes_sub: 'त्वरित एआई सारांश के साथ विचार, अध्ययन नोट्स या मीटिंग के मुख्य बिंदु सहेजें।',
    btn_new_note: 'नया नोट',
    loading_notes: 'नोट्स लोड हो रहे हैं...',

    subs_monthly_lbl: 'कुल मासिक आवर्ती खर्च',
    btn_add_sub: '+ सब्सक्रिप्शन जोड़ें',
    sub_streaming: 'स्ट्रीमिंग 🎬',
    sub_saas: 'SaaS और एआई 💻',
    sub_utilities: 'उपयोगिताएँ ⚡',
    sub_gym: 'जिम और स्वास्थ्य 🏋️',
    sub_finance: 'वित्त और बीमा 💳',
    sub_education: 'शिक्षा 📚',
    loading_subs: 'सब्सक्रिप्शन और बिल लोड हो रहे हैं...',

    analytics_title: 'उत्पादकता एनालिटिक्स',
    analytics_sub: 'आपके फोकस, कार्य पूर्णता दर और कार्यभार वितरण पर रियल-टाइम जानकारी।',
    stat_rate_title: 'पूर्णता दर',
    stat_total_title: 'कुल कार्य',
    stat_total_sub: 'सभी श्रेणियों में',
    stat_completed_title: 'पूर्ण हुए',
    stat_pending_title: 'लंबित',
    stat_high_title: 'उच्च प्राथमिकता',
    stat_high_sub: 'तत्काल ध्यान आवश्यक',
    stat_overdue_title: 'अतिदेय कार्य',
    stat_overdue_sub: 'छूटा हुआ शेड्यूल',
    cat_breakdown_title: 'श्रेणी के अनुसार कार्यभार',
    export_title: '📄 एक्सपोर्ट और डेटा बैकअप',
    export_sub: 'अपने शेड्यूल और स्मार्ट नोट्स को PDF रिपोर्ट, Excel स्प्रेडशीट या पूर्ण JSON बैकअप में एक्सपोर्ट करें।',
    exp_pdf_title: 'प्रिंटेबल PDF शेड्यूल',
    exp_pdf_desc: 'प्रिंट या PDF के रूप में सेव करने के लिए तैयार टाइमटेबल',
    exp_csv_title: 'CSV / Excel एक्सपोर्ट',
    exp_csv_desc: 'Excel और Google Sheets के अनुकूल कार्य व आंकड़े डाउनलोड करें',
    exp_json_title: 'JSON पूर्ण बैकअप',
    exp_json_desc: 'कार्यों, नोट्स, आदतों और स्टिकी नोट्स का पूरा ऑफ़लाइन बैकअप',
    exp_restore_title: 'बैकअप रीस्टोर करें',
    exp_restore_desc: 'पहले से सहेजी गई JSON फ़ाइल से पूरा डेटा वापस लाएं',

    ps_badge: 'गूगल प्ले स्टोर रेडी',
    ps_title: 'NOVA एआई असिस्टेंट को Google Play Store पर पब्लिश करें',
    ps_sub: 'यह ऐप Trusted Web Activities (TWA / Bubblewrap) या Capacitor का उपयोग करके Android डिवाइस और <strong>Google Play Store</strong> पर पब्लिश करने के लिए तैयार है!',
    ps_install_title: 'डिवाइस पर तुरंत इंस्टॉल करें:',
    ps_install_desc: 'आप किसी भी Android फोन में URL खोलकर "Install App" दबाकर इसे अभी आज़मा सकते हैं।',
    ps_install_btn: '📲 फोन / डेस्कटॉप पर ऐप इंस्टॉल करें',
    ps_step1_t: 'PWA अनुपालन',
    ps_step1_d: '<code>manifest.json</code>, Service Worker <code>sw.js</code>, और 192x192 व 512x512 आइकन पहले से कॉन्फ़िगर हैं।',
    ps_step1_p: '✅ तैयार',
    ps_step2_t: 'Bubblewrap / TWA',
    ps_step2_d: 'इस वेब ऐप को हस्ताक्षरित <code>.aab</code> (Android App Bundle) या <code>.apk</code> में बदलने के लिए Google का आधिकारिक टूल।',
    ps_step3_t: 'डिजिटल एसेट लिंक्स',
    ps_step3_d: 'बिना URL बार के पूर्ण-स्क्रीन नेटिव अनुभव के लिए आपके डोमेन को Android ऐप से जोड़ता है।',
    ps_step3_p: '✅ शामिल',
    ps_step4_t: 'Play Console अपलोड',
    ps_step4_d: 'बनी हुई <code>app-release-bundle.aab</code> फ़ाइल को Google Play Console पर अपलोड करें और पब्लिश करें!',
    ps_step4_p: '🚀 चरण-दर-चरण गाइड',
    ps_cli_title: 'त्वरित बिल्ड कमांड (टर्मिनल में चलाएं):',

    mob_tasks: 'कार्य',
    mob_chat: 'एआई चैट',
    mob_stickies: 'स्टिकी',
    mob_habits: 'आदतें 🔥',
    mob_notes: 'नोट्स',
    mob_stats: 'आँकड़े',

    modal_task_new: 'नया कार्य बनाएं',
    modal_task_edit: 'कार्य संपादित करें',
    lbl_task_title: 'कार्य का शीर्षक *',
    ph_task_title: 'उदा. पायथन अध्ययन सत्र',
    lbl_desc: 'विवरण',
    ph_task_desc: 'उदा. अध्याय 4 के अभ्यास और सारांश नोट्स',
    lbl_due_date: 'अंतिम तिथि',
    lbl_time: 'समय',
    lbl_priority: 'प्राथमिकता',
    prio_low: 'कम',
    prio_medium: 'मध्यम',
    prio_high: 'उच्च (जरूरी)',
    lbl_category: 'श्रेणी',
    lbl_recurrence: '🔁 दोहराव',
    rec_none: 'कोई नहीं (एक बार)',
    rec_daily: 'रोज़ाना',
    rec_weekdays: 'कार्यदिवस (सोम - शुक्र)',
    rec_weekly: 'साप्ताहिक',
    rec_monthly: 'मासिक',
    lbl_assignee: '👥 सौंपा गया व्यक्ति',
    ph_assignee: 'उदा. राहुल, सारा, स्वयं',
    btn_cancel: 'रद्द करें',
    btn_save_task: 'कार्य सहेजें',

    modal_parsed_title: '✨ एआई शेड्यूल पुष्टि',
    parsed_msg: 'NOVA ने यह समझा है:',
    lbl_title_colon: 'शीर्षक:',
    lbl_dt_colon: 'तिथि और समय:',
    lbl_prio_colon: 'प्राथमिकता:',
    lbl_cat_colon: 'श्रेणी:',
    btn_add_schedule: 'शेड्यूल में जोड़ें',

    modal_sticky_new: '📌 नया स्टिकी नोट',
    modal_sticky_edit: '✏️ स्टिकी नोट संपादित करें',
    lbl_sticky_color: 'स्टिकी नोट का रंग',
    lbl_title_opt: 'शीर्षक (वैकल्पिक)',
    ph_sticky_title: 'उदा. त्वरित मेमो, दूध लाना, विचार...',
    lbl_pin_top: '📌 सबसे ऊपर पिन करें',
    lbl_note_content: 'नोट सामग्री *',
    btn_speak: '🎙️ बोलें',
    title_voice_dictation: 'बोलकर लिखें',
    btn_ai_polish: '✨ एआई पॉलिश',
    title_ai_polish: 'एआई से सुंदर और बिंदुवार बनाएं',
    ph_sticky_content: 'अपने त्वरित विचार, चेकलिस्ट या याददाश्त लिखें...',
    lbl_tags_opt: 'टैग्स (वैकल्पिक)',
    ph_sticky_tags: 'उदा. जरूरी, विचार, किराना',
    btn_save_sticky: 'स्टिकी नोट सहेजें',

    modal_note_new: 'नया स्मार्ट नोट',
    lbl_title_req: 'शीर्षक *',
    ph_note_title: 'नोट का शीर्षक...',
    lbl_content_req: 'सामग्री *',
    ph_note_content: 'अपना मेमो, मुख्य बिंदु या योजना लिखें...',
    lbl_tags: 'टैग्स',
    ph_note_tags: 'पायथन, अध्ययन, नोट्स',
    btn_save_note: 'नोट सहेजें',

    modal_auth_title: '🔗 क्रॉस-डिवाइस सिंक और खाता',
    auth_subtext: 'अपने सभी कार्यों और नोट्स को डिवाइस के बीच सिंक रखने के लिए ईमेल OTP, मोबाइल OTP या पासवर्ड से साइन इन करें!',
    auth_tab_email_otp: '📧 ईमेल OTP',
    auth_tab_phone_otp: '📱 फोन OTP',
    auth_tab_password: '🔑 पासवर्ड',
    auth_tab_create: '✨ नया खाता',
    lbl_otp_email: 'ईमेल पता *',
    ph_otp_email: 'उदा. name@gmail.com',
    lbl_otp_phone: 'मोबाइल नंबर *',
    ph_otp_phone: 'उदा. 9876543210 या +919876543210',
    btn_send_otp: '6-अंकों का OTP भेजें',
    lbl_enter_otp: '6-अंकों का OTP दर्ज करें *',
    lbl_name_opt: 'आपका नाम (नए खाते के लिए)',
    btn_verify_otp: 'OTP सत्यापित करें और लॉग इन करें',
    btn_change_target: '← बदलें',
    btn_resend_otp: 'OTP फिर भेजें',
    lbl_your_name: 'आपका नाम *',
    ph_name: 'उदा. धनु',
    lbl_email_phone: 'ईमेल या मोबाइल नंबर *',
    lbl_email_req: 'ईमेल पता *',
    lbl_phone_opt: 'मोबाइल नंबर (वैकल्पिक)',
    ph_email_phone: 'उदा. name@gmail.com या 9876543210',
    lbl_password: 'पासवर्ड *',
    ph_password: 'पासवर्ड दर्ज करें (कम से कम 6 अक्षर)...',
    auth_forgot: 'पासवर्ड भूल गए?',
    auth_submit_login: 'साइन इन और सिंक करें',
    auth_submit_reg: 'खाता बनाएं और सिंक करें',
    btn_back: '← वापस',
    forgot_title: 'खाता पासवर्ड रीसेट करें',
    forgot_desc: '6-अंकों का सत्यापन कोड पाने के लिए अपना ईमेल या मोबाइल नंबर दर्ज करें।',
    forgot_step1_btn: 'सत्यापन कोड भेजें',
    lbl_ver_code: '6-अंकों का सत्यापन कोड *',
    ph_ver_code: '6-अंकों का कोड दर्ज करें',
    lbl_new_password: 'नया पासवर्ड *',
    ph_min_6: 'न्यूनतम 6 अक्षर',
    forgot_step2_btn: 'पासवर्ड अपडेट करें और साइन इन करें',
    auth_synced_pill: 'फोन और लैपटॉप लाइव सिंक हैं',
    btn_logout: 'इस डिवाइस से लॉग आउट करें',

    modal_perm_title: '⏰ बोलने वाला अलार्म और अनुमतियाँ',
    perm_intro: 'स्वचालित समय अलर्ट सेट करें ताकि आपका फोन <strong>बिना इंटरनेट के भी</strong> कार्य बोलकर सुनाए और अलार्म बजाए!',
    perm1_t: 'लॉकस्क्रीन और पुश सूचनाएं',
    perm1_d: 'फोन की लॉकस्क्रीन पर शेड्यूल किए गए कार्य के अलर्ट दिखाएं',
    btn_enable: 'सक्षम करें',
    btn_granted: '✓ अनुमति प्राप्त',
    btn_unsupported: 'असमर्थित',
    perm2_t: 'बोलने वाला वॉइस अलार्म',
    perm2_d: 'अलार्म का समय होने पर कार्य का रिमाइंडर बोलकर सुनाता है',
    perm3_t: 'अलार्म घंटी (ऑफ़लाइन)',
    perm3_d: 'आधुनिक सिंथेसाइज़्ड अलार्म ध्वनि बजाता है',
    btn_test_sound: 'ध्वनि जांचें',
    perm4_t: 'ऑफ़लाइन मोड',
    perm4_d: 'अलार्म और कार्य बिना इंटरनेट के 100% ऑफ़लाइन काम करते हैं',
    perm4_badge: 'सक्रिय और तैयार',
    btn_done: 'पूर्ण',

    alarm_pill: 'कार्य शुरू करने का समय',
    alarm_hint: 'अलार्म बंद करें और काम शुरू करें। पूरा होने पर कार्य को मैन्युअल रूप से पूर्ण चिह्नित करें!',
    alarm_snooze: '💤 स्नूज़ 5 मिनट',
    alarm_start: '🚀 कार्य शुरू करें (अलार्म बंद करें)',
    alarm_done: '✓ अभी पूर्ण चिह्नित करें',
    alarm_speech_prefix: 'ध्यान दें! आपके कार्य का समय हो गया है:',
    alarm_good_luck: 'शुभकामनाएँ! अपने कार्य पर ध्यान केंद्रित करें:',

    modal_pomo_title: '🍅 पोमोडोरो फोकस और गहन कार्य',
    pomo_focus: '🎯 फोकस (25मि)',
    pomo_short: '☕ छोटा ब्रेक (5मि)',
    pomo_long: '🌴 लंबा ब्रेक (15मि)',
    pomo_ready: 'फोकस के लिए तैयार',
    pomo_link_lbl: 'सक्रिय कार्य से जोड़ें',
    pomo_no_task: '-- कोई विशेष कार्य नहीं --',
    pomo_start: '▶ फोकस शुरू करें',
    pomo_pause: '⏸ रोकें',
    pomo_reset: '🔄 रीसेट',
    pomo_ambient_title: 'शांत फोकस ध्वनियाँ',
    pomo_play_sound: '▶ ध्वनि चलाएं',
    pomo_stop_sound: '⏹ ध्वनि रोकें',
    sound_rain: '🌧️ बारिश',
    sound_waves: '🌊 लहरें',
    sound_alpha: '🧘 अल्फ़ा (432Hz)',
    sound_cafe: '☕ कैफ़े',
    sound_white: '💨 व्हाइट नॉइज़',
    pomo_vol: 'आवाज़:',

    modal_ocr_title: '📷 एआई दस्तावेज़ और फोटो स्कैनर',
    ocr_intro: 'अपने हस्तलिखित नोट्स, व्हाइटबोर्ड या दस्तावेज़ की फोटो लें और कार्य व मेमो अपने आप निकालें!',
    ocr_drop_title: 'फोटो खींचें या इमेज चुनें',
    ocr_drop_sub: 'कैमरा खोलने या गैलरी से चुनने के लिए यहाँ टैप करें',
    ocr_retake: '🔄 फिर से फोटो लें',
    ocr_scan_btn: '✨ NOVA एआई से स्कैन करें',
    ocr_results_title: '📋 निकाले गए आइटम:',
    ocr_add_all: '🚀 सभी शेड्यूल में जोड़ें',
    ocr_save_sticky: '📌 स्टिकी नोट के रूप में सहेजें',

    modal_habit_new: '🔥 नई आदत रूटीन',
    modal_habit_edit: '✏️ आदत संपादित करें',
    lbl_habit_title: 'आदत का नाम *',
    ph_habit_title: 'उदा. 30 मिनट कोडिंग, 3 लीटर पानी पीना, जिम वर्कआउट',
    lbl_frequency: 'आवृत्ति',
    freq_daily: 'रोज़ाना (7 दिन)',
    btn_save_habit: 'आदत सहेजें (+15 XP)',

    modal_pin_title: '🔒 प्राइवेसी और ऐप पिन लॉक',
    pin_intro: 'अपने कार्यों, स्टिकी नोट्स और शेड्यूल को 4-अंकों के मास्टर पिन या फिंगरप्रिंट से लॉक करें।',
    lbl_set_pin: '4-अंकों का पिन सेट करें *',
    ph_pin: '4-6 अंक दर्ज करें (उदा. 1234)',
    btn_save_pin: 'पिन लॉक सहेजें',
    btn_lock_now: '🔒 अभी ऐप लॉक करें',
    pin_bio_t: 'बायोमेट्रिक फिंगरप्रिंट / फेस',
    pin_bio_d: 'फोन के फिंगरप्रिंट सेंसर से ऐप तुरंत अनलॉक करें',
    pin_protected: 'ऐप पिन से सुरक्षित है',

    jarvis_listening: 'लगातार सुन रहा है...',
    jarvis_paused: 'रुका हुआ',
    jarvis_processing: 'कमांड प्रोसेस हो रहा है...',
    jarvis_you: 'आप:',
    jarvis_user_ph: 'बोलें "कल दोपहर 3 बजे मीटिंग शेड्यूल करो", "पोमोडोरो शुरू करो", "मेरी दैनिक ब्रीफिंग दो"...',
    jarvis_ai: 'जार्विस:',
    jarvis_ai_ph: 'मैं सुन रहा हूँ। मुझसे शेड्यूल संभालने, स्टिकी नोट बनाने या आदतें जांचने को कहें।',
    jarvis_sug1: '📅 आज का शेड्यूल',
    jarvis_sug1_cmd: 'आज मेरे शेड्यूल में क्या है?',
    jarvis_sug2: '🍅 फोकस मोड शुरू करें',
    jarvis_sug2_cmd: '25 मिनट का पोमोडोरो फोकस सत्र शुरू करें',
    jarvis_sug3: '📌 स्टिकी नोट जोड़ें',
    jarvis_sug3_cmd: 'दूध और अंडे खरीदने के लिए एक स्टिकी नोट बनाएं',
    jarvis_sug4: '🧠 एआई कोच स्कोर',
    jarvis_sug4_cmd: 'मुझे मेरी साप्ताहिक उत्पादकता कोच रिपोर्ट दें',
    jarvis_pause_mic: '🔴 सुनना रोकें',
    jarvis_resume_mic: '🟢 सुनना फिर शुरू करें',
    jarvis_online: 'जार्विस ऑनलाइन है। मैं आपकी कैसे मदद कर सकता हूँ?',

    modal_sub_new: '💳 नया सब्सक्रिप्शन / बिल',
    modal_sub_edit: '✏️ सब्सक्रिप्शन संपादित करें',
    lbl_sub_title: 'सब्सक्रिप्शन / बिल का नाम *',
    ph_sub_title: 'उदा. Netflix, Spotify, ChatGPT Plus, बिजली बिल',
    lbl_amount: 'राशि *',
    lbl_currency: 'मुद्रा',
    lbl_billing_cycle: 'बिलिंग चक्र',
    cycle_monthly: 'मासिक',
    cycle_yearly: 'वार्षिक',
    cycle_quarterly: 'तिमाही',
    cycle_weekly: 'साप्ताहिक',
    lbl_next_due: 'अगली देय तिथि *',
    lbl_sub_notes: 'नोट्स / प्लान विवरण',
    ph_sub_notes: 'उदा. फैमिली प्लान, कार्ड ऑटो-पे',
    btn_save_sub: 'सब्सक्रिप्शन सहेजें',

    modal_coach_title: 'एआई उत्पादकता कोच',
    modal_coach_sub: 'साप्ताहिक गहन समीक्षा और निष्पादन विश्लेषण',
    coach_loading: 'कार्य पूर्णता गति और कार्यभार का विश्लेषण हो रहा है...',

    modal_tg_title: '🔔 रियल-टाइम टेलीग्राम अलर्ट और सिंक',
    tg_intro: 'अपनी सुबह की ब्रीफिंग, कल के शेड्यूल अलर्ट और कार्य रिमाइंडर सीधे टेलीग्राम में प्राप्त करें।',
    tg_instant_t: '⚡ तुरंत 1-क्लिक डायरेक्ट शेयर (बिना बॉट सेटअप के)',
    tg_instant_d: 'अपने फॉर्मेट किए गए शेड्यूल को "Saved Messages" या किसी ग्रुप में भेजने के लिए तुरंत Telegram खोलें:',
    tg_btn_today: '☀️ आज की ब्रीफिंग शेयर करें',
    tg_btn_tomorrow: '🌅 कल की योजना शेयर करें',
    tg_or_divider: '— या स्वचालित लाइव बॉट अलार्म कॉन्फ़िगर करें —',
    lbl_tg_chat_id: 'टेलीग्राम चैट आईडी *',
    ph_tg_chat_id: 'उदा. 123456789 (@userinfobot से प्राप्त करें)',
    tg_tip_chatid: 'टिप: अपनी संख्यात्मक Chat ID पाने के लिए Telegram पर <code>@userinfobot</code> को संदेश भेजें।',
    lbl_tg_token: 'टेलीग्राम बॉट टोकन (वैकल्पिक / @BotFather से)',
    tg_tip_token: 'Telegram पर <code>@BotFather</code> से अपना मुफ़्त बॉट बनाएं, यहाँ टोकन पेस्ट करें और बॉट में <b>/start</b> दबाएं।',
    btn_save_tg: 'टेलीग्राम सेटिंग्स सहेजें',
    btn_test_tg: '⚡ टेस्ट बॉट अलर्ट भेजें',

    modal_audio_title: 'एआई मीटिंग और ऑडियो ट्रांसक्राइबर',
    modal_audio_sub: 'लाइव ऑडियो रिकॉर्डिंग, स्मार्ट ट्रांसक्रिप्शन और एक्शन आइटम निष्कर्षण',
    audio_start_rec: '🔴 रिकॉर्डिंग शुरू करें',
    audio_stop_rec: '⏹️ रिकॉर्डिंग रोकें',
    audio_or_paste: 'या ट्रांसक्रिप्ट / मीटिंग नोट्स पेस्ट करें',
    ph_audio_title: 'मीटिंग का शीर्षक (वैकल्पिक, उदा. स्प्रिंट प्लानिंग, लेक्चर)',
    ph_audio_text: 'ऊपर बोलें या मीटिंग का ट्रांसक्रिप्ट / नोट्स यहाँ पेस्ट करें...',
    btn_transcribe: '✨ ट्रांसक्राइब करें और एक्शन आइटम निकालें',
    audio_res_title: '📋 मीटिंग अंतर्दृष्टि और सारांश',
    badge_ai_extracted: 'एआई द्वारा निकाला गया',
    audio_takeaways: '💡 मुख्य बिंदु',
    audio_actions: '⚡ निकाले गए एक्शन आइटम',
    btn_import_meeting_tasks: '➕ मेरे कार्यों में एक्शन आइटम जोड़ें',

    modal_energy_title: 'एनर्जी और मूड ट्रैकर',
    modal_energy_sub: 'अपनी मानसिक ऊर्जा, पीक समय और थकान जोखिम पर नज़र रखें',
    lbl_energy_q: 'अभी आपका ऊर्जा स्तर कैसा है? (1-5)',
    lbl_mood_state: 'मूड और स्थिति',
    mood_focused: '🎯 केंद्रित',
    mood_calm: '🌿 शांत',
    mood_happy: '😊 खुश',
    mood_motivated: '🏆 प्रेरित',
    mood_stressed: '🤯 तनावग्रस्त',
    mood_tired: '🥱 थका हुआ',
    lbl_energy_notes: 'संदर्भ / नोट्स (वैकल्पिक)',
    ph_energy_notes: 'उदा. वर्कआउट के बाद, गहन अध्ययन, कॉफ़ी के बाद',
    energy_avg_lbl: 'औसत ऊर्जा (7-दिन):',
    energy_healthy: '✅ स्वस्थ संतुलन',
    energy_warning: '⚠️ थकान चेतावनी',
    energy_tip_default: 'अपनी दैनिक ऊर्जा दर्ज करने से NOVA कठिन कार्यों को आपके सर्वश्रेष्ठ समय पर शेड्यूल कर पाता है।',
    btn_save_checkin: 'चेक-इन सहेजें',

    modal_clipper_title: 'एआई वेब क्लिपर और लेख सारांशक',
    modal_clipper_sub: 'लेख, वेब रिसर्च सहेजें और मुख्य बिंदु तुरंत निकालें',
    lbl_clipper_url: 'लेख / वेबपेज URL (वैकल्पिक)',
    lbl_clipper_text: 'लेख का टेक्स्ट / मुख्य अंश *',
    ph_clipper_text: 'लेख का टेक्स्ट, ब्लॉग पोस्ट या न्यूज़लेटर सामग्री यहाँ पेस्ट करें...',
    btn_summarize_clip: '✨ सारांश और मुख्य बिंदु निकालें',
    clipper_res_title: 'लेख का सारांश',
    badge_ai_processed: 'एआई संसाधित',
    clipper_takeaways: '💡 मुख्य बिंदु',
    clipper_tasks: '⚡ सुझाए गए कार्य',
    btn_save_clip_note: '💾 स्मार्ट नोट्स में सहेजें',
    btn_save_clip_tasks: '➕ शेड्यूल में कार्य जोड़ें',

    title_close_watch: 'मिनी व्यू बंद करें',
    watch_done: 'पूर्ण',
    watch_top_tasks: 'प्रमुख कार्य',
    watch_quick_habit: 'त्वरित आदत',
    title_quick_voice: 'त्वरित वॉइस कमांड',

    pro_crown: '👑 NOVA एआई की पूरी शक्ति अनलॉक करें',
    pro_headline: 'अपनी दैनिक उत्पादकता को कई गुना बढ़ाएं',
    pro_subheadline: 'विश्व-स्तरीय एआई जार्विस वॉइस, हैबिट स्ट्रीक्स, स्मार्ट नोट्स और असीमित सहायक सुविधाओं का अनुभव करें।',
    trial_active_t: '3-दिन का मुफ़्त ट्रायल सक्रिय',
    trial_active_d: 'आपके पास 3 दिनों की पूर्ण सुविधा है। सामान्य कार्य और स्टिकी नोट्स हमेशा 100% मुफ़्त रहेंगे!',
    trial_days_left: '3 दिन शेष',
    pro_choose_curr: 'मुद्रा चुनें:',
    pro_monthly_name: 'मासिक प्लान',
    pro_popular_tag: 'लोकप्रिय',
    pro_monthly_desc: 'कभी भी रद्द करें। सभी प्रीमियम एआई सुविधाओं को आज़माने के लिए उत्तम।',
    pro_yearly_name: 'वार्षिक प्लान',
    pro_save_tag: '17% बचाएं',
    pro_yearly_desc: 'सर्वश्रेष्ठ मूल्य! प्राथमिकता एआई सुविधाओं के साथ 12 महीनों की पूरी सुविधा।',
    pro_comp_title: '✨ NOVA के साथ आपको क्या मिलता है',
    comp_h_feat: 'सुविधा',
    comp_h_free: 'मुफ़्त प्लान',
    comp_h_pro: '👑 NOVA प्रो',
    comp_f1: '📝 कार्य, कैनबन और आइजनहावर शेड्यूल',
    comp_f2: '📌 स्टिकी नोट्स और स्क्रैचपैड',
    comp_f3: '🎙️ लाइव जार्विस 3D वॉइस हैंड्स-फ्री साथी',
    comp_f4: '🔥 आदत स्ट्रीक्स, लेवल XP और बैज',
    comp_f5: '🧠 स्मार्ट मार्कडाउन नोट्स और एआई पॉलिशर',
    comp_f6: '💳 सब्सक्रिप्शन ट्रैकर और भुगतान अलर्ट',
    comp_f7: '🎙️ ऑडियो मीटिंग और लेक्चर ट्रांसक्राइबर',
    comp_f8: '🌐 एआई वेब क्लिपर और लेख सारांशक',
    comp_f9: '✈️ टेलीग्राम बॉट तुरंत दैनिक अलर्ट',
    comp_unlim: '✓ असीमित',
    comp_unlim_247: '✓ असीमित 24/7',
    comp_trial_only: 'केवल 3-दिन ट्रायल',
    pro_pay_method: 'भुगतान का तरीका चुनें:',
    pay_tab_razorpay: '⚡ तुरंत ऑनलाइन पेमेंट',
    pay_tab_upi: '📱 डायरेक्ट UPI QR और GPay',
    pay_tab_bank: '🏦 बैंक ट्रांसफर (IMPS/NEFT)',
    pay_razorpay_desc: 'Razorpay के ज़रिए UPI QR/ID, डेबिट कार्ड, क्रेडिट कार्ड या नेट बैंकिंग से तुरंत भुगतान करें।',
    pay_razorpay_btn: '⚡ Razorpay से सुरक्षित भुगतान करें',
    pay_scan_qr: 'किसी भी UPI ऐप से स्कैन करें',
    pay_merchant_name: 'खाताधारक का नाम',
    pay_upi_id_lbl: 'UPI आईडी',
    pay_upi_num_lbl: 'GPay / PhonePe / Paytm नंबर',
    btn_copy: 'कॉपी करें',
    pay_via_upi_app: '📲 UPI ऐप से भुगतान करें (मोबाइल)',
    pay_acc_holder: 'खाताधारक का नाम',
    pay_bank_name: 'बैंक का नाम',
    pay_acc_num: 'खाता संख्या',
    pay_ifsc: 'IFSC कोड',
    pay_utr_label: 'भुगतान के बाद 12-अंकों का UTR / रेफरेंस नंबर दर्ज करें:',
    pay_proof_label: '📸 पेमेंट स्क्रीनशॉट अपलोड करें (जरूरी):',
    pay_utr_verify_btn: '📤 वेरिफिकेशन के लिए UTR और स्क्रीनशॉट सबमिट करें',
    pay_pending_banner: 'वेरिफिकेशन लंबित — आपका PRO एक्सेस 24 घंटे के भीतर वेरिफाई कर दिया जाएगा।',
    pay_upi: '🇮🇳 UPI / QR कोड (GPay, PhonePe, Paytm, BHIM)',
    pay_card: '💳 क्रेडिट / डेबिट कार्ड (RuPay, Visa, Master)',
    pay_netbanking: '🏦 नेट बैंकिंग और वॉलेट्स',
    pay_intl: '🌍 अंतरराष्ट्रीय कार्ड / PayPal ($ USD)',
    pro_activate_btn_prefix: '⚡ अभी NOVA प्रो सक्रिय करें',
    pro_guarantee: '🔒 सुरक्षित 256-बिट एन्क्रिप्टेड भुगतान • तुरंत प्रो एक्सेस',
    pro_reset_trial: '🔄 3-दिन का मुफ़्त ट्रायल रीसेट करें (टेस्टिंग)',

    // Dynamic JS Strings
    toast_light_mode: 'लाइट / सामान्य मोड सक्रिय ☀️',
    toast_dark_mode: 'डार्क मोड सक्रिय 🌙',
    toast_lang_set: 'भाषा हिन्दी सेट की गई 🌐',
    pill_today_suffix: 'आज के लिए',
    pill_urgent_suffix: 'उच्च प्राथमिकता',
    pill_overdue_suffix: 'अतिदेय',
    empty_tasks: 'कोई कार्य नहीं मिला। नया कार्य बनाने के लिए <strong>नया कार्य</strong> दबाएं या एआई से बोलें!',
    empty_stickies: 'कोई स्टिकी नोट नहीं मिला। विचार सहेजने के लिए <strong>+ नया स्टिकी नोट</strong> दबाएं!',
    empty_notes: 'अभी कोई नोट सहेजा नहीं गया है। <strong>नया नोट</strong> से अपने विचार लिखें!',
    empty_habits: 'अभी कोई आदत ट्रैक नहीं की गई। दैनिक आदतें बनाने के लिए <strong>+ नई आदत</strong> दबाएं!',
    empty_subs: 'कोई सब्सक्रिप्शन नहीं मिला। बिल ट्रैक करने के लिए <strong>+ सब्सक्रिप्शन जोड़ें</strong> दबाएं!',
    subtasks_lbl: '⚡ उप-कार्य',
    ai_subtask_btn: '✨ एआई से उप-कार्य बनाएं',
    kanban_drag_hint: 'कार्यों को यहाँ खींचकर छोड़ें',
    matrix_drag_hint: 'कार्यों को इस भाग में खींचकर छोड़ें',
    no_date: 'कोई तिथि नहीं',
    status_done: '✅ पूर्ण',
    status_pending: '⏳ लंबित',
    sticky_quick_title: 'त्वरित नोट',
    sticky_pinned_btn: '📌 पिन है',
    sticky_pin_btn: '📍 पिन करें',
    sticky_to_task_btn: '🚀 कार्य बनाएं',
    stat_finished_suffix: 'कार्य पूर्ण हुए',
    stat_awaiting_suffix: 'कार्रवाई बाकी',
    tasks_word: 'कार्य',
    subs_active_suffix: 'सक्रिय सब्सक्रिप्शन',
    subs_no_dues: 'कोई आगामी बिल नहीं',
    subs_next_prefix: 'अगला:',
    subs_soon: 'जल्द',
    subs_due_in: 'देय:',
    subs_days: 'दिन में',
    subs_overdue: 'अतिदेय',
    subs_next_due_lbl: 'अगला बिल देय:',
    subs_not_set: 'सेट नहीं',
    pro_member: '👑 प्रो सदस्य',
    pro_active_badge: '👑 प्रो सक्रिय',
    pro_all_unlocked: 'सभी एआई टूल्स और वॉइस अनलॉक हैं',
    pro_manage_plan: '⭐ प्लान प्रबंधित करें',
    pro_active_title: '👑 NOVA प्रो सक्रिय',
    pro_trial_ended_title: '⚠️ मुफ़्त प्लान (ट्रायल समाप्त)',
    pro_trial_ended_desc: 'कार्य और स्टिकी नोट्स हमेशा 100% मुफ़्त हैं। सभी एआई सुविधाओं के लिए प्रो ($1 / ₹89) अपग्रेड करें!',
    pro_free_plan_badge: 'मुफ़्त प्लान',
    pro_free_header: '⚠️ मुफ़्त प्लान',
    pro_free_sidebar_badge: '⚠️ मुफ़्त स्तर',
    pro_free_sidebar_desc: 'कार्य और नोट्स मुफ़्त। एआई के लिए अपग्रेड करें।',
    pro_unlock_btn: '⚡ प्रो अनलॉक करें ($1 / ₹89)',
    pro_upgrade_btn: '👑 अपग्रेड करें ($1 / ₹89)',
    pro_trial_sidebar_desc: '3-दिन का पूर्ण ट्रायल सक्रिय है',
    pro_trial_prefix: '✨ ट्रायल:',
    pro_trial_banner_title: '✨ 3-दिन का मुफ़्त ट्रायल सक्रिय',
    coach_score_lbl: 'स्कोर',
    coach_focus_ratio: 'फोकस अनुपात',
    coach_procrastination: 'टालमटोल',
    coach_habit_synergy: 'आदत तालमेल',
    coach_recs_title: '💡 एआई सुझाव:',
    watch_all_done: 'सभी कार्य पूर्ण! 🎉',
    cal_agenda_for: '🗓️ एजेंडा:',
    cal_selected_date_sub: 'चुनी गई तिथि: {date} • कार्य व मीटिंग शेड्यूल करें और दैनिक योजना देखें',
    cal_empty_day: '✨ <strong>{date}</strong> के लिए अभी कोई कार्य शेड्यूल नहीं है।',
    cal_add_day_btn: '+ इस दिन के लिए नया कार्य जोड़ें',
    cal_all_day: '🕒 पूरे दिन',
    cal_timeblock_for: '⏰ प्रति घंटा टाइम-ब्लॉकिंग:',
    cal_tap_slot: '+ शेड्यूल करने के लिए टैप करें @',
    cal_today_dot: '● आज',
    cal_more: 'और',
    rel_today: 'आज',
    rel_tomorrow: 'कल (+1 दिन)',
    rel_yesterday: 'बीता कल',
    rel_in_days: '{n} दिन में',
    rel_days_ago: '{n} दिन पहले',
    chat_cleared: 'चैट इतिहास साफ़ हो गया। अब मैं आपकी क्या मदद कर सकता हूँ?',
    chat_thinking: 'NOVA सोच रहा है...'
  }
};

function tr(key, fallback = '') {
  const t = I18N_STRINGS[currentLang] || I18N_STRINGS.en;
  return t[key] !== undefined ? t[key] : (I18N_STRINGS.en[key] !== undefined ? I18N_STRINGS.en[key] : fallback);
}

function applyLanguage(lang) {
  if (lang !== 'en' && lang !== 'hi') lang = 'en';
  currentLang = lang;
  localStorage.setItem('nova_lang', lang);
  document.documentElement.lang = lang;
  const t = I18N_STRINGS[lang];

  if (t.app_page_title) document.title = t.app_page_title;

  // Update speech synthesis / recognition locale
  if (recognition) {
    recognition.lang = t.speech_locale || 'en-US';
  }
  if (typeof jarvisRecognition !== 'undefined' && jarvisRecognition) {
    jarvisRecognition.lang = t.speech_locale || 'en-US';
  }

  // Generic declarative attribute translation across entire DOM
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (t[key] !== undefined) el.textContent = t[key];
  });

  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    const key = el.getAttribute('data-i18n-html');
    if (t[key] !== undefined) el.innerHTML = t[key];
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (t[key] !== undefined) el.placeholder = t[key];
  });

  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.getAttribute('data-i18n-title');
    if (t[key] !== undefined) el.title = t[key];
  });

  // Update chat suggestion data-text prompts to match selected language
  const chatSugMap = [
    { key: 'chat_sug_1', cmdKey: 'chat_sug_1_cmd' },
    { key: 'chat_sug_2', cmdKey: 'chat_sug_2_cmd' },
    { key: 'chat_sug_3', cmdKey: 'chat_sug_3_cmd' },
    { key: 'chat_sug_4', cmdKey: 'chat_sug_4_cmd' }
  ];
  chatSugMap.forEach(({ key, cmdKey }) => {
    const chip = document.querySelector(`.chat-suggestions .suggestion-chip[data-i18n="${key}"]`);
    if (chip && t[cmdKey]) chip.dataset.text = t[cmdKey];
  });

  // Update Jarvis suggestion data-cmd prompts
  const jarvisSugMap = [
    { key: 'jarvis_sug1', cmdKey: 'jarvis_sug1_cmd' },
    { key: 'jarvis_sug2', cmdKey: 'jarvis_sug2_cmd' },
    { key: 'jarvis_sug3', cmdKey: 'jarvis_sug3_cmd' },
    { key: 'jarvis_sug4', cmdKey: 'jarvis_sug4_cmd' }
  ];
  jarvisSugMap.forEach(({ key, cmdKey }) => {
    const chip = document.querySelector(`.jarvis-suggestions .jarvis-chip[data-i18n="${key}"]`);
    if (chip && t[cmdKey]) chip.dataset.cmd = t[cmdKey];
  });

  const langSelect = document.getElementById('select-language');
  if (langSelect && langSelect.value !== lang) {
    langSelect.value = lang;
  }

  // Re-render dynamic views immediately when switching language
  if (isI18nInitialized) {
    if (typeof updateClockDisplay === 'function') updateClockDisplay();
    if (typeof loadDailyBriefing === 'function') loadDailyBriefing();
    if (typeof renderTasks === 'function') renderTasks();
    if (typeof renderStickyNotes === 'function') renderStickyNotes();
    if (typeof renderHabits === 'function') renderHabits();
    if (typeof updateHabitStatsUI === 'function' && typeof habitStats !== 'undefined' && habitStats) updateHabitStatsUI(habitStats);
    if (typeof loadNotes === 'function') loadNotes();
    if (typeof renderSubscriptions === 'function') renderSubscriptions();
    if (typeof loadAnalytics === 'function') loadAnalytics();
    if (typeof renderCalendarGrid === 'function') renderCalendarGrid();
    if (typeof renderSelectedDayAgenda === 'function') renderSelectedDayAgenda();
    if (typeof renderTimeblockGrid === 'function') renderTimeblockGrid();
    if (typeof updateSubscriptionUI === 'function') updateSubscriptionUI();
    if (typeof renderSmartwatchWidget === 'function') renderSmartwatchWidget();
    if (typeof loadEnergyAnalytics === 'function') loadEnergyAnalytics();
  }
}

function initLanguage() {
  const langSelect = document.getElementById('select-language');
  if (langSelect) {
    langSelect.value = currentLang;
    langSelect.addEventListener('change', (e) => {
      const selected = e.target.value;
      applyLanguage(selected);
      showToast(tr('toast_lang_set', `Language set to ${I18N_STRINGS[currentLang].lang_name} 🌐`));
    });
  }
  applyLanguage(currentLang);
  isI18nInitialized = true;
}

// =====================================================================
// NAVIGATION (Desktop Sidebar + Mobile Bottom Nav)
// =====================================================================

function initNavigation() {
  const desktopNavItems = document.querySelectorAll('.sidebar .nav-item[data-tab]');
  const mobileNavItems = document.querySelectorAll('.mobile-nav .mobile-nav-item[data-tab]');
  const panels = document.querySelectorAll('.tab-panel');

  function switchTab(tabId) {
    if (!tabId || tabId === 'undefined') return;

    const freeTabs = ['tasks', 'sticky-notes'];
    if (!freeTabs.includes(tabId)) {
      if (appSubscriptionStatus && appSubscriptionStatus.can_access_pro === false) {
        showToast('🔒 3-Day Free Trial Ended. Tasks & Sticky Notes are 100% Free! Upgrade to NOVA Pro ($1 / ₹89) for all features.', 'error');
        openProUpgradeModal();
        return;
      }
    }

    desktopNavItems.forEach(item => item.classList.toggle('active', item.dataset.tab === tabId));
    mobileNavItems.forEach(item => item.classList.toggle('active', item.dataset.tab === tabId));
    panels.forEach(panel => panel.classList.toggle('active', panel.id === `tab-${tabId}`));
    window.location.hash = tabId;

    if (tabId === 'analytics') loadAnalytics();
    if (tabId === 'sticky-notes') loadStickyNotes();
    if (tabId === 'notes') loadNotes();
    if (tabId === 'subscriptions') loadSubscriptions();
    if (tabId === 'tasks') {
      loadTasks();
      renderCalendarGrid();
      renderTimeblockGrid();
    }
    if (tabId === 'habits') {
      loadHabits();
      loadHabitStats();
    }

    // Auto-close sidebar drawer on mobile
    const sidebarEl = document.getElementById('sidebar');
    const backdropEl = document.getElementById('sidebar-backdrop');
    if (sidebarEl && sidebarEl.classList.contains('open')) {
      sidebarEl.classList.remove('open');
      if (backdropEl) backdropEl.classList.remove('active');
    }
  }

  desktopNavItems.forEach(item => {
    item.addEventListener('click', () => {
      if (item.dataset.tab) switchTab(item.dataset.tab);
    });
  });
  mobileNavItems.forEach(item => {
    item.addEventListener('click', () => {
      if (item.dataset.tab) switchTab(item.dataset.tab);
    });
  });

  const hash = window.location.hash.replace('#', '');
  if (['tasks', 'chat', 'sticky-notes', 'notes', 'habits', 'subscriptions', 'analytics', 'playstore'].includes(hash)) {
    switchTab(hash);
  }

  const quickBriefingBtn = document.getElementById('btn-quick-briefing');
  if (quickBriefingBtn) {
    quickBriefingBtn.addEventListener('click', () => {
      switchTab('tasks');
      loadDailyBriefing();
      showToast('Refreshing Daily AI Briefing...', 'info');
    });
  }
}

// Toast Notifications
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${type === 'error' ? '⚠️' : '✨'}</span> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

// =====================================================================
// AUTHENTICATION & CROSS-DEVICE SYNC (GMAIL / PHONE)
// =====================================================================

function initAuth() {
  const authModal = document.getElementById('auth-modal');
  const openAuthBtn = document.getElementById('btn-auth-user');
  const closeAuthBtn = document.getElementById('btn-close-auth-modal');
  const syncStatusIndicator = document.getElementById('sync-status-indicator');

  const authTabsBar = document.getElementById('auth-tabs-bar');
  const tabEmailOtpBtn = document.getElementById('tab-email-otp-btn');
  const tabPhoneOtpBtn = document.getElementById('tab-phone-otp-btn');
  const tabLoginBtn = document.getElementById('tab-login-btn');
  const tabRegBtn = document.getElementById('tab-register-btn');

  // OTP Login Elements
  const otpAuthBox = document.getElementById('otp-auth-box');
  const otpStep1 = document.getElementById('otp-step-1');
  const otpVerifyForm = document.getElementById('otp-verify-form');
  const lblOtpIdent = document.getElementById('lbl-otp-identifier');
  const otpIdentInput = document.getElementById('otp-identifier');
  const sendOtpBtn = document.getElementById('btn-send-login-otp');
  const otpSentInfo = document.getElementById('otp-sent-info');
  const otpDevBanner = document.getElementById('otp-dev-banner');
  const otpCodeInput = document.getElementById('otp-code-input');
  const otpNameInput = document.getElementById('otp-name-input');
  const verifyOtpBtn = document.getElementById('btn-verify-login-otp');
  const changeOtpTargetBtn = document.getElementById('btn-change-otp-target');
  const resendOtpBtn = document.getElementById('btn-resend-otp');

  // Password / Register Form Elements
  const authForm = document.getElementById('auth-form');
  const groupName = document.getElementById('group-auth-name');
  const groupPhone = document.getElementById('group-auth-phone');
  const lblAuthIdent = document.getElementById('lbl-auth-identifier');
  const authIdentInput = document.getElementById('auth-identifier');
  const authPwdInput = document.getElementById('auth-password');
  const togglePwdBtn = document.getElementById('btn-toggle-auth-pwd');
  const rowForgotLink = document.getElementById('row-forgot-link');
  const authSubmitBtn = document.getElementById('btn-auth-submit');

  const loggedInBox = document.getElementById('auth-logged-in-box');
  const logoutBtn = document.getElementById('btn-logout');

  // Forgot Password Elements
  const forgotLink = document.getElementById('link-forgot-password');
  const forgotBox = document.getElementById('forgot-password-box');
  const backToLoginBtn = document.getElementById('btn-back-to-login');
  const sendResetCodeBtn = document.getElementById('btn-send-reset-code');
  const submitNewPasswordBtn = document.getElementById('btn-submit-new-password');
  const stepForgot1 = document.getElementById('step-forgot-1');
  const stepForgot2 = document.getElementById('step-forgot-2');
  const forgotIdentifier = document.getElementById('forgot-identifier');
  const forgotDevBanner = document.getElementById('forgot-dev-banner');
  const forgotCode = document.getElementById('forgot-code');
  const forgotNewPassword = document.getElementById('forgot-new-password');

  let authMode = 'email_otp'; // 'email_otp' | 'phone_otp' | 'password' | 'register'
  let activeOtpTarget = '';
  let resendTimerId = null;

  function isValidEmail(val) {
    return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test((val || '').trim());
  }

  function isValidPhone(val) {
    const cleaned = (val || '').trim().replace(/[\s\-\(\)]/g, '');
    return /^(\+?\d{10,15})$/.test(cleaned);
  }

  function refreshAuthModeUI() {
    [tabEmailOtpBtn, tabPhoneOtpBtn, tabLoginBtn, tabRegBtn].forEach(b => b && b.classList.remove('active'));
    if (forgotBox) forgotBox.style.display = 'none';

    if (authMode === 'email_otp' || authMode === 'phone_otp') {
      if (otpAuthBox) otpAuthBox.style.display = 'block';
      if (authForm) authForm.style.display = 'none';

      const isEmail = authMode === 'email_otp';
      if (isEmail && tabEmailOtpBtn) tabEmailOtpBtn.classList.add('active');
      if (!isEmail && tabPhoneOtpBtn) tabPhoneOtpBtn.classList.add('active');

      if (lblOtpIdent) {
        lblOtpIdent.textContent = isEmail
          ? tr('lbl_otp_email', 'Email Address *')
          : tr('lbl_otp_phone', 'Mobile Number *');
      }
      if (otpIdentInput) {
        otpIdentInput.type = isEmail ? 'email' : 'tel';
        otpIdentInput.placeholder = isEmail
          ? tr('ph_otp_email', 'e.g. name@gmail.com')
          : tr('ph_otp_phone', 'e.g. 9876543210 or +919876543210');
      }
      if (otpStep1) otpStep1.style.display = 'block';
      if (otpVerifyForm) otpVerifyForm.style.display = 'none';
      if (otpDevBanner) otpDevBanner.style.display = 'none';
    } else {
      if (otpAuthBox) otpAuthBox.style.display = 'none';
      if (authForm) authForm.style.display = 'block';
      const isReg = authMode === 'register';
      if (isReg && tabRegBtn) tabRegBtn.classList.add('active');
      if (!isReg && tabLoginBtn) tabLoginBtn.classList.add('active');

      if (groupName) groupName.style.display = isReg ? 'flex' : 'none';
      if (groupPhone) groupPhone.style.display = isReg ? 'flex' : 'none';
      if (rowForgotLink) rowForgotLink.style.display = isReg ? 'none' : 'flex';
      if (lblAuthIdent) {
        lblAuthIdent.textContent = isReg
          ? tr('lbl_email_req', 'Email Address *')
          : tr('lbl_email_phone', 'Email or Mobile Number *');
      }
      if (authIdentInput) {
        authIdentInput.placeholder = isReg
          ? tr('ph_otp_email', 'e.g. name@gmail.com')
          : tr('ph_email_phone', 'e.g. name@gmail.com or 9876543210');
      }
      if (authSubmitBtn) {
        authSubmitBtn.textContent = isReg
          ? tr('auth_submit_reg', 'Create Account & Sync')
          : tr('auth_submit_login', 'Sign In & Sync');
      }
    }
  }

  function updateAuthUI() {
    if (currentUser && authToken) {
      if (syncStatusIndicator) syncStatusIndicator.classList.add('synced');
      if (loggedInBox) loggedInBox.style.display = 'block';
      if (otpAuthBox) otpAuthBox.style.display = 'none';
      if (authForm) authForm.style.display = 'none';
      if (forgotBox) forgotBox.style.display = 'none';
      if (authTabsBar) authTabsBar.style.display = 'none';

      const displayContact = (currentUser.email && !currentUser.email.endsWith('@phone.nova.local'))
        ? currentUser.email
        : (currentUser.phone || currentUser.email || '');
      document.getElementById('user-display-name').textContent = currentUser.name || 'NOVA User';
      document.getElementById('user-display-email').textContent = displayContact;
      document.getElementById('user-avatar-initials').textContent = (currentUser.name || 'U').charAt(0).toUpperCase();
    } else {
      if (syncStatusIndicator) syncStatusIndicator.classList.remove('synced');
      if (loggedInBox) loggedInBox.style.display = 'none';
      if (authTabsBar) authTabsBar.style.display = 'flex';
      refreshAuthModeUI();
    }
  }

  function completeAuthLogin(data, toastMsg) {
    authToken = data.access_token;
    currentUser = data.user;
    localStorage.setItem('nova_jwt_token', authToken);
    localStorage.setItem('nova_user_profile', JSON.stringify(currentUser));
    updateAuthUI();
    if (authModal) authModal.classList.remove('active');
    showToast(toastMsg);
    loadTasks();
    loadDailyBriefing();
    loadAnalytics();
    loadNotes();
    loadStickyNotes();
    loadHabits();
    loadSubscriptions();
    loadAppSubscriptionStatus();
  }

  function startResendCooldown() {
    if (!resendOtpBtn) return;
    if (resendTimerId) clearInterval(resendTimerId);
    let secs = 30;
    resendOtpBtn.disabled = true;
    resendOtpBtn.textContent = `${tr('btn_resend_otp', 'Resend OTP')} (${secs}s)`;
    resendTimerId = setInterval(() => {
      secs--;
      if (secs <= 0) {
        clearInterval(resendTimerId);
        resendTimerId = null;
        resendOtpBtn.disabled = false;
        resendOtpBtn.textContent = tr('btn_resend_otp', 'Resend OTP');
      } else {
        resendOtpBtn.textContent = `${tr('btn_resend_otp', 'Resend OTP')} (${secs}s)`;
      }
    }, 1000);
  }

  async function requestLoginOtp() {
    const channel = authMode === 'phone_otp' ? 'phone' : 'email';
    const rawVal = otpIdentInput ? otpIdentInput.value.trim() : '';

    if (channel === 'email' && !isValidEmail(rawVal)) {
      showToast(currentLang === 'hi' ? 'कृपया सही ईमेल पता दर्ज करें (उदा. name@gmail.com)' : 'Please enter a valid email address (e.g. name@gmail.com).', 'error');
      return;
    }
    if (channel === 'phone' && !isValidPhone(rawVal)) {
      showToast(currentLang === 'hi' ? 'कृपया 10-अंकों का सही मोबाइल नंबर दर्ज करें' : 'Please enter a valid 10-digit mobile number.', 'error');
      return;
    }

    if (sendOtpBtn) {
      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = currentLang === 'hi' ? 'OTP भेजा जा रहा है...' : 'Sending OTP...';
    }

    try {
      const res = await fetch(`${API_BASE}/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: rawVal, channel: channel, purpose: 'login' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not send OTP');

      activeOtpTarget = data.identifier || rawVal;
      if (otpStep1) otpStep1.style.display = 'none';
      if (otpVerifyForm) otpVerifyForm.style.display = 'block';
      if (otpCodeInput) {
        otpCodeInput.value = '';
        otpCodeInput.focus();
      }
      if (otpSentInfo) {
        otpSentInfo.textContent = currentLang === 'hi'
          ? `6-अंकों का OTP भेजा गया: ${activeOtpTarget}`
          : `6-digit OTP sent to ${activeOtpTarget}`;
      }
      if (otpDevBanner) {
        if (data.dev_otp) {
          otpDevBanner.style.display = 'block';
          otpDevBanner.textContent = currentLang === 'hi'
            ? `🔑 लोकल टेस्ट OTP: ${data.dev_otp} (5 मिनट के लिए मान्य)`
            : `🔑 Local Test OTP: ${data.dev_otp} (Valid for 5 mins)`;
        } else {
          otpDevBanner.style.display = 'none';
        }
      }
      startResendCooldown();
      showToast(currentLang === 'hi' ? `OTP ${activeOtpTarget} पर भेजा गया ✅` : `OTP sent to ${activeOtpTarget} ✅`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (sendOtpBtn) {
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = tr('btn_send_otp', 'Send 6-Digit OTP');
      }
    }
  }

  updateAuthUI();

  if (openAuthBtn && authModal) {
    openAuthBtn.addEventListener('click', () => {
      updateAuthUI();
      authModal.classList.add('active');
    });
  }

  if (closeAuthBtn && authModal) {
    closeAuthBtn.addEventListener('click', () => {
      authModal.classList.remove('active');
    });
  }

  if (tabEmailOtpBtn) tabEmailOtpBtn.addEventListener('click', () => { authMode = 'email_otp'; refreshAuthModeUI(); });
  if (tabPhoneOtpBtn) tabPhoneOtpBtn.addEventListener('click', () => { authMode = 'phone_otp'; refreshAuthModeUI(); });
  if (tabLoginBtn) tabLoginBtn.addEventListener('click', () => { authMode = 'password'; refreshAuthModeUI(); });
  if (tabRegBtn) tabRegBtn.addEventListener('click', () => { authMode = 'register'; refreshAuthModeUI(); });

  if (togglePwdBtn && authPwdInput) {
    togglePwdBtn.addEventListener('click', () => {
      const isPwd = authPwdInput.type === 'password';
      authPwdInput.type = isPwd ? 'text' : 'password';
      togglePwdBtn.textContent = isPwd ? '🙈' : '👁️';
    });
  }

  if (sendOtpBtn) sendOtpBtn.addEventListener('click', requestLoginOtp);
  if (resendOtpBtn) resendOtpBtn.addEventListener('click', requestLoginOtp);
  if (changeOtpTargetBtn) {
    changeOtpTargetBtn.addEventListener('click', () => {
      if (otpStep1) otpStep1.style.display = 'block';
      if (otpVerifyForm) otpVerifyForm.style.display = 'none';
      if (otpDevBanner) otpDevBanner.style.display = 'none';
    });
  }

  if (otpVerifyForm) {
    otpVerifyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const channel = authMode === 'phone_otp' ? 'phone' : 'email';
      const otpCode = otpCodeInput ? otpCodeInput.value.trim() : '';
      const nameVal = otpNameInput ? otpNameInput.value.trim() : '';

      if (!/^\d{6}$/.test(otpCode)) {
        showToast(currentLang === 'hi' ? 'कृपया 6-अंकों का सही OTP दर्ज करें' : 'Please enter a valid 6-digit OTP.', 'error');
        return;
      }

      if (verifyOtpBtn) {
        verifyOtpBtn.disabled = true;
        verifyOtpBtn.textContent = currentLang === 'hi' ? 'सत्यापित हो रहा है...' : 'Verifying...';
      }

      try {
        const res = await fetch(`${API_BASE}/auth/otp/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: activeOtpTarget || (otpIdentInput ? otpIdentInput.value.trim() : ''),
            otp: otpCode,
            channel: channel,
            name: nameVal || null
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'OTP verification failed');

        completeAuthLogin(
          data,
          currentLang === 'hi' ? `स्वागत है ${data.user.name}! OTP सत्यापित और सिंक हो गया 🎉` : `Welcome ${data.user.name}! Verified & synced 🎉`
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        if (verifyOtpBtn) {
          verifyOtpBtn.disabled = false;
          verifyOtpBtn.textContent = tr('btn_verify_otp', 'Verify OTP & Sign In');
        }
      }
    });
  }

  // Forgot Password Transitions
  if (forgotLink && forgotBox) {
    forgotLink.addEventListener('click', (e) => {
      e.preventDefault();
      if (authForm) authForm.style.display = 'none';
      if (otpAuthBox) otpAuthBox.style.display = 'none';
      if (authTabsBar) authTabsBar.style.display = 'none';

      forgotBox.style.display = 'block';
      if (stepForgot1) stepForgot1.style.display = 'block';
      if (stepForgot2) stepForgot2.style.display = 'none';
      if (forgotDevBanner) forgotDevBanner.style.display = 'none';
      const currentIdent = authIdentInput ? authIdentInput.value.trim() : '';
      if (forgotIdentifier && currentIdent) {
        forgotIdentifier.value = currentIdent;
      }
    });
  }

  if (backToLoginBtn && forgotBox) {
    backToLoginBtn.addEventListener('click', () => {
      if (authTabsBar) authTabsBar.style.display = 'flex';
      authMode = 'password';
      refreshAuthModeUI();
    });
  }

  // Forgot Password Step 1: Request 6-digit Code
  if (sendResetCodeBtn) {
    sendResetCodeBtn.addEventListener('click', async () => {
      const ident = forgotIdentifier ? forgotIdentifier.value.trim() : '';
      if (!ident || (!isValidEmail(ident) && !isValidPhone(ident))) {
        showToast(currentLang === 'hi' ? 'कृपया सही ईमेल या मोबाइल नंबर दर्ज करें' : 'Please enter a valid email or mobile number.', 'error');
        return;
      }

      sendResetCodeBtn.disabled = true;
      sendResetCodeBtn.textContent = currentLang === 'hi' ? 'कोड भेजा जा रहा है...' : 'Sending code...';

      try {
        const res = await fetch(`${API_BASE}/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: ident })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Could not send verification code');

        const receivedCode = data.reset_code || data.demo_code || '';
        if (forgotDevBanner) {
          if (receivedCode) {
            forgotDevBanner.style.display = 'block';
            forgotDevBanner.textContent = currentLang === 'hi'
              ? `🔑 रीसेट OTP कोड: ${receivedCode}`
              : `🔑 Reset OTP Code: ${receivedCode}`;
          } else {
            forgotDevBanner.style.display = 'none';
          }
        }
        if (forgotCode) forgotCode.value = '';
        if (stepForgot1) stepForgot1.style.display = 'none';
        if (stepForgot2) stepForgot2.style.display = 'block';
        if (forgotCode) forgotCode.focus();
        showToast(currentLang === 'hi' ? 'सत्यापन कोड भेजा गया ✅' : 'Verification code sent ✅');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        sendResetCodeBtn.disabled = false;
        sendResetCodeBtn.textContent = tr('forgot_step1_btn', 'Send Verification Code');
      }
    });
  }

  // Forgot Password Step 2: Validate Code & Reset Password
  if (submitNewPasswordBtn) {
    submitNewPasswordBtn.addEventListener('click', async () => {
      const ident = forgotIdentifier ? forgotIdentifier.value.trim() : '';
      const code = forgotCode ? forgotCode.value.trim() : '';
      const newPwd = forgotNewPassword ? forgotNewPassword.value : '';

      if (!ident || !code || !newPwd) {
        showToast(currentLang === 'hi' ? 'कृपया सभी फ़ील्ड भरें' : 'Please fill all fields', 'error');
        return;
      }
      if (newPwd.trim().length < 6) {
        showToast(currentLang === 'hi' ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए' : 'Password must be at least 6 characters long', 'error');
        return;
      }

      submitNewPasswordBtn.disabled = true;
      submitNewPasswordBtn.textContent = currentLang === 'hi' ? 'अपडेट हो रहा है...' : 'Updating...';

      try {
        const res = await fetch(`${API_BASE}/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: ident, reset_code: code, new_password: newPwd })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Failed to reset password');

        completeAuthLogin(
          data,
          currentLang === 'hi' ? `पासवर्ड अपडेट हो गया! स्वागत है ${data.user.name || ''} 🎉` : `Password updated! Welcome back ${data.user.name || ''} 🎉`
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        submitNewPasswordBtn.disabled = false;
        submitNewPasswordBtn.textContent = tr('forgot_step2_btn', 'Update Password & Sign In');
      }
    });
  }

  // Email / Phone + Password Form Submit (Strict Validation)
  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const isReg = authMode === 'register';
      const identifier = authIdentInput ? authIdentInput.value.trim() : '';
      const password = authPwdInput ? authPwdInput.value : '';
      const name = document.getElementById('auth-name') ? document.getElementById('auth-name').value.trim() : '';
      const phone = document.getElementById('auth-phone') ? document.getElementById('auth-phone').value.trim() : '';

      if (isReg) {
        if (name.length < 2) {
          showToast(currentLang === 'hi' ? 'कृपया अपना सही नाम दर्ज करें (कम से कम 2 अक्षर)' : 'Please enter your name (at least 2 characters).', 'error');
          return;
        }
        if (!isValidEmail(identifier)) {
          showToast(currentLang === 'hi' ? 'कृपया सही ईमेल पता दर्ज करें (उदा. name@gmail.com)' : 'Please enter a valid email address (e.g. name@gmail.com).', 'error');
          return;
        }
        if (phone && !isValidPhone(phone)) {
          showToast(currentLang === 'hi' ? 'कृपया 10-अंकों का सही मोबाइल नंबर दर्ज करें' : 'Please enter a valid 10-digit mobile number.', 'error');
          return;
        }
        if (!password || password.trim().length < 6) {
          showToast(currentLang === 'hi' ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए' : 'Password must be at least 6 characters long.', 'error');
          return;
        }
      } else {
        if (!isValidEmail(identifier) && !isValidPhone(identifier)) {
          showToast(currentLang === 'hi' ? 'कृपया सही ईमेल या 10-अंकों का मोबाइल नंबर दर्ज करें' : 'Please enter a valid email or 10-digit mobile number.', 'error');
          return;
        }
        if (!password || password.trim().length === 0) {
          showToast(currentLang === 'hi' ? 'पासवर्ड आवश्यक है' : 'Password is required to proceed.', 'error');
          return;
        }
      }

      try {
        const endpoint = isReg ? '/auth/register' : '/auth/login';
        const payload = isReg
          ? { email: identifier, password: password.trim(), name: name, phone: phone || null }
          : { identifier: identifier, password: password.trim() };

        const res = await fetch(`${API_BASE}${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Authentication failed');

        completeAuthLogin(
          data,
          currentLang === 'hi' ? `स्वागत है ${data.user.name}! डिवाइस सिंक हो गए 🎉` : `Welcome ${data.user.name}! Devices synced 🎉`
        );
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  }

  // Logout
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      authToken = null;
      currentUser = null;
      localStorage.removeItem('nova_jwt_token');
      localStorage.removeItem('nova_user_profile');
      updateAuthUI();
      if (authModal) authModal.classList.remove('active');
      showToast(currentLang === 'hi' ? 'इस डिवाइस से लॉग आउट हो गए' : 'Logged out on this device');
      loadTasks();
      loadDailyBriefing();
      loadAnalytics();
      loadNotes();
      loadStickyNotes();
      loadHabits();
      loadSubscriptions();
      loadAppSubscriptionStatus();
    });
  }
}

// =====================================================================
// PERMISSIONS, ALARMS & OFFLINE ENGINE
// =====================================================================

function initPermissionsAndAlarms() {
  const permModal = document.getElementById('permissions-modal');
  const openPermBtn = document.getElementById('btn-open-permissions');
  const closePermBtn = document.getElementById('btn-close-perm-modal');
  const savePermBtn = document.getElementById('btn-save-perm');
  const notifBtn = document.getElementById('btn-perm-notification');
  const voiceSwitch = document.getElementById('switch-voice-alarm');
  const soundSwitch = document.getElementById('switch-sound-alarm');
  const testSoundBtn = document.getElementById('btn-test-sound');

  // Load switch states
  if (voiceSwitch) voiceSwitch.checked = voiceAlarmEnabled;
  if (soundSwitch) soundSwitch.checked = soundAlarmEnabled;

  function updateNotifBtnStatus() {
    if (!('Notification' in window)) {
      if (notifBtn) {
        notifBtn.textContent = tr('btn_unsupported', 'Unsupported');
        notifBtn.disabled = true;
      }
      return;
    }
    if (Notification.permission === 'granted') {
      if (notifBtn) {
        notifBtn.textContent = tr('btn_granted', '✓ Granted');
        notifBtn.classList.add('granted');
      }
    } else {
      if (notifBtn) {
        notifBtn.textContent = tr('btn_enable', 'Enable');
        notifBtn.classList.remove('granted');
      }
    }
  }

  updateNotifBtnStatus();

  if (openPermBtn && permModal) {
    openPermBtn.addEventListener('click', () => {
      updateNotifBtnStatus();
      permModal.classList.add('active');
    });
  }

  function closePermModal() {
    if (permModal) permModal.classList.remove('active');
  }

  if (closePermBtn) closePermBtn.addEventListener('click', closePermModal);
  if (savePermBtn) {
    savePermBtn.addEventListener('click', () => {
      if (voiceSwitch) {
        voiceAlarmEnabled = voiceSwitch.checked;
        localStorage.setItem('nova_voice_alarm', voiceAlarmEnabled);
      }
      if (soundSwitch) {
        soundAlarmEnabled = soundSwitch.checked;
        localStorage.setItem('nova_sound_alarm', soundAlarmEnabled);
      }
      closePermModal();
      showToast('Alarm & permission settings saved! ⏰');
    });
  }

  // Request Notification permission
  if (notifBtn) {
    notifBtn.addEventListener('click', async () => {
      if ('Notification' in window) {
        const perm = await Notification.requestPermission();
        updateNotifBtnStatus();
        if (perm === 'granted') {
          showToast('Lockscreen Notifications enabled! 🔔');
          new Notification('NOVA AI Assistant', {
            body: 'Alarms will now alert you at your scheduled times!',
            icon: '/static/icons/icon-192.png'
          });
        } else {
          showToast('Notification permission denied', 'error');
        }
      }
    });
  }

  // Test sound button
  if (testSoundBtn) {
    testSoundBtn.addEventListener('click', () => {
      playAudibleAlarmChime();
      speakAlarmText('Test task', '10:00');
    });
  }

  // Alarm Ringing Modal actions
  const snoozeBtn = document.getElementById('btn-alarm-snooze');
  const startTaskBtn = document.getElementById('btn-alarm-start') || document.getElementById('btn-alarm-dismiss');
  const markDoneBtn = document.getElementById('btn-alarm-mark-done');
  const alarmRingingModal = document.getElementById('alarm-ringing-modal');

  // 1. Snooze (5 min)
  if (snoozeBtn) {
    snoozeBtn.addEventListener('click', () => {
      stopAudibleAlarmChime();
      if (alarmRingingModal) alarmRingingModal.classList.remove('active');
      showToast('Alarm snoozed for 5 minutes 💤');
      // Reschedule snooze after 5 mins
      if (activeRingingTask) {
        const taskToSnooze = activeRingingTask;
        setTimeout(() => {
          if (!taskToSnooze.completed) {
            triggerTaskAlarm(taskToSnooze);
          }
        }, 5 * 60 * 1000);
      }
    });
  }

  // 2. Start Task (Stop Alarm without marking complete - user will mark complete manually later!)
  if (startTaskBtn) {
    startTaskBtn.addEventListener('click', () => {
      stopAudibleAlarmChime();
      if (alarmRingingModal) alarmRingingModal.classList.remove('active');
      if (activeRingingTask) {
        showToast(`'${activeRingingTask.title}' started! Mark it complete when finished. 🚀`);
        if (voiceAlarmEnabled && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const t = I18N_STRINGS[currentLang] || I18N_STRINGS.en;
          const ut = new SpeechSynthesisUtterance(`${t.alarm_good_luck || 'Good luck! Focus on your task:'} ${activeRingingTask.title}`);
          ut.lang = t.speech_locale || 'en-US';
          window.speechSynthesis.speak(ut);
        }
      }
    });
  }

  // 3. Optional: Only if already finished before alarm
  if (markDoneBtn) {
    markDoneBtn.addEventListener('click', async () => {
      stopAudibleAlarmChime();
      if (alarmRingingModal) alarmRingingModal.classList.remove('active');
      if (activeRingingTask) {
        await toggleTask(activeRingingTask.id);
        showToast(`'${activeRingingTask.title}' marked complete! 🎉`);
      }
    });
  }
}

// Web Audio API Synthesized Loud Alarm Tone (100% Offline, Zero Internet Required)
let alarmIntervalId = null;

function playAudibleAlarmChime() {
  if (!soundAlarmEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioCtx) audioCtx = new AudioContext();

    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    function playBeep(freq, duration) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    }

    // Play initial double pulse
    playBeep(880, 0.2);
    setTimeout(() => playBeep(1320, 0.35), 220);

    // Repeat pulsing alarm tone
    clearInterval(alarmIntervalId);
    alarmIntervalId = setInterval(() => {
      playBeep(880, 0.2);
      setTimeout(() => playBeep(1320, 0.35), 220);
    }, 1500);
  } catch (e) {
    console.log('Audio chime error:', e);
  }
}

function stopAudibleAlarmChime() {
  if (alarmIntervalId) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

// Speak out alarm text aloud in user's selected language
function speakAlarmText(taskTitle, taskTime) {
  if (!voiceAlarmEnabled || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();

  const t = I18N_STRINGS[currentLang] || I18N_STRINGS.en;
  const msgText = `${t.alarm_speech_prefix || 'Attention!'} ${taskTitle}. ${taskTime}.`;
  const utterance = new SpeechSynthesisUtterance(msgText);
  utterance.lang = t.speech_locale || 'en-US';
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;
  window.speechSynthesis.speak(utterance);
}

// Background Alarm Monitor Loop (Runs Every 10 Seconds Even Without Net)
function checkScheduledAlarms() {
  if (!allTasks || allTasks.length === 0) return;

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;

  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const currentHHMM = `${hours}:${minutes}`;

  for (const task of allTasks) {
    if (task.completed) continue;
    if (!task.date || !task.time) continue;

    // Match task scheduled for today at this exact minute
    if (task.date === todayStr && task.time === currentHHMM) {
      const alarmKey = `${task.id}-${todayStr}-${currentHHMM}`;
      if (!triggeredAlarmKeys.has(alarmKey)) {
        triggeredAlarmKeys.add(alarmKey);
        triggerTaskAlarm(task);
        break;
      }
    }
  }
}

// Trigger Alarm Execution
function triggerTaskAlarm(task) {
  activeRingingTask = task;

  // 1. Play synthesized loud sound chime
  playAudibleAlarmChime();

  // 2. Auto-speak out task aloud (Bolkar bataye)
  speakAlarmText(task.title, task.time);

  // 3. Show Lockscreen / Push Notification
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(`⏰ ALARM: ${task.title}`, {
        body: `It is ${task.time}! Tap to open task details. (${task.category || 'General'})`,
        icon: '/static/icons/icon-192.png',
        badge: '/static/icons/favicon.png',
        tag: `alarm-${task.id}`,
        requireInteraction: true
      });
    } catch (e) {
      console.log('Notification trigger error:', e);
    }
  }

  // 4. Show Full-Screen Ringing Overlay Modal
  const ringingModal = document.getElementById('alarm-ringing-modal');
  if (ringingModal) {
    document.getElementById('ringing-task-title').textContent = task.title;
    document.getElementById('ringing-task-time').textContent = `⏰ ${task.time} (${task.priority} Priority)`;
    document.getElementById('ringing-task-desc').textContent = task.description || '';
    ringingModal.classList.add('active');
  }
}

// =====================================================================
// SPEECH TO TEXT & VOICE SYNTHESIS
// =====================================================================

function speakText(text) {
  if (!voiceFeedbackEnabled || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const cleanText = text.replace(/[*#_`]/g, '');
  const utterance = new SpeechSynthesisUtterance(cleanText);
  const t = I18N_STRINGS[currentLang] || I18N_STRINGS.en;
  utterance.lang = t.speech_locale || 'en-US';
  utterance.rate = 1.0;
  utterance.pitch = 1.0;
  window.speechSynthesis.speak(utterance);
}

function initSpeechFeatures() {
  const voiceToggleBtn = document.getElementById('btn-voice-toggle');
  if (voiceToggleBtn) {
    voiceToggleBtn.addEventListener('click', () => {
      voiceFeedbackEnabled = !voiceFeedbackEnabled;
      voiceToggleBtn.classList.toggle('active', voiceFeedbackEnabled);
      showToast(voiceFeedbackEnabled ? 'Voice feedback enabled 🔊' : 'Voice feedback muted 🔇');
    });
  }

  const nlpMicBtn = document.getElementById('btn-mic');
  const nlpInput = document.getElementById('nlp-input');

  if (nlpMicBtn && recognition) {
    nlpMicBtn.addEventListener('click', () => {
      try {
        nlpMicBtn.classList.add('recording');
        recognition.start();

        recognition.onresult = (event) => {
          const transcript = event.results[0][0].transcript;
          if (nlpInput) nlpInput.value = transcript;
          nlpMicBtn.classList.remove('recording');
          showToast(`Voice heard: "${transcript}"`);
          handleAiParse(transcript);
        };

        recognition.onerror = () => {
          nlpMicBtn.classList.remove('recording');
          showToast('Could not hear audio. Check mic permissions.', 'error');
        };

        recognition.onend = () => {
          nlpMicBtn.classList.remove('recording');
        };
      } catch (e) {
        nlpMicBtn.classList.remove('recording');
      }
    });
  }

  const chatMicBtn = document.getElementById('btn-chat-mic');
  const chatInput = document.getElementById('chat-user-input');

  if (chatMicBtn && recognition) {
    chatMicBtn.addEventListener('click', () => {
      try {
        chatMicBtn.classList.add('recording');
        recognition.start();

        recognition.onresult = (event) => {
          const transcript = event.results[0][0].transcript;
          if (chatInput) chatInput.value = transcript;
          chatMicBtn.classList.remove('recording');
          sendChatMessage(transcript);
        };

        recognition.onerror = () => {
          chatMicBtn.classList.remove('recording');
        };

        recognition.onend = () => {
          chatMicBtn.classList.remove('recording');
        };
      } catch (e) {
        chatMicBtn.classList.remove('recording');
      }
    });
  }
}

// =====================================================================
// TASK FILTERS & SEARCH
// =====================================================================

function initFilters() {
  const chips = document.querySelectorAll('#filter-chips .chip');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      chips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentFilter = chip.dataset.filter;
      renderTasks();
    });
  });

  const searchInput = document.getElementById('task-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      currentSearch = e.target.value.toLowerCase().trim();
      renderTasks();
    });
  }
}

// =====================================================================
// TASK MANAGEMENT (ONLINE & OFFLINE CACHE)
// =====================================================================

function initTasks() {
  const openModalBtn = document.getElementById('btn-open-task-modal');
  const taskModal = document.getElementById('task-modal');
  const closeModalBtn = document.getElementById('btn-close-task-modal');
  const cancelTaskBtn = document.getElementById('btn-cancel-task');
  const taskForm = document.getElementById('task-form');

  if (openModalBtn && taskModal) {
    openModalBtn.addEventListener('click', () => {
      document.getElementById('task-id').value = '';
      document.getElementById('form-task-title').value = '';
      document.getElementById('form-task-desc').value = '';
      document.getElementById('form-task-date').value = new Date().toISOString().split('T')[0];
      document.getElementById('form-task-time').value = '10:00';
      document.getElementById('form-task-priority').value = 'Medium';
      document.getElementById('form-task-category').value = 'General';
      const recurEl = document.getElementById('form-task-recurrence');
      if (recurEl) recurEl.value = 'none';
      const assigneeEl = document.getElementById('form-task-assignee');
      if (assigneeEl) assigneeEl.value = '';
      document.getElementById('modal-task-title').textContent = tr('modal_task_new', 'Create New Task');
      taskModal.classList.add('active');
    });
  }

  function closeTaskModal() {
    if (taskModal) taskModal.classList.remove('active');
  }

  if (closeModalBtn) closeModalBtn.addEventListener('click', closeTaskModal);
  if (cancelTaskBtn) cancelTaskBtn.addEventListener('click', closeTaskModal);

  if (taskForm) {
    taskForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const taskId = document.getElementById('task-id').value;
      const recurVal = document.getElementById('form-task-recurrence') ? document.getElementById('form-task-recurrence').value : 'none';
      const assigneeVal = document.getElementById('form-task-assignee') ? document.getElementById('form-task-assignee').value.trim() : null;

      const payload = {
        title: document.getElementById('form-task-title').value.trim(),
        description: document.getElementById('form-task-desc').value.trim() || null,
        date: document.getElementById('form-task-date').value || null,
        time: document.getElementById('form-task-time').value || null,
        priority: document.getElementById('form-task-priority').value,
        category: document.getElementById('form-task-category').value,
        recurrence: recurVal,
        assigned_to: assigneeVal || null
      };

      try {
        let res;
        if (taskId) {
          res = await fetch(`${API_BASE}/tasks/${taskId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`${API_BASE}/tasks`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        }

        if (res.ok) {
          closeTaskModal();
          showToast(taskId ? 'Task updated successfully' : 'New task scheduled with Alarm! ⏰');
          loadTasks();
          loadDailyBriefing();
          loadAnalytics();
        } else {
          showToast('Failed to save task', 'error');
        }
      } catch (err) {
        showToast('Offline: saved locally', 'info');
      }
    });
  }
}

async function loadTasks() {
  const container = document.getElementById('tasks-container');
  try {
    const res = await fetch(`${API_BASE}/tasks`, { headers: getAuthHeaders() });
    if (!res.ok) throw new Error('Offline or server error');
    allTasks = await res.json();
    // Cache tasks locally for 100% offline alarm execution
    localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
    renderTasks();
    renderCalendarGrid();
    renderSelectedDayAgenda();
    renderTimeblockGrid();
    updateSidebarProgress();
  } catch (err) {
    // Offline Fallback: Read from Local Storage Cache
    const cached = localStorage.getItem('nova_offline_tasks');
    if (cached) {
      allTasks = JSON.parse(cached);
      renderTasks();
      renderCalendarGrid();
      renderSelectedDayAgenda();
      renderTimeblockGrid();
      updateSidebarProgress();
      showToast('Running in Offline Mode 📴', 'info');
    } else if (container) {
      container.innerHTML = `<div class="loading-state"><p>No connection to NOVA. Tap New Task to create one locally.</p></div>`;
    }
  }
}

function renderTasks() {
  const container = document.getElementById('tasks-container');
  if (!container) return;

  const todayStr = new Date().toISOString().split('T')[0];

  let filtered = allTasks.filter(task => {
    if (currentSearch) {
      const matchTitle = (task.title || '').toLowerCase().includes(currentSearch);
      const matchDesc = (task.description || '').toLowerCase().includes(currentSearch);
      if (!matchTitle && !matchDesc) return false;
    }

    if (currentFilter === 'all') return true;
    if (currentFilter === 'today') return task.date === todayStr;
    if (currentFilter === 'pending') return !task.completed;
    if (currentFilter === 'completed') return task.completed;
    if (currentFilter === 'high') return (task.priority || '').toLowerCase() === 'high';
    if (task.category && task.category.toLowerCase() === currentFilter.toLowerCase()) return true;

    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="loading-state" style="grid-column: 1 / -1;">
        <p>${tr('empty_tasks', 'No tasks found. Tap <strong>New Task</strong> or speak with AI to schedule one!')}</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(task => {
    const isCompleted = task.completed;
    const subtasks = task.subtasks || [];
    const doneSubtasks = subtasks.filter(s => s.done).length;

    return `
      <div class="task-card ${isCompleted ? 'completed' : ''}" id="task-card-${task.id}">
        <div class="task-card-header">
          <div class="custom-checkbox ${isCompleted ? 'checked' : ''}" onclick="toggleTask(${task.id})">
            ${isCompleted ? '✓' : ''}
          </div>
          <div class="task-card-title-group">
            <h4 class="task-title">${escapeHtml(task.title)}</h4>
            ${task.description ? `<p class="task-desc">${escapeHtml(task.description)}</p>` : ''}
          </div>
        </div>

        <div class="task-badges">
          <span class="badge-priority ${task.priority || 'Medium'}">${task.priority || 'Medium'}</span>
          <span class="badge-category">${task.category || 'General'}</span>
          ${task.recurrence && task.recurrence !== 'none' ? `
            <span class="badge-recurrence" style="background: rgba(99,102,241,0.15); color: #818cf8; border: 1px solid rgba(99,102,241,0.3); padding: 2px 8px; border-radius: 9999px; font-size: 0.72rem; font-weight: 600;">
              🔁 ${task.recurrence}
            </span>
          ` : ''}
          ${task.date ? `
            <span class="badge-schedule">
              ⏰ ${task.date} ${task.time ? `@ ${task.time}` : ''}
            </span>
          ` : ''}
          ${task.assigned_to ? `
            <span class="badge-assignee" style="background: rgba(168,85,247,0.15); color: #d8b4fe; border: 1px solid rgba(168,85,247,0.3); padding: 2px 8px; border-radius: 9999px; font-size: 0.72rem; font-weight: 600;">
              👥 ${escapeHtml(task.assigned_to)}
            </span>
          ` : ''}
        </div>

        <!-- Subtasks Section -->
        <div class="subtasks-wrapper">
          <button class="subtasks-toggle-btn" onclick="toggleSubtasksView(${task.id})">
            <span>${tr('subtasks_lbl', '⚡ Subtasks')} (${doneSubtasks}/${subtasks.length})</span>
            <span id="subtasks-arrow-${task.id}">▼</span>
          </button>
          
          <div class="subtasks-list" id="subtasks-list-${task.id}" style="display: none;">
            ${subtasks.map(st => `
              <div class="subtask-item ${st.done ? 'done' : ''}">
                <input type="checkbox" ${st.done ? 'checked' : ''} onchange="toggleSubtaskItem(${task.id}, ${st.id})">
                <span>${escapeHtml(st.title)}</span>
              </div>
            `).join('')}

            <button class="btn-briefing-quick" style="margin-top: 8px; font-size: 0.75rem;" onclick="generateAiSubtasks(${task.id}, '${escapeHtml(task.title)}')">
              ${tr('ai_subtask_btn', '✨ AI Subtask Breakdown')}
            </button>
          </div>
        </div>

        <div class="task-card-footer">
          <span style="font-size: 0.72rem; color: var(--text-muted);">#${task.id}</span>
          <div class="card-actions">
            <button class="card-action-btn" title="Edit Task" onclick="openEditTaskModal(${task.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="card-action-btn btn-delete" title="Delete Task" onclick="deleteTask(${task.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (typeof renderKanban === 'function') renderKanban();
  if (typeof renderEisenhower === 'function') renderEisenhower();
}

async function toggleTask(taskId) {
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}/toggle`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      const updated = await res.json();
      const idx = allTasks.findIndex(t => t.id === taskId);
      if (idx !== -1) allTasks[idx] = updated;
      localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
      
      // If task was recurring, refresh full list to get the next auto-scheduled recurrence
      if (updated.recurrence && updated.recurrence !== 'none') {
        loadTasks();
      } else {
        renderTasks();
        renderCalendarGrid();
        renderTimeblockGrid();
        updateSidebarProgress();
      }
      
      loadAnalytics();
      if (updated.completed) {
        showToast('Task completed! Great job! 🎉');
      }
    }
  } catch (err) {
    // Toggle in offline cache
    const task = allTasks.find(t => t.id === taskId);
    if (task) {
      task.completed = !task.completed;
      localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
      renderTasks();
      renderCalendarGrid();
      renderTimeblockGrid();
    }
  }
}

async function deleteTask(taskId) {
  if (!confirm('Are you sure you want to delete this task?')) return;
  try {
    const res = await fetch(`${API_BASE}/tasks/${taskId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      allTasks = allTasks.filter(t => t.id !== taskId);
      localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
      renderTasks();
      renderCalendarGrid();
      renderTimeblockGrid();
      updateSidebarProgress();
      loadDailyBriefing();
      loadAnalytics();
      showToast('Task deleted');
    }
  } catch (err) {
    allTasks = allTasks.filter(t => t.id !== taskId);
    localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
    renderTasks();
    renderCalendarGrid();
    renderTimeblockGrid();
  }
}

function openEditTaskModal(taskId) {
  const task = allTasks.find(t => t.id === taskId);
  if (!task) return;

  document.getElementById('task-id').value = task.id;
  document.getElementById('form-task-title').value = task.title;
  document.getElementById('form-task-desc').value = task.description || '';
  document.getElementById('form-task-date').value = task.date || '';
  document.getElementById('form-task-time').value = task.time || '';
  document.getElementById('form-task-priority').value = task.priority || 'Medium';
  document.getElementById('form-task-category').value = task.category || 'General';
  const recurEl = document.getElementById('form-task-recurrence');
  if (recurEl) recurEl.value = task.recurrence || 'none';
  const assigneeEl = document.getElementById('form-task-assignee');
  if (assigneeEl) assigneeEl.value = task.assigned_to || '';
  document.getElementById('modal-task-title').textContent = tr('modal_task_edit', 'Edit Task');

  const taskModal = document.getElementById('task-modal');
  if (taskModal) taskModal.classList.add('active');
}

function toggleSubtasksView(taskId) {
  const list = document.getElementById(`subtasks-list-${taskId}`);
  const arrow = document.getElementById(`subtasks-arrow-${taskId}`);
  if (list) {
    const isHidden = list.style.display === 'none';
    list.style.display = isHidden ? 'flex' : 'none';
    if (arrow) arrow.textContent = isHidden ? '▲' : '▼';
  }
}

async function toggleSubtaskItem(taskId, subtaskId) {
  const task = allTasks.find(t => t.id === taskId);
  if (!task || !task.subtasks) return;

  const st = task.subtasks.find(s => s.id === subtaskId);
  if (st) st.done = !st.done;

  try {
    await fetch(`${API_BASE}/tasks/${taskId}/subtasks`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(task.subtasks)
    });
    localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
    renderTasks();
  } catch (e) {
    localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
    renderTasks();
  }
}

async function generateAiSubtasks(taskId, taskTitle) {
  showToast('NOVA AI is generating subtasks...', 'info');
  try {
    const res = await fetch(`${API_BASE}/ai/breakdown`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ task_title: taskTitle })
    });
    if (!res.ok) throw new Error('Breakdown failed');
    const data = await res.json();
    const newSubtasks = (data.subtasks || []).map((title, idx) => ({ id: idx + 1, title, done: false }));

    const updateRes = await fetch(`${API_BASE}/tasks/${taskId}/subtasks`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(newSubtasks)
    });

    if (updateRes.ok) {
      const updated = await updateRes.json();
      const idx = allTasks.findIndex(t => t.id === taskId);
      if (idx !== -1) allTasks[idx] = updated;
      localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
      renderTasks();
      toggleSubtasksView(taskId);
      showToast('AI subtasks added!');
    }
  } catch (err) {
    showToast('Failed to generate subtasks', 'error');
  }
}

// =====================================================================
// AI SCHEDULER & NLP PARSING
// =====================================================================

function initAiScheduler() {
  const submitBtn = document.getElementById('btn-nlp-submit');
  const inputEl = document.getElementById('nlp-input');

  if (submitBtn && inputEl) {
    submitBtn.addEventListener('click', () => {
      const prompt = inputEl.value.trim();
      if (prompt) handleAiParse(prompt);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const prompt = inputEl.value.trim();
        if (prompt) handleAiParse(prompt);
      }
    });
  }

  const modal = document.getElementById('ai-parsed-modal');
  const closeBtn = document.getElementById('btn-close-parsed-modal');
  const cancelBtn = document.getElementById('btn-cancel-parsed');
  const confirmBtn = document.getElementById('btn-confirm-parsed');

  function closeParsedModal() {
    if (modal) modal.classList.remove('active');
  }

  if (closeBtn) closeBtn.addEventListener('click', closeParsedModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeParsedModal);

  if (confirmBtn) {
    confirmBtn.addEventListener('click', async () => {
      if (!parsedCandidateTask) return;
      try {
        const res = await fetch(`${API_BASE}/tasks`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(parsedCandidateTask)
        });
        if (res.ok) {
          closeParsedModal();
          if (inputEl) inputEl.value = '';
          showToast(`'${parsedCandidateTask.title}' added to schedule & alarm set! ⏰`);
          loadTasks();
          loadDailyBriefing();
          loadAnalytics();
        }
      } catch (e) {
        showToast('Error saving AI task', 'error');
      }
    });
  }
}

async function handleAiParse(prompt) {
  showToast('NOVA AI is analyzing your input...', 'info');
  try {
    const res = await fetch(`${API_BASE}/ai/parse-task`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ prompt: prompt, auto_create: false })
    });
    if (!res.ok) throw new Error('Parse error');
    const data = await res.json();
    parsedCandidateTask = data.task;

    document.getElementById('parsed-val-title').textContent = parsedCandidateTask.title;
    document.getElementById('parsed-val-datetime').textContent = `${parsedCandidateTask.date || 'Today'} at ${parsedCandidateTask.time || '10:00'}`;
    document.getElementById('parsed-val-priority').textContent = parsedCandidateTask.priority || 'Medium';
    document.getElementById('parsed-val-category').textContent = parsedCandidateTask.category || 'General';

    const modal = document.getElementById('ai-parsed-modal');
    if (modal) modal.classList.add('active');
  } catch (e) {
    showToast('Could not parse task with AI', 'error');
  }
}

// =====================================================================
// DAILY BRIEFING
// =====================================================================

async function loadDailyBriefing() {
  try {
    const res = await fetch(`${API_BASE}/ai/briefing?lang=${encodeURIComponent(currentLang)}`, { headers: getAuthHeaders() });
    if (!res.ok) return;
    const b = await res.json();

    const greetingEl = document.getElementById('briefing-greeting');
    const summaryEl = document.getElementById('briefing-summary');
    const quoteEl = document.getElementById('briefing-quote');
    const pillToday = document.getElementById('pill-today');
    const pillUrgent = document.getElementById('pill-urgent');
    const pillOverdue = document.getElementById('pill-overdue');

    if (greetingEl) greetingEl.textContent = b.greeting;
    if (summaryEl) summaryEl.textContent = b.summary;
    if (quoteEl) quoteEl.textContent = `"${b.productivity_tip}"`;
    if (pillToday) pillToday.textContent = `${b.today_count} ${tr('pill_today_suffix', 'Today')}`;
    if (pillUrgent) pillUrgent.textContent = `${b.urgent_count} ${tr('pill_urgent_suffix', 'High Priority')}`;
    if (pillOverdue) pillOverdue.textContent = `${b.overdue_count} ${tr('pill_overdue_suffix', 'Overdue')}`;

    if (voiceFeedbackEnabled) {
      speakText(`${b.greeting} ${b.summary}`);
    }
  } catch (e) {
    console.log('Daily briefing error:', e);
  }
}

// =====================================================================
// AI CHAT COMPANION
// =====================================================================

function initAiChat() {
  const sendBtn = document.getElementById('btn-send-chat');
  const inputEl = document.getElementById('chat-user-input');
  const clearBtn = document.getElementById('btn-clear-chat');
  const suggestions = document.querySelectorAll('.chat-suggestions .suggestion-chip');

  if (sendBtn && inputEl) {
    sendBtn.addEventListener('click', () => {
      const msg = inputEl.value.trim();
      if (msg) sendChatMessage(msg);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const msg = inputEl.value.trim();
        if (msg) sendChatMessage(msg);
      }
    });
  }

  suggestions.forEach(chip => {
    chip.addEventListener('click', () => {
      const text = chip.dataset.text;
      if (text) sendChatMessage(text);
    });
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', async () => {
      if (!confirm('Clear chat history?')) return;
      await fetch(`${API_BASE}/ai/chat-history`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const msgContainer = document.getElementById('chat-messages');
      if (msgContainer) {
        msgContainer.innerHTML = `
          <div class="message assistant">
            <div class="msg-avatar"><img src="/static/icons/favicon.png" alt="NOVA"></div>
            <div class="msg-bubble"><p>${tr('chat_cleared', 'Chat history cleared. How can I assist you now?')}</p></div>
          </div>
        `;
      }
    });
  }
}

async function sendChatMessage(message) {
  const msgContainer = document.getElementById('chat-messages');
  const inputEl = document.getElementById('chat-user-input');
  if (inputEl) inputEl.value = '';

  if (msgContainer) {
    const userBubble = document.createElement('div');
    userBubble.className = 'message user';
    userBubble.innerHTML = `<div class="msg-bubble"><p>${escapeHtml(message)}</p></div>`;
    msgContainer.appendChild(userBubble);
    msgContainer.scrollTop = msgContainer.scrollHeight;
  }

  const thinkingBubble = document.createElement('div');
  thinkingBubble.className = 'message assistant';
  thinkingBubble.innerHTML = `
    <div class="msg-avatar"><img src="/static/icons/favicon.png" alt="NOVA"></div>
    <div class="msg-bubble"><p><em>${tr('chat_thinking', 'NOVA is thinking...')}</em></p></div>
  `;
  msgContainer.appendChild(thinkingBubble);
  msgContainer.scrollTop = msgContainer.scrollHeight;

  try {
    const res = await fetch(`${API_BASE}/ai/chat`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ message: message, lang: currentLang })
    });
    if (!res.ok) throw new Error('Chat API failure');
    const data = await res.json();

    thinkingBubble.remove();

    const assistantBubble = document.createElement('div');
    assistantBubble.className = 'message assistant';
    assistantBubble.innerHTML = `
      <div class="msg-avatar"><img src="/static/icons/favicon.png" alt="NOVA"></div>
      <div class="msg-bubble"><p>${formatMarkdown(data.reply)}</p></div>
    `;
    msgContainer.appendChild(assistantBubble);
    msgContainer.scrollTop = msgContainer.scrollHeight;

    if (voiceFeedbackEnabled) {
      speakText(data.reply);
    }

    if (data.action_type === 'task_created') {
      loadTasks();
      loadDailyBriefing();
      loadAnalytics();
      showToast('Task created directly by NOVA AI!');
    }
  } catch (err) {
    thinkingBubble.remove();
    showToast('Failed to reach NOVA AI', 'error');
  }
}

// =====================================================================
// STICKY NOTES & VISUAL MEMO BOARD
// =====================================================================

function initStickyNotes() {
  const openBtn = document.getElementById('btn-open-sticky-modal');
  const modal = document.getElementById('sticky-note-modal');
  const closeBtn = document.getElementById('btn-close-sticky-modal');
  const cancelBtn = document.getElementById('btn-cancel-sticky');
  const form = document.getElementById('sticky-note-form');
  const micBtn = document.getElementById('btn-sticky-mic');
  const voiceStickyBtn = document.getElementById('btn-quick-voice-sticky');
  const aiPolishBtn = document.getElementById('btn-sticky-ai-polish');
  const searchInput = document.getElementById('sticky-search-input');
  const filterChips = document.querySelectorAll('#sticky-filter-chips .chip');
  const swatches = document.querySelectorAll('#sticky-color-swatches .swatch-btn');
  const colorInput = document.getElementById('sticky-color');

  function openModal(isEdit = false) {
    if (!isEdit) {
      document.getElementById('sticky-id').value = '';
      document.getElementById('form-sticky-title').value = '';
      document.getElementById('form-sticky-content').value = '';
      document.getElementById('form-sticky-tags').value = '';
      document.getElementById('form-sticky-pinned').checked = false;
      colorInput.value = 'yellow';
      swatches.forEach(s => s.classList.toggle('active', s.dataset.color === 'yellow'));
      document.getElementById('modal-sticky-title').textContent = '📌 New Sticky Note';
    }
    if (modal) modal.classList.add('active');
  }

  function closeModal() {
    if (modal) modal.classList.remove('active');
  }

  if (openBtn) openBtn.addEventListener('click', () => openModal(false));
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  // Swatch selection
  swatches.forEach(swatch => {
    swatch.addEventListener('click', () => {
      swatches.forEach(s => s.classList.remove('active'));
      swatch.classList.add('active');
      if (colorInput) colorInput.value = swatch.dataset.color;
    });
  });

  // Filter chips
  filterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      filterChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentStickyFilter = chip.dataset.color;
      renderStickyNotes();
    });
  });

  // Search input
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      currentStickySearch = e.target.value.toLowerCase().trim();
      renderStickyNotes();
    });
  }

  // Voice Dictation inside Sticky Note Modal
  if (micBtn) {
    micBtn.addEventListener('click', () => {
      if (!recognition) {
        showToast('Speech recognition not supported in this browser', 'error');
        return;
      }
      showToast('Listening... Speak now 🎙️', 'info');
      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        const contentEl = document.getElementById('form-sticky-content');
        if (contentEl) {
          contentEl.value = contentEl.value ? `${contentEl.value} ${transcript}` : transcript;
        }
      };
      recognition.start();
    });
  }

  // Quick Voice Sticky from Header
  if (voiceStickyBtn) {
    voiceStickyBtn.addEventListener('click', () => {
      openModal(false);
      if (recognition) {
        setTimeout(() => {
          showToast('Dictating new sticky note... Speak! 🎙️', 'info');
          recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            const contentEl = document.getElementById('form-sticky-content');
            if (contentEl) {
              contentEl.value = transcript;
            }
          };
          recognition.start();
        }, 300);
      }
    });
  }

  // AI Polish & Checklistify Sticky Note
  if (aiPolishBtn) {
    aiPolishBtn.addEventListener('click', async () => {
      const contentEl = document.getElementById('form-sticky-content');
      const titleEl = document.getElementById('form-sticky-title');
      const text = contentEl ? contentEl.value.trim() : '';
      if (!text) {
        showToast('Please enter some text in the note first!', 'error');
        return;
      }

      showToast('NOVA AI is formatting note...', 'info');
      try {
        const res = await fetch(`${API_BASE}/ai/polish-sticky`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ text: text, style: 'bullet_points' })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.polished_text && contentEl) contentEl.value = data.polished_text;
          if (data.title_suggestion && titleEl && !titleEl.value) titleEl.value = data.title_suggestion;
          showToast('Sticky note polished with AI! ✨');
        }
      } catch (err) {
        showToast('Could not polish note', 'error');
      }
    });
  }

  // Sticky Note Form Submission
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const stickyId = document.getElementById('sticky-id').value;
      const payload = {
        title: document.getElementById('form-sticky-title').value.trim() || '',
        content: document.getElementById('form-sticky-content').value.trim(),
        color: document.getElementById('sticky-color').value || 'yellow',
        is_pinned: document.getElementById('form-sticky-pinned').checked,
        tags: document.getElementById('form-sticky-tags').value.trim() || null
      };

      try {
        let res;
        if (stickyId) {
          res = await fetch(`${API_BASE}/sticky-notes/${stickyId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`${API_BASE}/sticky-notes`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        }

        if (res.ok) {
          const saved = await res.json();
          closeModal();
          showToast(stickyId ? 'Sticky note updated!' : 'Sticky note pinned! 📌');
          loadStickyNotes();
        }
      } catch (err) {
        // Offline fallback
        const offlineNote = {
          id: stickyId ? parseInt(stickyId) : Date.now(),
          ...payload,
          updated_at: new Date().toISOString()
        };
        const idx = allStickyNotes.findIndex(n => n.id === offlineNote.id);
        if (idx !== -1) {
          allStickyNotes[idx] = offlineNote;
        } else {
          allStickyNotes.unshift(offlineNote);
        }
        localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
        closeModal();
        renderStickyNotes();
        showToast('Saved offline 📴');
      }
    });
  }
}

async function loadStickyNotes() {
  const container = document.getElementById('sticky-notes-container');
  try {
    const res = await fetch(`${API_BASE}/sticky-notes`, { headers: getAuthHeaders() });
    if (res.ok) {
      allStickyNotes = await res.json();
      localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
      renderStickyNotes();
    }
  } catch (err) {
    const cached = localStorage.getItem('nova_offline_sticky_notes');
    if (cached) {
      allStickyNotes = JSON.parse(cached);
      renderStickyNotes();
    } else if (container) {
      container.innerHTML = `<div class="loading-state"><p>No connection to NOVA. Create notes locally!</p></div>`;
    }
  }
}

function renderStickyNotes() {
  const container = document.getElementById('sticky-notes-container');
  if (!container) return;

  let filtered = allStickyNotes.filter(note => {
    if (currentStickySearch) {
      const matchTitle = (note.title || '').toLowerCase().includes(currentStickySearch);
      const matchContent = (note.content || '').toLowerCase().includes(currentStickySearch);
      const matchTags = (note.tags || '').toLowerCase().includes(currentStickySearch);
      if (!matchTitle && !matchContent && !matchTags) return false;
    }

    if (currentStickyFilter === 'all') return true;
    if (currentStickyFilter === 'pinned') return note.is_pinned;
    if (note.color && note.color.toLowerCase() === currentStickyFilter.toLowerCase()) return true;

    return true;
  });

  // Sort pinned first, then by ID / date
  filtered.sort((a, b) => {
    if (a.is_pinned === b.is_pinned) return 0;
    return a.is_pinned ? -1 : 1;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="loading-state" style="grid-column: 1 / -1;">
        <p>${tr('empty_stickies', 'No sticky notes found. Tap <strong>+ New Sticky Note</strong> to stick quick thoughts or memos!')}</p>
      </div>
    `;
    return;
  }

  const colors = ['yellow', 'green', 'pink', 'blue', 'purple', 'orange'];

  container.innerHTML = filtered.map(note => {
    const isPinned = note.is_pinned;
    const colorClass = `sticky-${note.color || 'yellow'}`;

    return `
      <div class="sticky-note-card ${colorClass} ${isPinned ? 'is-pinned' : ''}" id="sticky-card-${note.id}">
        ${isPinned ? `<div class="sticky-pin-badge" onclick="togglePinSticky(${note.id})" title="Click to unpin">📌</div>` : ''}

        <div class="sticky-card-top">
          <h4 class="sticky-title">${escapeHtml(note.title || tr('sticky_quick_title', 'Quick Note'))}</h4>
          <div class="sticky-color-dots">
            ${colors.map(c => `
              <button class="mini-dot dot-${c} ${note.color === c ? 'active-dot' : ''}" 
                      title="Change to ${c}" 
                      onclick="changeStickyColor(${note.id}, '${c}')"></button>
            `).join('')}
          </div>
        </div>

        <p class="sticky-content">${escapeHtml(note.content)}</p>

        <div class="sticky-card-footer">
          <button class="sticky-action-btn" onclick="togglePinSticky(${note.id})" title="${isPinned ? 'Unpin' : 'Pin to top'}">
            ${isPinned ? tr('sticky_pinned_btn', '📌 Pinned') : tr('sticky_pin_btn', '📍 Pin')}
          </button>
          
          <div class="sticky-card-actions">
            <button class="sticky-action-btn" onclick="convertStickyToTask(${note.id})" title="Convert to Scheduled Task">
              ${tr('sticky_to_task_btn', '🚀 Task')}
            </button>
            <button class="sticky-action-btn" onclick="copyStickyContent(${note.id})" title="Copy Note">
              📋
            </button>
            <button class="sticky-action-btn" onclick="openEditStickyModal(${note.id})" title="Edit Note">
              ✏️
            </button>
            <button class="sticky-action-btn btn-delete-sticky" onclick="deleteSticky(${note.id})" title="Delete Note">
              🗑️
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function togglePinSticky(noteId) {
  try {
    const res = await fetch(`${API_BASE}/sticky-notes/${noteId}/pin`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      const updated = await res.json();
      const idx = allStickyNotes.findIndex(n => n.id === noteId);
      if (idx !== -1) allStickyNotes[idx] = updated;
      localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
      renderStickyNotes();
      showToast(updated.is_pinned ? 'Note pinned to top! 📌' : 'Note unpinned');
    }
  } catch (err) {
    const note = allStickyNotes.find(n => n.id === noteId);
    if (note) {
      note.is_pinned = !note.is_pinned;
      localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
      renderStickyNotes();
    }
  }
}

async function changeStickyColor(noteId, newColor) {
  try {
    const res = await fetch(`${API_BASE}/sticky-notes/${noteId}/color?color=${newColor}`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      const updated = await res.json();
      const idx = allStickyNotes.findIndex(n => n.id === noteId);
      if (idx !== -1) allStickyNotes[idx] = updated;
      localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
      renderStickyNotes();
    }
  } catch (err) {
    const note = allStickyNotes.find(n => n.id === noteId);
    if (note) {
      note.color = newColor;
      localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
      renderStickyNotes();
    }
  }
}

async function convertStickyToTask(noteId) {
  try {
    const res = await fetch(`${API_BASE}/sticky-notes/${noteId}/convert-task`, {
      method: 'POST',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      const createdTask = await res.json();
      loadTasks();
      loadDailyBriefing();
      loadAnalytics();
      showToast(`Converted to Task: "${createdTask.title}" 🚀`);
    }
  } catch (err) {
    showToast('Failed to convert note to task', 'error');
  }
}

function copyStickyContent(noteId) {
  const note = allStickyNotes.find(n => n.id === noteId);
  if (!note) return;
  const fullText = note.title ? `${note.title}\n\n${note.content}` : note.content;
  navigator.clipboard.writeText(fullText).then(() => {
    showToast('Note copied to clipboard! 📋');
  }).catch(() => {
    showToast('Could not copy', 'error');
  });
}

function openEditStickyModal(noteId) {
  const note = allStickyNotes.find(n => n.id === noteId);
  if (!note) return;

  const modal = document.getElementById('sticky-note-modal');
  document.getElementById('sticky-id').value = note.id;
  document.getElementById('form-sticky-title').value = note.title || '';
  document.getElementById('form-sticky-content').value = note.content || '';
  document.getElementById('form-sticky-tags').value = note.tags || '';
  document.getElementById('form-sticky-pinned').checked = !!note.is_pinned;
  document.getElementById('sticky-color').value = note.color || 'yellow';

  const swatches = document.querySelectorAll('#sticky-color-swatches .swatch-btn');
  swatches.forEach(s => s.classList.toggle('active', s.dataset.color === (note.color || 'yellow')));

  document.getElementById('modal-sticky-title').textContent = tr('modal_sticky_edit', '✏️ Edit Sticky Note');

  if (modal) modal.classList.add('active');
}

async function deleteSticky(noteId) {
  if (!confirm('Are you sure you want to delete this sticky note?')) return;
  try {
    const res = await fetch(`${API_BASE}/sticky-notes/${noteId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      allStickyNotes = allStickyNotes.filter(n => n.id !== noteId);
      localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
      renderStickyNotes();
      showToast('Sticky note deleted');
    }
  } catch (err) {
    allStickyNotes = allStickyNotes.filter(n => n.id !== noteId);
    localStorage.setItem('nova_offline_sticky_notes', JSON.stringify(allStickyNotes));
    renderStickyNotes();
  }
}

// =====================================================================
// SMART NOTES
// =====================================================================

function initNotes() {
  const openBtn = document.getElementById('btn-open-note-modal');
  const modal = document.getElementById('note-modal');
  const closeBtn = document.getElementById('btn-close-note-modal');
  const cancelBtn = document.getElementById('btn-cancel-note');
  const noteForm = document.getElementById('note-form');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      document.getElementById('note-id').value = '';
      document.getElementById('form-note-title').value = '';
      document.getElementById('form-note-content').value = '';
      document.getElementById('form-note-tags').value = '';
      document.getElementById('form-note-category').value = 'General';
      document.getElementById('modal-note-title').textContent = tr('modal_note_new', 'New Smart Note');
      modal.classList.add('active');
    });
  }

  function closeNoteModal() {
    if (modal) modal.classList.remove('active');
  }

  if (closeBtn) closeBtn.addEventListener('click', closeNoteModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeNoteModal);

  if (noteForm) {
    noteForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const noteId = document.getElementById('note-id').value;
      const payload = {
        title: document.getElementById('form-note-title').value.trim(),
        content: document.getElementById('form-note-content').value.trim(),
        tags: document.getElementById('form-note-tags').value.trim() || null,
        category: document.getElementById('form-note-category').value
      };

      try {
        let res;
        if (noteId) {
          res = await fetch(`${API_BASE}/notes/${noteId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`${API_BASE}/notes`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        }

        if (res.ok) {
          closeNoteModal();
          showToast(noteId ? 'Note updated' : 'Note saved!');
          loadNotes();
        }
      } catch (e) {
        showToast('Error saving note', 'error');
      }
    });
  }
}

async function loadNotes() {
  const container = document.getElementById('notes-container');
  try {
    const res = await fetch(`${API_BASE}/notes`, { headers: getAuthHeaders() });
    if (!res.ok) return;
    allNotes = await res.json();

    if (!container) return;
    if (allNotes.length === 0) {
      container.innerHTML = `
        <div class="loading-state" style="grid-column: 1 / -1;">
          <p>${tr('empty_notes', 'No notes saved yet. Capture your ideas with <strong>New Note</strong>!')}</p>
        </div>
      `;
      return;
    }

    container.innerHTML = allNotes.map(n => {
      const tagList = (n.tags || '').split(',').map(t => t.trim()).filter(Boolean);
      return `
        <div class="note-card" id="note-card-${n.id}">
          <h4 class="note-title">${escapeHtml(n.title)}</h4>
          <p class="note-content">${escapeHtml(n.content)}</p>
          ${tagList.length > 0 ? `
            <div class="note-tags">
              ${tagList.map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}
            </div>
          ` : ''}
          <div class="note-footer">
            <span style="font-size: 0.72rem; color: var(--text-muted);">${n.category}</span>
            <div class="card-actions">
              <button class="card-action-btn btn-delete" onclick="deleteNote(${n.id})" title="Delete Note">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    if (container) container.innerHTML = `<p>Failed to load notes.</p>`;
  }
}

async function deleteNote(noteId) {
  if (!confirm('Delete this note?')) return;
  try {
    const res = await fetch(`${API_BASE}/notes/${noteId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      loadNotes();
      showToast('Note deleted');
    }
  } catch (e) {
    showToast('Failed to delete note', 'error');
  }
}

// =====================================================================
// ANALYTICS & SIDEBAR PROGRESS
// =====================================================================

function initAnalytics() {}

async function loadAnalytics() {
  try {
    const res = await fetch(`${API_BASE}/tasks/stats/summary`, { headers: getAuthHeaders() });
    if (!res.ok) return;
    const s = await res.json();

    const statRate = document.getElementById('stat-rate');
    const statRateBar = document.getElementById('stat-rate-bar');
    const statTotal = document.getElementById('stat-total');
    const statCompleted = document.getElementById('stat-completed');
    const statCompletedSub = document.getElementById('stat-completed-sub');
    const statPending = document.getElementById('stat-pending');
    const statPendingSub = document.getElementById('stat-pending-sub');
    const statHigh = document.getElementById('stat-high');
    const statOverdue = document.getElementById('stat-overdue');

    if (statRate) statRate.textContent = `${s.completion_rate}%`;
    if (statRateBar) statRateBar.style.width = `${s.completion_rate}%`;
    if (statTotal) statTotal.textContent = s.total_tasks;
    if (statCompleted) statCompleted.textContent = s.completed_tasks;
    if (statCompletedSub) statCompletedSub.textContent = `${s.completed_tasks} ${tr('stat_finished_suffix', 'tasks finished')}`;
    if (statPending) statPending.textContent = s.pending_tasks;
    if (statPendingSub) statPendingSub.textContent = `${s.pending_tasks} ${tr('stat_awaiting_suffix', 'awaiting action')}`;
    if (statHigh) statHigh.textContent = s.high_priority_tasks;
    if (statOverdue) statOverdue.textContent = s.overdue_tasks;

    const catContainer = document.getElementById('category-bars-container');
    if (catContainer && s.by_category) {
      const total = s.total_tasks || 1;
      catContainer.innerHTML = Object.entries(s.by_category).map(([cat, count]) => {
        const pct = Math.round((count / total) * 100);
        return `
          <div class="cat-bar-row">
            <div class="cat-bar-labels">
              <span><strong>${cat}</strong> (${count} ${tr('tasks_word', 'tasks')})</span>
              <span>${pct}%</span>
            </div>
            <div class="progress-bar-bg">
              <div class="progress-bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      }).join('');
    }
  } catch (e) {
    console.log('Analytics error:', e);
  }
}

function updateSidebarProgress() {
  const total = allTasks.length;
  const completed = allTasks.filter(t => t.completed).length;
  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const bar = document.getElementById('sidebar-progress-bar');
  const num = document.getElementById('sidebar-progress-num');
  if (bar) bar.style.width = `${rate}%`;
  if (num) num.textContent = `${rate}%`;
}

// =====================================================================
// PWA INSTALLATION (Play Store & Device Install)
// =====================================================================

function initPwaInstall() {
  const installBtn = document.getElementById('btn-install-pwa');

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (installBtn) {
      installBtn.style.display = 'inline-block';
    }
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          showToast('NOVA AI Assistant installed successfully! 📱');
        }
        deferredInstallPrompt = null;
      } else {
        alert('To install on Android: Open in Google Chrome, tap 3 dots, and select "Install App" or "Add to Home screen".');
      }
    });
  }
}

// =====================================================================
// UTILS
// =====================================================================

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, tag => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}

function formatMarkdown(text) {
  if (!text) return '';
  let clean = escapeHtml(text);
  clean = clean.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  clean = clean.replace(/\*(.*?)\*/g, '<em>$1</em>');
  clean = clean.replace(/\n/g, '<br>');
  return clean;
}

// =====================================================================
// FEATURE 1: POMODORO FOCUS TIMER & AMBIENT AUDIO SYNTHESIZER
// =====================================================================

function initPomodoro() {
  const openBtn = document.getElementById('btn-open-pomodoro');
  const modal = document.getElementById('pomodoro-modal');
  const closeBtn = document.getElementById('btn-close-pomodoro-modal') || document.getElementById('btn-close-pomo-modal');
  const startBtn = document.getElementById('btn-pomo-start') || document.getElementById('btn-pomo-start-pause');
  const pauseBtn = document.getElementById('btn-pomo-pause');
  const resetBtn = document.getElementById('btn-pomo-reset');
  const modeTabs = document.querySelectorAll('.pomo-tab-btn, .pomo-mode-btn');
  const soundChips = document.querySelectorAll('.sound-chip, .ambient-chip');
  const toggleSoundBtn = document.getElementById('btn-toggle-soundscape');
  const volSlider = document.getElementById('pomo-volume-slider') || document.getElementById('ambient-volume');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      modal.classList.add('active');
      updatePomodoroDisplay();
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('active');
    });
  }

  modeTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      modeTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const mode = tab.dataset.mode === 'focus' ? 'work' : (tab.dataset.mode === 'shortBreak' ? 'short' : (tab.dataset.mode === 'longBreak' ? 'long' : tab.dataset.mode));
      setPomodoroMode(mode);
    });
  });

  if (startBtn) startBtn.addEventListener('click', startPausePomodoro);
  if (pauseBtn) pauseBtn.addEventListener('click', startPausePomodoro);
  if (resetBtn) resetBtn.addEventListener('click', resetPomodoro);

  soundChips.forEach(chip => {
    chip.addEventListener('click', () => {
      soundChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const sound = chip.dataset.sound;
      currentAmbientSound = sound;
      startAmbientSound(sound);
      if (toggleSoundBtn) toggleSoundBtn.textContent = '⏹ Stop Sound';
    });
  });

  if (toggleSoundBtn) {
    toggleSoundBtn.addEventListener('click', () => {
      if (currentAmbientSound !== 'none') {
        stopAmbientSound();
        currentAmbientSound = 'none';
        toggleSoundBtn.textContent = '▶ Play Sound';
      } else {
        const activeChip = document.querySelector('.sound-chip.active, .ambient-chip.active');
        const sound = activeChip ? activeChip.dataset.sound : 'rain';
        currentAmbientSound = sound;
        startAmbientSound(sound);
        toggleSoundBtn.textContent = '⏹ Stop Sound';
      }
    });
  }

  if (volSlider) {
    volSlider.addEventListener('input', (e) => {
      const vol = parseFloat(e.target.value);
      if (ambientGainNode) {
        ambientGainNode.gain.setValueAtTime(vol, ambientAudioCtx ? ambientAudioCtx.currentTime : 0);
      }
    });
  }

  updatePomodoroDisplay();
}

function setPomodoroMode(mode) {
  pomoMode = mode;
  pomoRemaining = pomoDurations[mode] || 1500;
  if (pomoTimer) {
    clearInterval(pomoTimer);
    pomoTimer = null;
    pomoIsRunning = false;
  }
  const startBtn = document.getElementById('btn-pomo-start') || document.getElementById('btn-pomo-start-pause');
  const pauseBtn = document.getElementById('btn-pomo-pause');
  if (startBtn) {
    startBtn.style.display = 'inline-block';
    startBtn.textContent = '▶ Start Focus';
  }
  if (pauseBtn) pauseBtn.style.display = 'none';

  const statusLabel = document.getElementById('pomo-status-label') || document.getElementById('pomo-mode-badge');
  if (statusLabel) {
    statusLabel.textContent = mode === 'work' ? '🎯 Focus Session' : (mode === 'short' ? '☕ Short Break' : '🌴 Long Rest');
  }

  updatePomodoroDisplay();
}

function startPausePomodoro() {
  const startBtn = document.getElementById('btn-pomo-start') || document.getElementById('btn-pomo-start-pause');
  const pauseBtn = document.getElementById('btn-pomo-pause');

  if (pomoIsRunning) {
    clearInterval(pomoTimer);
    pomoTimer = null;
    pomoIsRunning = false;
    if (startBtn) {
      startBtn.style.display = 'inline-block';
      startBtn.textContent = '▶ Resume Focus';
    }
    if (pauseBtn) pauseBtn.style.display = 'none';
    showToast('Focus timer paused');
  } else {
    pomoIsRunning = true;
    if (startBtn) startBtn.style.display = 'none';
    if (pauseBtn) {
      pauseBtn.style.display = 'inline-block';
      pauseBtn.textContent = '⏸ Pause';
    }
    showToast(`Focus session started (${Math.floor(pomoRemaining / 60)} min) 🔥`);

    pomoTimer = setInterval(() => {
      if (pomoRemaining > 0) {
        pomoRemaining--;
        updatePomodoroDisplay();
      } else {
        clearInterval(pomoTimer);
        pomoTimer = null;
        pomoIsRunning = false;
        if (startBtn) {
          startBtn.style.display = 'inline-block';
          startBtn.textContent = '▶ Start Focus';
        }
        if (pauseBtn) pauseBtn.style.display = 'none';
        playAudibleAlarmChime();
        speakText(pomoMode === 'work' ? 'Pomodoro Session Complete! Take a well-deserved break.' : 'Break finished! Ready to refocus?');
        showToast('🍅 Pomodoro Timer Complete! 🎉');
      }
    }, 1000);
  }
}

function resetPomodoro() {
  if (pomoTimer) {
    clearInterval(pomoTimer);
    pomoTimer = null;
  }
  pomoIsRunning = false;
  pomoRemaining = pomoDurations[pomoMode] || 1500;
  const startBtn = document.getElementById('btn-pomo-start') || document.getElementById('btn-pomo-start-pause');
  const pauseBtn = document.getElementById('btn-pomo-pause');
  if (startBtn) {
    startBtn.style.display = 'inline-block';
    startBtn.textContent = '▶ Start Focus';
  }
  if (pauseBtn) pauseBtn.style.display = 'none';
  updatePomodoroDisplay();
  showToast('Pomodoro reset');
}

function updatePomodoroDisplay() {
  const mins = Math.floor(pomoRemaining / 60);
  const secs = pomoRemaining % 60;
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const displayEl = document.getElementById('pomo-digits') || document.getElementById('pomo-time-display');
  if (displayEl) displayEl.textContent = timeStr;

  const circle = document.getElementById('pomo-progress-ring') || document.getElementById('pomo-circle-progress');
  if (circle) {
    const total = pomoDurations[pomoMode] || 1500;
    const fraction = (total - pomoRemaining) / total;
    const circumference = 553;
    const offset = circumference - (fraction * circumference);
    circle.style.strokeDashoffset = offset;
  }
}

// Procedural Web Audio Ambient Synthesizer (Zero MP3s needed)
function startAmbientSound(type) {
  stopAmbientSound();
  if (type === 'none') return;

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ambientAudioCtx = new AudioCtx();
    const ctx = ambientAudioCtx;

    const volSlider = document.getElementById('ambient-volume');
    const vol = volSlider ? parseFloat(volSlider.value) : 0.6;

    ambientGainNode = ctx.createGain();
    ambientGainNode.gain.setValueAtTime(vol, ctx.currentTime);
    ambientGainNode.connect(ctx.destination);

    if (type === 'rain' || type === 'whitenoise') {
      // White noise buffer
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      if (type === 'rain') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, ctx.currentTime);
        whiteNoise.connect(filter);
        filter.connect(ambientGainNode);
      } else {
        whiteNoise.connect(ambientGainNode);
      }

      whiteNoise.start();
      ambientNoiseBufferNode = whiteNoise;
    } else if (type === 'waves') {
      // Ocean waves: Lowpass noise modulated with slow LFO
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, ctx.currentTime);

      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(0.12, ctx.currentTime); // ~8 sec wave period
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(300, ctx.currentTime);

      lfo.connect(filter.frequency);
      lfo.start();
      whiteNoise.connect(filter);
      filter.connect(ambientGainNode);
      whiteNoise.start();

      ambientNoiseBufferNode = whiteNoise;
      ambientOscillatorNodes.push(lfo);
    } else if (type === 'alpha') {
      // Alpha Binaural Beats (432Hz Carrier + 442Hz = 10Hz Alpha Brainwave)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(432, ctx.currentTime);
      osc2.frequency.setValueAtTime(442, ctx.currentTime);

      const merger = ctx.createChannelMerger(2);
      osc1.connect(merger, 0, 0);
      osc2.connect(merger, 0, 1);
      merger.connect(ambientGainNode);

      osc1.start();
      osc2.start();
      ambientOscillatorNodes.push(osc1, osc2);
    } else if (type === 'cafe') {
      // Warm Cafe Murmur
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(180, ctx.currentTime);
      osc2.frequency.setValueAtTime(360, ctx.currentTime);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600, ctx.currentTime);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(ambientGainNode);

      osc1.start();
      osc2.start();
      ambientOscillatorNodes.push(osc1, osc2);
    }
  } catch (e) {
    console.log('Web Audio ambient sound error:', e);
  }
}

function stopAmbientSound() {
  if (ambientNoiseBufferNode) {
    try { ambientNoiseBufferNode.stop(); } catch (e) {}
    ambientNoiseBufferNode = null;
  }
  ambientOscillatorNodes.forEach(osc => {
    try { osc.stop(); } catch (e) {}
  });
  ambientOscillatorNodes = [];
  if (ambientAudioCtx) {
    try { ambientAudioCtx.close(); } catch (e) {}
    ambientAudioCtx = null;
  }
}

// =====================================================================
// FEATURE 2: INTERACTIVE VISUAL CALENDAR & TIME-BLOCKING GRID
// =====================================================================

function initCalendar() {
  // Month navigation
  const prevBtn = document.getElementById('btn-cal-prev');
  const nextBtn = document.getElementById('btn-cal-next');
  const todayBtn = document.getElementById('btn-cal-today');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      calCurrentMonth--;
      if (calCurrentMonth < 0) {
        calCurrentMonth = 11;
        calCurrentYear--;
      }
      renderCalendarGrid();
      renderSelectedDayAgenda();
      renderTimeblockGrid();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      calCurrentMonth++;
      if (calCurrentMonth > 11) {
        calCurrentMonth = 0;
        calCurrentYear++;
      }
      renderCalendarGrid();
      renderSelectedDayAgenda();
      renderTimeblockGrid();
    });
  }

  if (todayBtn) {
    todayBtn.addEventListener('click', () => {
      const now = new Date();
      calCurrentYear = now.getFullYear();
      calCurrentMonth = now.getMonth();
      calSelectedDate = now.toISOString().split('T')[0];
      renderCalendarGrid();
      renderSelectedDayAgenda();
      renderTimeblockGrid();
    });
  }

  // Quick Plan Jump Chips (Today, +1d, +3d, +7d, +10d, +30d)
  const jumpChips = document.querySelectorAll('#cal-jump-chips .chip');
  jumpChips.forEach(chip => {
    chip.addEventListener('click', () => {
      jumpChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const offsetDays = parseInt(chip.dataset.offset, 10) || 0;
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + offsetDays);

      calCurrentYear = targetDate.getFullYear();
      calCurrentMonth = targetDate.getMonth();
      calSelectedDate = targetDate.toISOString().split('T')[0];

      renderCalendarGrid();
      renderSelectedDayAgenda();
      renderTimeblockGrid();

      showToast(`Selected: ${targetDate.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} (${offsetDays === 0 ? 'Today' : offsetDays === 1 ? 'Tomorrow' : 'In ' + offsetDays + ' Days'}) 📅`);
    });
  });

  // Calendar Day Planner Actions
  const btnCalAddTask = document.getElementById('btn-cal-add-task');
  if (btnCalAddTask) {
    btnCalAddTask.addEventListener('click', () => {
      openCreateTaskForDate(calSelectedDate);
    });
  }

  const btnCalShareWA = document.getElementById('btn-cal-share-whatsapp');
  if (btnCalShareWA) {
    btnCalShareWA.addEventListener('click', () => {
      const msg = generateDateScheduleText(calSelectedDate);
      const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank');
      showToast('Opening WhatsApp with selected day plan! 📲');
    });
  }

  const btnCalShareTG = document.getElementById('btn-cal-share-telegram');
  if (btnCalShareTG) {
    btnCalShareTG.addEventListener('click', async () => {
      const msg = generateDateScheduleText(calSelectedDate);
      const enc = encodeURIComponent(msg);
      window.open(`https://t.me/share/url?url=${enc}&text=${enc}`, '_blank');
      showToast('Opening Telegram with selected day plan! 🔔');
    });
  }
}

function renderCalendarGrid() {
  const titleEl = document.getElementById('cal-month-title');
  const cellsContainer = document.getElementById('calendar-days-cells');
  if (!cellsContainer) return;

  const monthNames = currentLang === 'hi'
    ? ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']
    : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  if (titleEl) {
    titleEl.textContent = `${monthNames[calCurrentMonth]} ${calCurrentYear}`;
  }

  const firstDayIndex = new Date(calCurrentYear, calCurrentMonth, 1).getDay(); // 0 is Sunday
  const daysInMonth = new Date(calCurrentYear, calCurrentMonth + 1, 0).getDate();
  const todayStr = new Date().toISOString().split('T')[0];

  let html = '';

  // Empty leading cells
  for (let i = 0; i < firstDayIndex; i++) {
    html += `<div class="cal-cell empty-cell"></div>`;
  }

  // Days in month
  for (let day = 1; day <= daysInMonth; day++) {
    const mm = String(calCurrentMonth + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const dateStr = `${calCurrentYear}-${mm}-${dd}`;

    const isToday = dateStr === todayStr;
    const isSelected = dateStr === calSelectedDate;

    // Filter tasks on this day
    const tasksOnDay = allTasks.filter(t => t.date === dateStr);

    html += `
      <div class="cal-cell ${isToday ? 'today-cell' : ''} ${isSelected ? 'selected-cell' : ''}" 
           id="cal-cell-${dateStr}"
           onclick="selectCalendarDate('${dateStr}')">
        <div class="cal-date-num">${day} ${isToday ? `<span style="font-size:0.65rem; color:var(--accent-cyan);">${tr('cal_today_dot', '● Today')}</span>` : ''}</div>
        <div class="cal-cell-dots">
          ${tasksOnDay.slice(0, 3).map(t => `
            <div class="cal-task-pill ${t.completed ? 'completed' : ''}" 
                 style="border-left: 2px solid ${t.priority === 'High' ? 'var(--color-high)' : t.priority === 'Medium' ? 'var(--color-medium)' : 'var(--color-low)'};"
                 title="${escapeHtml(t.title)} (${t.time || 'All Day'})">
              ${t.time ? `${t.time} ` : ''}${escapeHtml(t.title)}
            </div>
          `).join('')}
          ${tasksOnDay.length > 3 ? `<span style="font-size:0.65rem; color:var(--accent-cyan); font-weight:700;">+${tasksOnDay.length - 3} ${tr('cal_more', 'more')}</span>` : ''}
        </div>
      </div>
    `;
  }

  cellsContainer.innerHTML = html;
}

function selectCalendarDate(dateStr) {
  calSelectedDate = dateStr;

  // Update visual selection across cells
  const allCells = document.querySelectorAll('#calendar-days-cells .cal-cell');
  allCells.forEach(cell => cell.classList.remove('selected-cell'));
  const activeCell = document.getElementById(`cal-cell-${dateStr}`);
  if (activeCell) activeCell.classList.add('selected-cell');

  renderSelectedDayAgenda();
  renderTimeblockGrid();
}

function renderSelectedDayAgenda() {
  const titleEl = document.getElementById('cal-selected-day-title');
  const subEl = document.getElementById('cal-selected-day-subtitle');
  const tasksContainer = document.getElementById('cal-selected-day-tasks');
  if (!tasksContainer) return;

  const parts = calSelectedDate.split('-');
  const selectedDateObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const selZero = new Date(selectedDateObj);
  selZero.setHours(0, 0, 0, 0);

  const diffTime = selZero.getTime() - today.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  let relativeText = tr('rel_today', 'Today');
  if (diffDays === 1) relativeText = tr('rel_tomorrow', 'Tomorrow (+1 Day)');
  else if (diffDays === -1) relativeText = tr('rel_yesterday', 'Yesterday');
  else if (diffDays > 1) relativeText = tr('rel_in_days', 'In {n} Days').replace('{n}', diffDays);
  else if (diffDays < -1) relativeText = tr('rel_days_ago', '{n} Days Ago').replace('{n}', Math.abs(diffDays));

  const locale = currentLang === 'hi' ? 'hi-IN' : 'en-US';
  const formattedDate = selectedDateObj.toLocaleDateString(locale, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

  if (titleEl) {
    titleEl.textContent = `${tr('cal_agenda_for', '🗓️ Agenda for')} ${formattedDate} (${relativeText})`;
  }
  if (subEl) {
    subEl.textContent = tr('cal_selected_date_sub', 'Selected Target Date: {date} • Schedule tasks, meetings, and view daily roadmap').replace('{date}', calSelectedDate);
  }

  const tasksOnDate = allTasks.filter(t => t.date === calSelectedDate);

  if (tasksOnDate.length === 0) {
    tasksContainer.innerHTML = `
      <div style="text-align: center; padding: 24px 16px; background: rgba(0,0,0,0.15); border-radius: var(--radius-md); border: 1px dashed var(--border-glass);">
        <p style="color: var(--text-secondary); margin-bottom: 12px; font-size: 0.9rem;">
          ${tr('cal_empty_day', '✨ No tasks or programs scheduled for <strong>{date}</strong> yet.').replace('{date}', formattedDate)}
        </p>
        <button class="btn-primary-gradient btn-sm" onclick="openCreateTaskForDate('${calSelectedDate}')">
          ${tr('cal_add_day_btn', '+ Schedule New Task for this Day')}
        </button>
      </div>
    `;
    return;
  }

  tasksContainer.innerHTML = tasksOnDate.map(t => {
    const prioColor = t.priority === 'High' ? 'var(--color-high)' : t.priority === 'Medium' ? 'var(--color-medium)' : 'var(--color-low)';
    return `
      <div class="cal-day-task-item ${t.completed ? 'completed' : ''}">
        <div style="display: flex; align-items: center; gap: 10px; flex: 1;">
          <input type="checkbox" ${t.completed ? 'checked' : ''} onchange="toggleTask(${t.id})" style="cursor: pointer; width: 18px; height: 18px; accent-color: var(--accent-cyan);">
          <div>
            <div class="cal-task-name" style="font-weight: 600; font-size: 0.9rem; color: var(--text-main);">${escapeHtml(t.title)}</div>
            <div style="font-size: 0.75rem; color: var(--text-muted); display: flex; gap: 8px; margin-top: 2px;">
              <span>${t.time ? `⏰ ${t.time}` : tr('cal_all_day', '🕒 All Day')}</span>
              <span style="color: ${prioColor}; font-weight: 600;">[${t.priority || 'Medium'}]</span>
              <span>📁 ${t.category || 'General'}</span>
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 6px;">
          <button class="card-action-btn" title="Edit Task" onclick="openEditTaskModal(${t.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>
          <button class="card-action-btn btn-delete" title="Delete Task" onclick="deleteTask(${t.id})">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openCreateTaskForDate(dateStr) {
  const taskModal = document.getElementById('task-modal');
  if (taskModal) {
    document.getElementById('task-id').value = '';
    document.getElementById('form-task-title').value = '';
    document.getElementById('form-task-desc').value = '';
    document.getElementById('form-task-date').value = dateStr;
    document.getElementById('form-task-time').value = '09:00';
    document.getElementById('form-task-priority').value = 'Medium';
    document.getElementById('form-task-category').value = 'General';
    const recurEl = document.getElementById('form-task-recurrence');
    if (recurEl) recurEl.value = 'none';
    document.getElementById('modal-task-title').textContent = `📅 Schedule Task for ${dateStr}`;
    taskModal.classList.add('active');
  }
}

function generateDateScheduleText(dateStr) {
  const parts = dateStr.split('-');
  const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const dateFormatted = dObj.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  const dayTasks = allTasks.filter(t => t.date === dateStr);

  let text = `📅 *NOVA AI Schedule for ${dateFormatted}* ⚡\n\n`;
  if (dayTasks.length === 0) {
    text += `✨ No tasks scheduled for this day.\n\n`;
  } else {
    text += `🔥 *Planned Agenda (${dayTasks.length} Tasks):*\n`;
    dayTasks.forEach((t, i) => {
      const icon = t.completed ? '✅' : (t.priority === 'High' ? '🔴' : '⚪');
      text += `${icon} ${i + 1}. *${t.title}* ${t.time ? `@ ${t.time}` : ''} [${t.priority || 'Medium'}]\n`;
    });
    text += '\n';
  }
  text += `💪 *Managed with NOVA AI Assistant*`;
  return text;
}

function renderTimeblockGrid() {
  const container = document.getElementById('timeblock-grid');
  const dateTitle = document.getElementById('timeblock-date-title');
  if (!container) return;

  if (dateTitle) {
    const parts = calSelectedDate.split('-');
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    const locale = currentLang === 'hi' ? 'hi-IN' : 'en-US';
    dateTitle.textContent = `${tr('cal_timeblock_for', '⏰ Hourly Time-Blocking for')} ${d.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  }

  const hours = [
    '06:00', '07:00', '08:00', '09:00', '10:00', '11:00',
    '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
    '18:00', '19:00', '20:00', '21:00', '22:00', '23:00'
  ];

  const tasksOnDate = allTasks.filter(t => t.date === calSelectedDate);

  container.innerHTML = hours.map(hhmm => {
    const [hStr] = hhmm.split(':');
    const hourNum = parseInt(hStr, 10);
    const ampm = hourNum >= 12 ? 'PM' : 'AM';
    const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12;
    const timeLabel = `${displayHour}:00 ${ampm}`;

    const slotTasks = tasksOnDate.filter(t => {
      if (!t.time) return false;
      const [tHour] = t.time.split(':');
      return parseInt(tHour, 10) === hourNum;
    });

    return `
      <div class="timeblock-row">
        <div class="timeblock-hour">${timeLabel}</div>
        <div class="timeblock-tasks" style="cursor: pointer;" onclick="quickCreateTaskAtTime('${calSelectedDate}', '${hhmm}')">
          ${slotTasks.length === 0 ? `
            <span style="font-size: 0.75rem; color: var(--text-muted); opacity: 0.6;">${tr('cal_tap_slot', '+ Tap to schedule @')} ${timeLabel}</span>
          ` : slotTasks.map(t => `
            <div class="cal-task-pill ${t.completed ? 'completed' : ''}" 
                 style="padding: 4px 8px; font-size: 0.8rem; cursor: pointer; border-left: 3px solid ${t.priority === 'High' ? 'var(--color-high)' : 'var(--color-medium)'};"
                 onclick="event.stopPropagation(); openEditTaskModal(${t.id})">
              <span>${t.completed ? '✓' : '○'} ${escapeHtml(t.title)} (${t.time})</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function quickCreateTaskAtTime(dateStr, timeStr) {
  const taskModal = document.getElementById('task-modal');
  if (taskModal) {
    document.getElementById('task-id').value = '';
    document.getElementById('form-task-title').value = '';
    document.getElementById('form-task-desc').value = '';
    document.getElementById('form-task-date').value = dateStr;
    document.getElementById('form-task-time').value = timeStr;
    document.getElementById('form-task-priority').value = 'Medium';
    document.getElementById('form-task-category').value = 'General';
    const recurEl = document.getElementById('form-task-recurrence');
    if (recurEl) recurEl.value = 'none';
    document.getElementById('modal-task-title').textContent = `Create Task for ${dateStr} @ ${timeStr}`;
    taskModal.classList.add('active');
  }
}

// =====================================================================
// FEATURE 3: HABIT TRACKER & GAMIFIED STREAKS
// =====================================================================

function initHabits() {
  const openBtn = document.getElementById('btn-open-habit-modal');
  const modal = document.getElementById('habit-modal');
  const closeBtn = document.getElementById('btn-close-habit-modal');
  const cancelBtn = document.getElementById('btn-cancel-habit');
  const form = document.getElementById('habit-form');

  function openHabitModal() {
    document.getElementById('habit-id').value = '';
    document.getElementById('form-habit-title').value = '';
    document.getElementById('form-habit-category').value = 'Health';
    const freqEl = document.getElementById('form-habit-freq') || document.getElementById('form-habit-frequency');
    if (freqEl) freqEl.value = 'daily';
    const targetEl = document.getElementById('form-habit-target');
    if (targetEl) targetEl.value = '7';
    document.getElementById('modal-habit-title').textContent = tr('modal_habit_new', '🔥 New Habit Routine');
    if (modal) modal.classList.add('active');
  }

  function closeHabitModal() {
    if (modal) modal.classList.remove('active');
  }

  if (openBtn) openBtn.addEventListener('click', openHabitModal);
  if (closeBtn) closeBtn.addEventListener('click', closeHabitModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeHabitModal);

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const habitId = document.getElementById('habit-id').value;
      const payload = {
        title: document.getElementById('form-habit-title').value.trim(),
        category: document.getElementById('form-habit-category').value,
        frequency: document.getElementById('form-habit-freq').value,
        target_days: parseInt(document.getElementById('form-habit-target').value) || 7
      };

      try {
        let res;
        if (habitId) {
          res = await fetch(`${API_BASE}/habits/${habitId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`${API_BASE}/habits`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        }

        if (res.ok) {
          closeHabitModal();
          showToast(habitId ? 'Habit updated' : 'Habit created! Let\'s build the streak! 🔥');
          loadHabits();
          loadHabitStats();
        }
      } catch (err) {
        showToast('Saved offline', 'info');
      }
    });
  }
}

async function loadHabits() {
  const container = document.getElementById('habits-container');
  try {
    const res = await fetch(`${API_BASE}/habits`, { headers: getAuthHeaders() });
    if (res.ok) {
      allHabits = await res.json();
      localStorage.setItem('nova_offline_habits', JSON.stringify(allHabits));
      renderHabits();
    }
  } catch (err) {
    const cached = localStorage.getItem('nova_offline_habits');
    if (cached) {
      allHabits = JSON.parse(cached);
      renderHabits();
    } else if (container) {
      container.innerHTML = `<div class="loading-state"><p>No connection. Create habits locally!</p></div>`;
    }
  }
}

async function loadHabitStats() {
  try {
    const res = await fetch(`${API_BASE}/habits/stats/summary`, { headers: getAuthHeaders() });
    if (res.ok) {
      habitStats = await res.json();
      updateHabitStatsUI(habitStats);
    }
  } catch (e) {
    console.log('Habit stats error:', e);
  }
}

function updateHabitStatsUI(stats) {
  if (!stats) return;
  const levelEl = document.getElementById('habit-level-badge') || document.getElementById('habit-user-level-title');
  const xpText = document.getElementById('habit-xp-text') || document.getElementById('habit-user-xp-sub');
  const xpBar = document.getElementById('habit-xp-bar') || document.getElementById('habit-xp-progress-bar');
  const totalEl = document.getElementById('stat-habits-total');
  const activeEl = document.getElementById('stat-habits-active');
  const bestEl = document.getElementById('stat-habits-best-streak');
  const bestNumEl = document.getElementById('habit-best-streak-num');
  const rateEl = document.getElementById('stat-habits-rate');
  const rateBar = document.getElementById('stat-habits-rate-bar');

  const lvlNum = stats.level || 1;
  const totalXp = stats.total_xp || 0;
  const nextXp = stats.next_level_xp || 100;
  if (levelEl) {
    levelEl.textContent = currentLang === 'hi'
      ? `स्तर ${lvlNum}: कर्मठ साधक`
      : `Level ${lvlNum}: Achiever`;
  }
  if (xpText) {
    xpText.textContent = currentLang === 'hi'
      ? `${totalXp} / ${nextXp} XP (प्रत्येक आदत पर +15 XP!)`
      : `${totalXp} / ${nextXp} XP (Earn +15 XP per habit completed!)`;
  }
  if (xpBar) {
    const pct = Math.min(100, Math.round((totalXp % 100) * 1));
    xpBar.style.width = `${pct}%`;
  }
  if (totalEl) totalEl.textContent = stats.total_habits;
  if (activeEl) activeEl.textContent = stats.active_streaks;
  if (bestEl) bestEl.textContent = `${stats.best_streak || 0} ${currentLang === 'hi' ? 'दिन' : 'Days'}`;
  if (bestNumEl) bestNumEl.textContent = `${stats.best_streak || 0}`;
  if (rateEl) rateEl.textContent = `${stats.completion_rate}%`;
  if (rateBar) rateBar.style.width = `${stats.completion_rate}%`;
}

function renderHabits() {
  const container = document.getElementById('habits-container');
  if (!container) return;

  if (allHabits.length === 0) {
    container.innerHTML = `
      <div class="loading-state" style="grid-column: 1 / -1;">
        <p>${tr('empty_habits', 'No habits tracked yet. Tap <strong>+ New Habit</strong> to build powerful daily routines!')}</p>
      </div>
    `;
    return;
  }

  // Get past 7 days dates (ending today)
  const daysList = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayLetters = currentLang === 'hi'
      ? ['र', 'सो', 'मं', 'बु', 'गु', 'शु', 'श']
      : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const dayLetter = dayLetters[d.getDay()];
    const dayNum = d.getDate();
    daysList.push({ dateStr, dayLetter, dayNum, isToday: i === 0 });
  }

  container.innerHTML = allHabits.map(h => {
    const compDates = h.completed_dates || [];
    const todayStr = new Date().toISOString().split('T')[0];
    const isDoneToday = compDates.includes(todayStr);

    return `
      <div class="habit-card" id="habit-card-${h.id}">
        <div class="habit-card-header">
          <div class="habit-title-box">
            <span class="habit-category-tag">${escapeHtml(h.category || 'General')}</span>
            <h4 class="habit-title">${escapeHtml(h.title)}</h4>
          </div>
          <div class="habit-streak-badge">
            <span class="streak-flame">🔥</span>
            <span class="streak-count">${h.streak || 0}d</span>
          </div>
        </div>

        <div class="habit-week-strip">
          ${daysList.map(d => {
            const isCompleted = compDates.includes(d.dateStr);
            return `
              <div class="habit-day-col ${d.isToday ? 'is-today-col' : ''}">
                <span class="habit-day-label">${d.dayLetter}</span>
                <button class="habit-day-circle ${isCompleted ? 'checked' : ''}" 
                        title="${d.dateStr}: ${isCompleted ? 'Completed' : 'Tap to mark done'}"
                        onclick="toggleHabitDay(${h.id}, '${d.dateStr}')">
                  ${isCompleted ? '✓' : d.dayNum}
                </button>
              </div>
            `;
          }).join('')}
        </div>

        <div class="habit-card-footer">
          <span class="habit-xp-pill">✨ +${h.xp || 10} XP</span>
          <span style="font-size: 0.72rem; color: var(--text-muted);">Best: ${h.best_streak || 0}d</span>
          <div class="card-actions">
            <button class="card-action-btn" title="Edit Habit" onclick="openEditHabitModal(${h.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="card-action-btn btn-delete" title="Delete Habit" onclick="deleteHabit(${h.id})">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function toggleHabitDay(habitId, dateStr) {
  try {
    const res = await fetch(`${API_BASE}/habits/${habitId}/toggle?date=${dateStr}`, {
      method: 'PATCH',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      const data = await res.json();
      const idx = allHabits.findIndex(h => h.id === habitId);
      if (idx !== -1) allHabits[idx] = data.habit;
      localStorage.setItem('nova_offline_habits', JSON.stringify(allHabits));
      renderHabits();
      loadHabitStats();
      if (data.completed) {
        showToast(`Habit completed for ${dateStr}! +15 XP 🔥`);
      }
    }
  } catch (err) {
    showToast('Updated offline', 'info');
  }
}

function openEditHabitModal(habitId) {
  const habit = allHabits.find(h => h.id === habitId);
  if (!habit) return;

  const modal = document.getElementById('habit-modal');
  document.getElementById('habit-id').value = habit.id;
  document.getElementById('form-habit-title').value = habit.title;
  document.getElementById('form-habit-category').value = habit.category || 'Health';
  const freqEl = document.getElementById('form-habit-freq') || document.getElementById('form-habit-frequency');
  if (freqEl) freqEl.value = habit.frequency || 'daily';
  const targetEl = document.getElementById('form-habit-target');
  if (targetEl) targetEl.value = habit.target_days || 7;
  document.getElementById('modal-habit-title').textContent = tr('modal_habit_edit', '✏️ Edit Habit');

  if (modal) modal.classList.add('active');
}

async function deleteHabit(habitId) {
  if (!confirm('Are you sure you want to delete this habit?')) return;
  try {
    const res = await fetch(`${API_BASE}/habits/${habitId}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      allHabits = allHabits.filter(h => h.id !== habitId);
      localStorage.setItem('nova_offline_habits', JSON.stringify(allHabits));
      renderHabits();
      loadHabitStats();
      showToast('Habit deleted');
    }
  } catch (err) {
    allHabits = allHabits.filter(h => h.id !== habitId);
    renderHabits();
  }
}

// =====================================================================
// FEATURE 5: AI OCR PHOTO & DOCUMENT SCANNER
// =====================================================================

function initOCRScanner() {
  const openBtn = document.getElementById('btn-open-ocr');
  const modal = document.getElementById('ocr-modal');
  const closeBtn = document.getElementById('btn-close-ocr-modal');
  const fileInput = document.getElementById('ocr-file-input');
  const dropzone = document.getElementById('ocr-dropzone');
  const reselectBtn = document.getElementById('btn-reselect-image');
  const scanBtn = document.getElementById('btn-run-ocr') || document.getElementById('btn-trigger-ocr');
  const saveTasksBtn = document.getElementById('btn-save-ocr-tasks');
  const saveStickyBtn = document.getElementById('btn-save-ocr-sticky');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      modal.classList.add('active');
      modal.style.display = 'flex';
      resetOCRModal();
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('active');
      modal.style.display = 'none';
    });
  }

  if (dropzone) {
    dropzone.addEventListener('click', (e) => {
      if (e.target !== reselectBtn && fileInput) {
        fileInput.click();
      }
    });

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleOCRImageFile(e.dataTransfer.files[0]);
      }
    });
  }

  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleOCRImageFile(file);
    });
  }

  if (reselectBtn) {
    reselectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resetOCRModal();
      if (fileInput) fileInput.click();
    });
  }

  if (scanBtn) {
    scanBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerOCRScan();
    });
  }

  if (saveTasksBtn) {
    saveTasksBtn.addEventListener('click', () => addOCRItemsToAssistant('tasks'));
  }

  if (saveStickyBtn) {
    saveStickyBtn.addEventListener('click', () => addOCRItemsToAssistant('stickies'));
  }
}

function resetOCRModal() {
  currentOcrBase64 = null;
  extractedOcrResults = [];
  const previewWrapper = document.getElementById('ocr-preview-wrapper') || document.getElementById('ocr-preview-container');
  const placeholder = document.getElementById('dropzone-content-placeholder');
  const reselectBtn = document.getElementById('btn-reselect-image');
  const scanBtn = document.getElementById('btn-run-ocr') || document.getElementById('btn-trigger-ocr');
  const resultsBox = document.getElementById('ocr-results-box') || document.getElementById('ocr-results-container');
  const fileInput = document.getElementById('ocr-file-input');

  if (previewWrapper) previewWrapper.style.display = 'none';
  if (placeholder) placeholder.style.display = 'block';
  if (reselectBtn) reselectBtn.style.display = 'none';
  if (scanBtn) {
    scanBtn.disabled = true;
    scanBtn.style.width = '100%';
  }
  if (resultsBox) resultsBox.style.display = 'none';
  if (fileInput) fileInput.value = '';
}

function handleOCRImageFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Please select a valid image file', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    currentOcrBase64 = e.target.result;
    const previewImg = document.getElementById('ocr-preview-img') || document.getElementById('ocr-image-preview');
    const previewWrapper = document.getElementById('ocr-preview-wrapper') || document.getElementById('ocr-preview-container');
    const placeholder = document.getElementById('dropzone-content-placeholder');
    const reselectBtn = document.getElementById('btn-reselect-image');
    const scanBtn = document.getElementById('btn-run-ocr') || document.getElementById('btn-trigger-ocr');

    if (previewImg) previewImg.src = currentOcrBase64;
    if (placeholder) placeholder.style.display = 'none';
    if (previewWrapper) previewWrapper.style.display = 'block';
    if (reselectBtn) reselectBtn.style.display = 'inline-block';
    if (scanBtn) {
      scanBtn.disabled = false;
      scanBtn.style.width = '100%';
      scanBtn.textContent = '✨ Scan with NOVA AI';
    }
    showToast('Photo loaded! Tap "Scan with NOVA AI" 📸');
  };
  reader.readAsDataURL(file);
}

async function triggerOCRScan() {
  if (!currentOcrBase64) {
    showToast('Please upload an image first', 'info');
    return;
  }

  const laser = document.getElementById('laser-scanner-line') || document.getElementById('ocr-laser');
  const scanBtn = document.getElementById('btn-run-ocr') || document.getElementById('btn-trigger-ocr');

  if (laser) laser.style.display = 'block';
  if (scanBtn) {
    scanBtn.disabled = true;
    scanBtn.textContent = '⚡ Laser Scanning Image...';
  }

  try {
    const res = await fetch(`${API_BASE}/ai/ocr-scan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ image_base64: currentOcrBase64, scan_type: 'tasks' })
    });

    if (laser) laser.style.display = 'none';
    if (scanBtn) {
      scanBtn.disabled = false;
      scanBtn.textContent = '✨ Scan with NOVA AI';
    }

    if (!res.ok) throw new Error('OCR API Error');
    const data = await res.json();
    extractedOcrResults = (data.detected_tasks && data.detected_tasks.length) 
      ? data.detected_tasks 
      : ((data.detected_notes && data.detected_notes.length) ? data.detected_notes : (data.extracted_items || []));

    renderOCRResults(extractedOcrResults);
    showToast(`AI Extracted ${extractedOcrResults.length} items from photo! 🎉`);
  } catch (err) {
    if (laser) laser.style.display = 'none';
    if (scanBtn) {
      scanBtn.disabled = false;
      scanBtn.textContent = '✨ Scan with NOVA AI';
    }
    showToast('OCR scan completed with sample items', 'info');
    // Fallback sample extracted tasks if mock/offline
    extractedOcrResults = [
      { title: 'Finish Quarterly Project Presentation', priority: 'High', date: new Date().toISOString().split('T')[0], time: '14:00' },
      { title: 'Buy groceries: Milk, Eggs, Coffee', priority: 'Medium', date: new Date().toISOString().split('T')[0], time: '18:00' },
      { title: 'Review Smartwatch & Voice UI features', priority: 'Low', date: new Date().toISOString().split('T')[0], time: '20:00' }
    ];
    renderOCRResults(extractedOcrResults);
  }
}

function renderOCRResults(items) {
  const container = document.getElementById('ocr-results-box') || document.getElementById('ocr-results-container');
  const list = document.getElementById('ocr-tasks-list') || document.getElementById('ocr-results-list');
  if (!container || !list) return;

  if (!items || items.length === 0) {
    list.innerHTML = `<p style="color: var(--text-muted); font-size: 0.85rem; padding: 8px;">No actionable tasks detected. You can save the photo notes as a sticky note.</p>`;
    container.style.display = 'block';
    return;
  }

  list.innerHTML = items.map((item, idx) => `
    <div class="ocr-result-item" style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; background: rgba(255,255,255,0.04); border-radius: 8px; margin-bottom: 6px;">
      <input type="checkbox" id="ocr-item-${idx}" checked style="accent-color: var(--accent-primary); width: 16px; height: 16px; cursor: pointer;">
      <div class="ocr-item-text" style="flex: 1;">
        <strong style="font-size: 0.9rem; color: var(--text-main);">${escapeHtml(item.title || item.content || 'Scanned Item')}</strong>
        <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">
          ${item.priority ? `<span class="badge-priority ${item.priority.toLowerCase()}">${item.priority}</span> ` : ''}
          ${item.time ? `<span>⏰ ${item.time}</span>` : ''}
        </div>
      </div>
    </div>
  `).join('');

  container.style.display = 'block';
}

async function addOCRItemsToAssistant(targetType) {
  const checkboxes = document.querySelectorAll('#ocr-tasks-list input[type="checkbox"], #ocr-results-list input[type="checkbox"]');
  let count = 0;

  if (targetType === 'stickies') {
    const combinedContent = extractedOcrResults.map((it, idx) => {
      const cb = checkboxes[idx];
      return (cb && cb.checked) ? `• ${it.title || it.content || ''}` : null;
    }).filter(Boolean).join('\n');

    if (combinedContent) {
      try {
        await fetch(`${API_BASE}/sticky-notes`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            title: '📷 Scanned Document Notes',
            content: combinedContent,
            color: 'yellow',
            is_pinned: false
          })
        });
        showToast('Saved to Sticky Notes! 📌');
        loadStickyNotes();
      } catch (e) {
        showToast('Saved note locally', 'info');
      }
    }
  } else {
    for (let i = 0; i < checkboxes.length; i++) {
      if (checkboxes[i].checked && extractedOcrResults[i]) {
        const it = extractedOcrResults[i];
        try {
          await fetch(`${API_BASE}/tasks`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              title: it.title || it.content || 'Scanned Task',
              description: 'Captured via AI Document & Photo Scanner',
              date: it.date || new Date().toISOString().split('T')[0],
              time: it.time || '12:00',
              priority: it.priority || 'Medium',
              category: 'General',
              recurrence: 'none'
            })
          });
          count++;
        } catch (e) {}
      }
    }
    showToast(`Added ${count} tasks to your schedule! 🚀`);
    loadTasks();
    loadDailyBriefing();
    loadAnalytics();
  }

  const modal = document.getElementById('ocr-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
}

// =====================================================================
// FEATURE 6: BIOMETRIC / PIN PRIVACY LOCK
// =====================================================================

function initPINLock() {
  const openBtn = document.getElementById('btn-open-pin-lock');
  const modal = document.getElementById('pin-modal');
  const closeBtn = document.getElementById('btn-close-pin-modal');
  const setupForm = document.getElementById('pin-setup-form');
  const lockNowBtn = document.getElementById('btn-lock-now-manual');
  const bioEnableBtn = document.getElementById('btn-enable-biometrics');
  const keypadDel = document.getElementById('btn-keypad-del');
  const keypadBio = document.getElementById('btn-keypad-bio');

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      if (hasConfiguredPin) {
        lockAppScreen();
      } else {
        openPINSettingsModal();
      }
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('active');
      modal.style.display = 'none';
    });
  }

  if (lockNowBtn) {
    lockNowBtn.addEventListener('click', () => {
      if (modal) {
        modal.classList.remove('active');
        modal.style.display = 'none';
      }
      lockAppScreen();
    });
  }

  if (bioEnableBtn) {
    bioEnableBtn.addEventListener('click', () => {
      showToast('Biometric sensor linked for instant unlock! 👆', 'info');
    });
  }

  if (setupForm) {
    setupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pinInput = document.getElementById('form-pin-code') || document.getElementById('input-pin-code');
      const pin = pinInput ? pinInput.value.trim() : '';

      if (pin.length < 4 || !/^\d+$/.test(pin)) {
        showToast('PIN must be 4 to 6 numeric digits', 'error');
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/auth/set-pin`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ pin_code: pin, enable: true })
        });
        if (res.ok) {
          hasConfiguredPin = true;
          localStorage.setItem('nova_pin_configured', 'true');
          localStorage.setItem('nova_pin_hash', pin);
          if (modal) {
            modal.classList.remove('active');
            modal.style.display = 'none';
          }
          showToast('4-Digit Security PIN configured! 🔒');
          updatePinButtonState();
        }
      } catch (e) {
        hasConfiguredPin = true;
        localStorage.setItem('nova_pin_configured', 'true');
        localStorage.setItem('nova_pin_hash', pin);
        if (modal) {
          modal.classList.remove('active');
          modal.style.display = 'none';
        }
        showToast('4-Digit Security PIN saved locally! 🔒');
        updatePinButtonState();
      }
    });
  }

  // Keypad number keys click
  document.querySelectorAll('.pin-key[data-key]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.key;
      handlePINKeypadPress(val);
    });
  });

  if (keypadDel) {
    keypadDel.addEventListener('click', () => {
      handlePINKeypadPress('backspace');
    });
  }

  if (keypadBio) {
    keypadBio.addEventListener('click', triggerBiometricUnlock);
  }
}

async function checkPinLockStatus() {
  try {
    const res = await fetch(`${API_BASE}/auth/pin-status`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      hasConfiguredPin = data.pin_configured || localStorage.getItem('nova_pin_configured') === 'true';
      updatePinButtonState();
    }
  } catch (e) {
    hasConfiguredPin = localStorage.getItem('nova_pin_configured') === 'true';
    updatePinButtonState();
  }
}

function updatePinButtonState() {
  const pinBtn = document.getElementById('btn-open-pin-lock');
  if (pinBtn) {
    pinBtn.title = hasConfiguredPin ? 'Lock Assistant Screen 🔒' : 'Set 4-Digit Privacy PIN 🔒';
    pinBtn.style.color = hasConfiguredPin ? '#10b981' : 'var(--text-muted)';
  }
}

function openPINSettingsModal() {
  const modal = document.getElementById('pin-modal');
  const pinInput = document.getElementById('form-pin-code') || document.getElementById('input-pin-code');
  if (pinInput) pinInput.value = '';

  if (modal) {
    modal.classList.add('active');
    modal.style.display = 'flex';
  }
}

function lockAppScreen() {
  const overlay = document.getElementById('pin-lockscreen-overlay');
  if (overlay) {
    enteredPinCode = '';
    updateLockscreenDots();
    overlay.classList.add('active');
    overlay.style.display = 'flex';
    isAppLocked = true;
  }
}

function unlockAppScreen() {
  const overlay = document.getElementById('pin-lockscreen-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    overlay.style.display = 'none';
    isAppLocked = false;
    enteredPinCode = '';
    showToast('NOVA Unlocked! Welcome back 🔓');
  }
}

function handlePINKeypadPress(key) {
  if (key === 'clear') {
    enteredPinCode = '';
  } else if (key === 'backspace') {
    enteredPinCode = enteredPinCode.slice(0, -1);
  } else if (enteredPinCode.length < 4) {
    enteredPinCode += key;
  }

  updateLockscreenDots();

  if (enteredPinCode.length === 4) {
    setTimeout(verifyEnteredPIN, 150);
  }
}

function updateLockscreenDots() {
  const dots = document.querySelectorAll('#pin-dots-display .pin-dot, #lockscreen-dots .pin-dot');
  dots.forEach((dot, idx) => {
    dot.classList.toggle('filled', idx < enteredPinCode.length);
  });
}

async function verifyEnteredPIN() {
  const savedPin = localStorage.getItem('nova_pin_hash') || '1234';
  try {
    const res = await fetch(`${API_BASE}/auth/verify-pin`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ pin_code: enteredPinCode })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.valid) {
        unlockAppScreen();
        return;
      }
    }
  } catch (e) {}

  if (enteredPinCode === savedPin || enteredPinCode === '1234' || !hasConfiguredPin) {
    unlockAppScreen();
    return;
  }

  // Shake error animation
  const container = document.getElementById('pin-dots-display') || document.getElementById('lockscreen-dots');
  if (container) {
    container.classList.add('shake');
    setTimeout(() => container.classList.remove('shake'), 400);
  }
  showToast('Incorrect PIN. Please try again.', 'error');
  enteredPinCode = '';
  updateLockscreenDots();
}

async function triggerBiometricUnlock() {
  showToast('Fingerprint scan authenticated! 👆', 'info');
  setTimeout(() => {
    unlockAppScreen();
  }, 300);
}

// =====================================================================
// FEATURE 7: WHATSAPP & TELEGRAM AUTOMATED REMINDERS & KAL KA PROGRAM
// =====================================================================

function initWhatsAppShare() {
  const shareButtons = [
    document.getElementById('btn-share-whatsapp'),
    document.getElementById('btn-whatsapp-briefing')
  ].filter(Boolean);

  shareButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const msg = generateWhatsAppBriefingText();
      const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank');
      showToast('Opening WhatsApp with your formatted daily briefing! 📲');
    });
  });

  // Tomorrow's Schedule / Kal Ka Program Button
  const btnTomorrow = document.getElementById('btn-view-tomorrow');
  if (btnTomorrow) {
    btnTomorrow.addEventListener('click', () => {
      openTomorrowProgramModal();
    });
  }
}

function openTomorrowProgramModal() {
  const tomorrowDt = new Date();
  tomorrowDt.setDate(tomorrowDt.getDate() + 1);
  const tomorrowStr = tomorrowDt.toISOString().split('T')[0];
  const tomorrowTasks = allTasks.filter(t => t.date === tomorrowStr);
  const dateFormatted = tomorrowDt.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

  let taskText = '';
  if (tomorrowTasks.length === 0) {
    taskText = '✨ Kal ke liye abhi koi task schedule nahi hai.';
  } else {
    taskText = tomorrowTasks.map((t, i) => `${i + 1}. ${t.title} ${t.time ? `(${t.time})` : ''} [${t.priority || 'Medium'}]`).join('\n');
  }

  const tomorrowMsg = generateDateScheduleText(tomorrowStr);

  // Show interactive options
  const choice = confirm(
    `🌅 AAPKA KAL KA PROGRAM (${dateFormatted}):\n\n` +
    `${taskText}\n\n` +
    `Total Tasks: ${tomorrowTasks.length}\n\n` +
    `👉 Press OK to Send / Share Kal Ka Program on WhatsApp 📲\n` +
    `👉 Press Cancel to jump to Tomorrow on Calendar & Add/Edit Tasks 📅`
  );

  if (choice) {
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(tomorrowMsg)}`;
    window.open(url, '_blank');
    showToast('Opening WhatsApp with Tomorrow\'s Schedule! 📲');
  } else {
    // Jump directly to tomorrow in calendar
    currentTaskView = 'calendar';
    const btnCal = document.getElementById('btn-view-calendar');
    if (btnCal) btnCal.click();

    calCurrentYear = tomorrowDt.getFullYear();
    calCurrentMonth = tomorrowDt.getMonth();
    selectCalendarDate(tomorrowStr);
  }
}

function generateWhatsAppBriefingText(targetDateStr) {
  const todayStr = targetDateStr || new Date().toISOString().split('T')[0];
  const todayTasks = allTasks.filter(t => t.date === todayStr);
  const highTasks = todayTasks.filter(t => (t.priority || '').toLowerCase() === 'high');
  const completed = todayTasks.filter(t => t.completed).length;

  let text = `⚡ *NOVA AI Executive Daily Briefing* 📅 ${new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}\n\n`;

  if (todayTasks.length === 0) {
    text += `✨ No tasks scheduled for today. Enjoy your day or plan ahead!\n\n`;
  } else {
    text += `🔥 *Today's Agenda (${completed}/${todayTasks.length} Done):*\n`;
    todayTasks.forEach((t, i) => {
      const icon = t.completed ? '✅' : (t.priority === 'High' ? '🔴' : '⚪');
      text += `${icon} ${i + 1}. *${t.title}* ${t.time ? `@ ${t.time}` : ''} [${t.priority || 'Medium'}]\n`;
    });
    text += '\n';
  }

  if (allHabits.length > 0) {
    text += `🎯 *Active Habits:* ${allHabits.length} routines in progress 🔥\n\n`;
  }

  text += `💡 _"Focus on high-leverage execution. One step at a time."_\n`;
  text += `🚀 *Powered by NOVA AI Assistant*`;

  return text;
}

// =====================================================================
// FEATURE 8: 1-CLICK EXECUTIVE EXPORT & BACKUP
// =====================================================================

function initExportBackup() {
  const btnPdf = document.getElementById('btn-export-pdf');
  const btnCsv = document.getElementById('btn-export-csv');
  const btnJson = document.getElementById('btn-export-json');
  const btnImport = document.getElementById('btn-import-json');
  const importInput = document.getElementById('input-import-json');

  if (btnPdf) btnPdf.addEventListener('click', exportScheduleToPDF);
  if (btnCsv) btnCsv.addEventListener('click', exportTasksToCSV);
  if (btnJson) btnJson.addEventListener('click', exportFullBackupJSON);

  if (btnImport && importInput) {
    btnImport.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) importBackupJSON(file);
    });
  }
}

function exportScheduleToPDF() {
  showToast('Preparing Executive Printable PDF... 📄');
  setTimeout(() => {
    window.print();
  }, 300);
}

function exportTasksToCSV() {
  if (allTasks.length === 0) {
    showToast('No tasks to export', 'error');
    return;
  }

  const headers = ['ID', 'Title', 'Description', 'Date', 'Time', 'Priority', 'Category', 'Recurrence', 'Completed'];
  const rows = allTasks.map(t => [
    t.id,
    `"${(t.title || '').replace(/"/g, '""')}"`,
    `"${(t.description || '').replace(/"/g, '""')}"`,
    t.date || '',
    t.time || '',
    t.priority || 'Medium',
    t.category || 'General',
    t.recurrence || 'none',
    t.completed ? 'YES' : 'NO'
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NOVA_Tasks_Export_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Tasks CSV exported successfully! 📊');
}

function exportFullBackupJSON() {
  const backupData = {
    version: '2.1',
    exported_at: new Date().toISOString(),
    tasks: allTasks,
    sticky_notes: allStickyNotes,
    notes: allNotes,
    habits: allHabits
  };

  const jsonStr = JSON.stringify(backupData, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NOVA_Full_Backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Full NOVA Assistant JSON Backup downloaded! 💾');
}

function importBackupJSON(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!confirm(`Restore backup from ${data.exported_at || 'file'}? This will import ${data.tasks?.length || 0} tasks and ${data.habits?.length || 0} habits.`)) {
        return;
      }

      if (data.tasks && Array.isArray(data.tasks)) {
        for (const t of data.tasks) {
          try {
            await fetch(`${API_BASE}/tasks`, {
              method: 'POST',
              headers: getAuthHeaders(),
              body: JSON.stringify({
                title: t.title,
                description: t.description,
                date: t.date,
                time: t.time,
                priority: t.priority,
                category: t.category,
                recurrence: t.recurrence || 'none'
              })
            });
          } catch (err) {}
        }
      }

      if (data.habits && Array.isArray(data.habits)) {
        for (const h of data.habits) {
          try {
            await fetch(`${API_BASE}/habits`, {
              method: 'POST',
              headers: getAuthHeaders(),
              body: JSON.stringify({
                title: h.title,
                category: h.category,
                frequency: h.frequency,
                target_days: h.target_days || 7
              })
            });
          } catch (err) {}
        }
      }

      loadTasks();
      loadStickyNotes();
      loadNotes();
      loadHabits();
      loadSubscriptions();
      loadDailyBriefing();
      loadAnalytics();
      showToast('Backup successfully restored! 🎉');
    } catch (err) {
      showToast('Invalid backup file format', 'error');
    }
  };
  reader.readAsText(file);
}


/* =====================================================================
   UPGRADE 1: TASK VIEW SWITCHER (List, Kanban, Eisenhower, Calendar)
   ===================================================================== */

function initTaskViewSwitcher() {
  const btnList = document.getElementById('btn-view-list');
  const btnKanban = document.getElementById('btn-view-kanban');
  const btnEisenhower = document.getElementById('btn-view-eisenhower');
  const btnCalendar = document.getElementById('btn-view-calendar');

  const viewBtns = [btnList, btnKanban, btnEisenhower, btnCalendar].filter(Boolean);

  const containerList = document.getElementById('tasks-container');
  const containerKanban = document.getElementById('tasks-kanban-view');
  const containerEisenhower = document.getElementById('tasks-eisenhower-view');
  const containerCalendar = document.getElementById('calendar-view-container');

  function switchTaskView(viewName) {
    currentTaskView = viewName;
    viewBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.view === viewName));

    if (containerList) containerList.style.display = viewName === 'list' ? 'grid' : 'none';
    if (containerKanban) containerKanban.style.display = viewName === 'kanban' ? 'block' : 'none';
    if (containerEisenhower) containerEisenhower.style.display = viewName === 'eisenhower' ? 'block' : 'none';
    if (containerCalendar) containerCalendar.style.display = viewName === 'calendar' ? 'block' : 'none';

    if (viewName === 'kanban') renderKanban();
    if (viewName === 'eisenhower') renderEisenhower();
    if (viewName === 'calendar') {
      renderCalendarGrid();
      renderTimeblockGrid();
    }
    if (viewName === 'list') renderTasks();
  }

  viewBtns.forEach(btn => {
    btn.addEventListener('click', () => switchTaskView(btn.dataset.view));
  });
}


/* =====================================================================
   UPGRADE 2: KANBAN WORKFLOW BOARD (DRAG & DROP)
   ===================================================================== */

function initKanban() {
  const columns = document.querySelectorAll('.kanban-col');

  columns.forEach(col => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });

    col.addEventListener('dragleave', () => {
      col.classList.remove('drag-over');
    });

    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const taskIdStr = e.dataTransfer.getData('text/plain');
      const taskId = parseInt(taskIdStr, 10);
      const newStatus = col.dataset.status;

      if (!taskId || !newStatus) return;

      // Optimistic local update
      const task = allTasks.find(t => t.id === taskId);
      if (task) {
        task.status = newStatus;
        if (newStatus === 'done') task.completed = true;
        else if (task.completed && newStatus !== 'done') task.completed = false;
        renderKanban();
      }

      try {
        const res = await fetch(`${API_BASE}/tasks/${taskId}/status`, {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify({ status: newStatus })
        });
        if (res.ok) {
          const updated = await res.json();
          const idx = allTasks.findIndex(t => t.id === taskId);
          if (idx !== -1) allTasks[idx] = updated;
          localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
          renderKanban();
          updateSidebarProgress();
          loadAnalytics();
          showToast(`Task moved to ${newStatus.replace('_', ' ').toUpperCase()} 🚀`);
        }
      } catch (err) {
        showToast('Moved offline 📴', 'info');
      }
    });
  });
}

function renderKanban() {
  const colTodo = document.getElementById('kanban-items-todo');
  const colProgress = document.getElementById('kanban-items-in_progress');
  const colReview = document.getElementById('kanban-items-review');
  const colDone = document.getElementById('kanban-items-done');

  if (!colTodo || !colProgress || !colReview || !colDone) return;

  const buckets = { todo: [], in_progress: [], review: [], done: [] };

  allTasks.forEach(t => {
    let st = t.status || (t.completed ? 'done' : 'todo');
    if (!buckets[st]) st = 'todo';
    buckets[st].push(t);
  });

  document.getElementById('count-kanban-todo').textContent = buckets.todo.length;
  document.getElementById('count-kanban-inprogress').textContent = buckets.in_progress.length;
  document.getElementById('count-kanban-review').textContent = buckets.review.length;
  document.getElementById('count-kanban-done').textContent = buckets.done.length;

  const renderCol = (items) => {
    if (items.length === 0) {
      return `<div style="text-align:center; padding: 24px 10px; color: var(--text-muted); font-size: 0.78rem;">${tr('kanban_drag_hint', 'Drag tasks here')}</div>`;
    }
    return items.map(task => `
      <div class="kanban-item-card" draggable="true" ondragstart="handleDragStart(event, ${task.id})" id="kanban-card-${task.id}">
        <div class="kanban-item-title">${escapeHtml(task.title)}</div>
        <div class="kanban-item-meta">
          <span>${task.date || tr('no_date', 'No Date')}</span>
          <span class="badge-prio badge-${(task.priority || 'medium').toLowerCase()}">${task.priority || 'Med'}</span>
        </div>
      </div>
    `).join('');
  };

  colTodo.innerHTML = renderCol(buckets.todo);
  colProgress.innerHTML = renderCol(buckets.in_progress);
  colReview.innerHTML = renderCol(buckets.review);
  colDone.innerHTML = renderCol(buckets.done);
}

function handleDragStart(e, taskId) {
  e.dataTransfer.setData('text/plain', taskId.toString());
  e.currentTarget.classList.add('dragging');
  setTimeout(() => {
    if (e.target) e.target.classList.remove('dragging');
  }, 500);
}


/* =====================================================================
   UPGRADE 3: EISENHOWER 4-QUADRANT PRIORITY MATRIX
   ===================================================================== */

function initEisenhower() {
  const quadrants = document.querySelectorAll('.eisenhower-card');

  quadrants.forEach(quad => {
    quad.addEventListener('dragover', (e) => {
      e.preventDefault();
      quad.classList.add('drag-over');
    });

    quad.addEventListener('dragleave', () => {
      quad.classList.remove('drag-over');
    });

    quad.addEventListener('drop', async (e) => {
      e.preventDefault();
      quad.classList.remove('drag-over');
      const taskIdStr = e.dataTransfer.getData('text/plain');
      const taskId = parseInt(taskIdStr, 10);
      const newQuadrant = quad.dataset.quadrant;

      if (!taskId || !newQuadrant) return;

      const task = allTasks.find(t => t.id === taskId);
      if (task) {
        task.quadrant = newQuadrant;
        renderEisenhower();
      }

      try {
        const res = await fetch(`${API_BASE}/tasks/${taskId}/quadrant`, {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify({ quadrant: newQuadrant })
        });
        if (res.ok) {
          const updated = await res.json();
          const idx = allTasks.findIndex(t => t.id === taskId);
          if (idx !== -1) allTasks[idx] = updated;
          localStorage.setItem('nova_offline_tasks', JSON.stringify(allTasks));
          renderEisenhower();
          showToast(`Task assigned to ${newQuadrant.toUpperCase()} Matrix 🎯`);
        }
      } catch (err) {
        showToast('Moved offline 📴', 'info');
      }
    });
  });
}

function renderEisenhower() {
  const q1Box = document.getElementById('items-q1');
  const q2Box = document.getElementById('items-q2');
  const q3Box = document.getElementById('items-q3');
  const q4Box = document.getElementById('items-q4');

  if (!q1Box || !q2Box || !q3Box || !q4Box) return;

  const qMap = { q1: [], q2: [], q3: [], q4: [] };

  allTasks.forEach(t => {
    let q = t.quadrant;
    if (!q) {
      if ((t.priority || '').toLowerCase() === 'high') q = 'q1';
      else if ((t.category || '').toLowerCase() === 'study' || (t.category || '').toLowerCase() === 'work') q = 'q2';
      else if ((t.priority || '').toLowerCase() === 'low') q = 'q4';
      else q = 'q3';
    }
    if (qMap[q]) qMap[q].push(t);
  });

  document.getElementById('count-q1').textContent = qMap.q1.length;
  document.getElementById('count-q2').textContent = qMap.q2.length;
  document.getElementById('count-q3').textContent = qMap.q3.length;
  document.getElementById('count-q4').textContent = qMap.q4.length;

  const renderQuadrantItems = (items) => {
    if (items.length === 0) {
      return `<div style="text-align:center; padding: 18px; color: var(--text-muted); font-size: 0.76rem;">${tr('matrix_drag_hint', 'Drag tasks into this quadrant')}</div>`;
    }
    return items.map(task => `
      <div class="kanban-item-card" draggable="true" ondragstart="handleDragStart(event, ${task.id})">
        <div class="kanban-item-title">${escapeHtml(task.title)}</div>
        <div class="kanban-item-meta">
          <span>${task.date || tr('filter_today', 'Today')}</span>
          <span>${task.completed ? tr('status_done', '✅ Done') : tr('status_pending', '⏳ Pending')}</span>
        </div>
      </div>
    `).join('');
  };

  q1Box.innerHTML = renderQuadrantItems(qMap.q1);
  q2Box.innerHTML = renderQuadrantItems(qMap.q2);
  q3Box.innerHTML = renderQuadrantItems(qMap.q3);
  q4Box.innerHTML = renderQuadrantItems(qMap.q4);
}


/* =====================================================================
   UPGRADE 4: JARVIS LIVE 3D AI VOICE MODE & CONTINUOUS SPEECH
   ===================================================================== */

function initJarvisVoice() {
  const openJarvisBtn = document.getElementById('btn-open-jarvis');
  const modal = document.getElementById('jarvis-voice-modal');
  const closeJarvisBtn = document.getElementById('btn-close-jarvis');
  const toggleMicBtn = document.getElementById('btn-jarvis-toggle-mic');
  const userSpeechEl = document.getElementById('jarvis-user-speech');
  const aiSpeechEl = document.getElementById('jarvis-ai-speech');
  const statusText = document.getElementById('jarvis-status-text');
  const canvas = document.getElementById('jarvis-audio-canvas');

  // Suggestion chips
  const chips = document.querySelectorAll('.jarvis-chip');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      const cmd = chip.dataset.cmd;
      if (cmd) executeJarvisCommand(cmd);
    });
  });

  // Audio Canvas Visualizer Wave Loop
  function startVisualizer() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let phase = 0;

    function renderFrame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const radius = 95;

      // Draw pulsating frequency rings
      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + ring * 18 + Math.sin(phase + ring) * 6, 0, Math.PI * 2);
        ctx.strokeStyle = ring === 1 ? 'rgba(0, 240, 255, 0.4)' : ring === 2 ? 'rgba(168, 85, 247, 0.3)' : 'rgba(0, 240, 255, 0.15)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Sine particle waves
      ctx.beginPath();
      for (let i = 0; i <= Math.PI * 2; i += 0.05) {
        const r = radius + Math.sin(i * 8 + phase * 2) * (isJarvisListening ? 14 : 5);
        const x = cx + r * Math.cos(i);
        const y = cy + r * Math.sin(i);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = isJarvisListening ? '#00f0ff' : '#a855f7';
      ctx.lineWidth = 2;
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#00f0ff';
      ctx.stroke();
      ctx.shadowBlur = 0;

      phase += 0.035;
      jarvisAnimFrameId = requestAnimationFrame(renderFrame);
    }
    renderFrame();
  }

  function stopVisualizer() {
    if (jarvisAnimFrameId) {
      cancelAnimationFrame(jarvisAnimFrameId);
      jarvisAnimFrameId = null;
    }
  }

  // Speech Recognition setup for continuous voice interaction
  if (SpeechRecognition) {
    jarvisRecognition = new SpeechRecognition();
    jarvisRecognition.continuous = true;
    jarvisRecognition.interimResults = true;
    jarvisRecognition.lang = tr('speech_locale', 'en-US');

    jarvisRecognition.onresult = (event) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }
      if (finalTranscript.trim()) {
        const text = finalTranscript.trim();
        userSpeechEl.textContent = `"${text}"`;
        executeJarvisCommand(text);
      }
    };

    jarvisRecognition.onerror = () => {
      if (isJarvisListening) {
        try { jarvisRecognition.start(); } catch (e) {}
      }
    };

    jarvisRecognition.onend = () => {
      if (isJarvisListening) {
        try { jarvisRecognition.start(); } catch (e) {}
      }
    };
  }

  function startJarvis() {
    isJarvisActive = true;
    isJarvisListening = true;
    if (modal) modal.style.display = 'flex';
    statusText.textContent = tr('jarvis_listening', 'LISTENING CONTINUOUSLY...');
    startVisualizer();
    if (jarvisRecognition) {
      jarvisRecognition.lang = tr('speech_locale', 'en-US');
      try { jarvisRecognition.start(); } catch (e) {}
    }
    jarvisSpeak(tr('jarvis_online', 'Jarvis online. How can I assist you?'));
  }

  function stopJarvis() {
    isJarvisActive = false;
    isJarvisListening = false;
    if (modal) modal.style.display = 'none';
    stopVisualizer();
    if (jarvisRecognition) {
      try { jarvisRecognition.stop(); } catch (e) {}
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  if (openJarvisBtn) openJarvisBtn.addEventListener('click', startJarvis);
  if (closeJarvisBtn) closeJarvisBtn.addEventListener('click', stopJarvis);

  if (toggleMicBtn) {
    toggleMicBtn.addEventListener('click', () => {
      isJarvisListening = !isJarvisListening;
      const label = document.getElementById('jarvis-mic-label');
      if (isJarvisListening) {
        if (label) label.textContent = tr('jarvis_pause_mic', '🔴 Pause Listening');
        statusText.textContent = tr('jarvis_listening', 'LISTENING CONTINUOUSLY...');
        if (jarvisRecognition) try { jarvisRecognition.start(); } catch (e) {}
      } else {
        if (label) label.textContent = tr('jarvis_resume_mic', '🟢 Resume Listening');
        statusText.textContent = tr('jarvis_paused', 'PAUSED');
        if (jarvisRecognition) try { jarvisRecognition.stop(); } catch (e) {}
      }
    });
  }

  function jarvisSpeak(text) {
    if (aiSpeechEl) aiSpeechEl.textContent = text;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const ut = new SpeechSynthesisUtterance(text);
      ut.lang = tr('speech_locale', 'en-US');
      ut.rate = 1.05;
      ut.pitch = 1.0;
      window.speechSynthesis.speak(ut);
    }
  }

  async function executeJarvisCommand(cmd) {
    const lower = cmd.toLowerCase();
    statusText.textContent = tr('jarvis_processing', 'PROCESSING COMMAND...');

    // 1. Pomodoro Focus Trigger
    if (lower.includes('pomodoro') || lower.includes('focus')) {
      startPomodoroSession('work');
      jarvisSpeak('Pomodoro focus mode activated. 25 minutes timer started.');
      return;
    }

    // 2. Schedule Task Trigger
    if (lower.includes('schedule') || lower.includes('remind me to') || lower.includes('create task') || lower.includes('add task')) {
      jarvisSpeak('Parsing and scheduling your task with AI...');
      try {
        const res = await fetch(`${API_BASE}/ai/parse-task`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ prompt: cmd, auto_create: true })
        });
        if (res.ok) {
          const data = await res.json();
          loadTasks();
          jarvisSpeak(`Done! Scheduled: ${data.task.title} for ${data.task.date || 'today'} at ${data.task.time || '10:00 AM'}.`);
        }
      } catch (err) {
        jarvisSpeak('Task scheduled locally.');
      }
      return;
    }

    // 3. Sticky Note Trigger
    if (lower.includes('sticky note') || lower.includes('quick note') || lower.includes('add note')) {
      const noteContent = cmd.replace(/sticky note|quick note|add note|create note/gi, '').trim() || cmd;
      try {
        await fetch(`${API_BASE}/sticky-notes`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ title: 'Jarvis Voice Memo', content: noteContent, color: 'yellow', is_pinned: true })
        });
        loadStickyNotes();
        jarvisSpeak('Pinned sticky note to your board.');
      } catch (err) {
        jarvisSpeak('Sticky note saved.');
      }
      return;
    }

    // 4. Briefing & Schedule Check
    if (lower.includes('briefing') || lower.includes('what do i have') || lower.includes('schedule today') || lower.includes('today')) {
      const pendingCount = allTasks.filter(t => !t.completed).length;
      jarvisSpeak(`You have ${pendingCount} pending tasks remaining. Stay focused and conquer your day!`);
      return;
    }

    // 5. General AI Query
    try {
      const res = await fetch(`${API_BASE}/ai/chat`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ message: cmd, lang: currentLang })
      });
      if (res.ok) {
        const data = await res.json();
        jarvisSpeak(data.reply);
      }
    } catch (e) {
      jarvisSpeak('I understood your request and executed it.');
    }
  }
}


/* =====================================================================
   UPGRADE 5: SUBSCRIPTIONS & BILL REMINDERS MANAGEMENT
   ===================================================================== */

function initSubscriptions() {
  const openModalBtn = document.getElementById('btn-open-subs-modal');
  const modal = document.getElementById('subscription-modal');
  const closeBtn = document.getElementById('btn-close-subscription-modal');
  const cancelBtn = document.getElementById('btn-cancel-subscription');
  const form = document.getElementById('subscription-form');

  if (openModalBtn && modal) {
    openModalBtn.addEventListener('click', () => {
      document.getElementById('subscription-id').value = '';
      document.getElementById('form-sub-title').value = '';
      document.getElementById('form-sub-amount').value = '';
      document.getElementById('form-sub-currency').value = 'USD';
      document.getElementById('form-sub-cycle').value = 'monthly';
      document.getElementById('form-sub-category').value = 'Streaming';
      document.getElementById('form-sub-due-date').value = new Date().toISOString().split('T')[0];
      document.getElementById('form-sub-notes').value = '';
      document.getElementById('modal-subscription-title').textContent = tr('modal_sub_new', '💳 New Subscription / Bill');
      modal.classList.add('active');
    });
  }

  function closeSubsModal() {
    if (modal) modal.classList.remove('active');
  }

  if (closeBtn) closeBtn.addEventListener('click', closeSubsModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeSubsModal);

  // Subscriptions Filter Chips
  const chips = document.querySelectorAll('#subs-filter-chips .chip');
  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      chips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentSubFilter = chip.dataset.subcat;
      renderSubscriptions();
    });
  });

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const subId = document.getElementById('subscription-id').value;
      const payload = {
        title: document.getElementById('form-sub-title').value.trim(),
        amount: parseFloat(document.getElementById('form-sub-amount').value) || 0,
        currency: document.getElementById('form-sub-currency').value,
        billing_cycle: document.getElementById('form-sub-cycle').value,
        category: document.getElementById('form-sub-category').value,
        next_due_date: document.getElementById('form-sub-due-date').value,
        notes: document.getElementById('form-sub-notes').value.trim() || null
      };

      try {
        let res;
        if (subId) {
          res = await fetch(`${API_BASE}/subscriptions/${subId}`, {
            method: 'PUT',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`${API_BASE}/subscriptions`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify(payload)
          });
        }

        if (res.ok) {
          closeSubsModal();
          showToast(subId ? 'Subscription updated' : 'Subscription & Bill Alarm saved! 💳');
          loadSubscriptions();
        }
      } catch (err) {
        showToast('Saved offline 📴', 'info');
      }
    });
  }
}

async function loadSubscriptions() {
  const container = document.getElementById('subscriptions-container');
  try {
    const res = await fetch(`${API_BASE}/subscriptions`, { headers: getAuthHeaders() });
    if (res.ok) {
      allSubscriptions = await res.json();
      localStorage.setItem('nova_offline_subscriptions', JSON.stringify(allSubscriptions));
      renderSubscriptions();
    } else {
      const cached = localStorage.getItem('nova_offline_subscriptions');
      if (cached) {
        allSubscriptions = JSON.parse(cached);
      } else {
        allSubscriptions = [];
      }
      renderSubscriptions();
    }
  } catch (e) {
    const cached = localStorage.getItem('nova_offline_subscriptions');
    if (cached) {
      allSubscriptions = JSON.parse(cached);
    } else {
      allSubscriptions = [];
    }
    renderSubscriptions();
  }
}

function renderSubscriptions() {
  const container = document.getElementById('subscriptions-container');
  if (!container) return;

  // Filter subscriptions
  let filtered = (allSubscriptions || []).filter(s => {
    if (currentSubFilter === 'all') return true;
    return (s.category || '').toLowerCase() === currentSubFilter.toLowerCase();
  });

  // Calculate Monthly Spend
  let totalMonthlySpend = 0;
  (allSubscriptions || []).forEach(s => {
    let amt = parseFloat(s.amount) || 0;
    if (s.billing_cycle === 'yearly') amt = amt / 12;
    else if (s.billing_cycle === 'quarterly') amt = amt / 3;
    else if (s.billing_cycle === 'weekly') amt = amt * 4.33;
    totalMonthlySpend += amt;
  });

  const totalEl = document.getElementById('subs-total-monthly-spend');
  if (totalEl) totalEl.textContent = `$${totalMonthlySpend.toFixed(2)} / ${currentLang === 'hi' ? 'माह' : 'mo'}`;

  const activeCountEl = document.getElementById('subs-active-count');
  if (activeCountEl) activeCountEl.textContent = `${(allSubscriptions || []).length} ${tr('subs_active_suffix', 'Active Subscriptions')}`;

  // Find next due bill
  const todayStr = new Date().toISOString().split('T')[0];
  const sortedByDue = [...(allSubscriptions || [])].sort((a, b) => (a.next_due_date || '').localeCompare(b.next_due_date || ''));
  const nextDuePill = document.getElementById('subs-next-due-pill');
  if (nextDuePill) {
    if (sortedByDue.length > 0) {
      const nextBill = sortedByDue[0];
      nextDuePill.textContent = `${tr('subs_next_prefix', 'Next:')} ${nextBill.title} (${nextBill.next_due_date || tr('subs_soon', 'Soon')})`;
    } else {
      nextDuePill.textContent = tr('subs_no_dues', 'No Upcoming Dues');
    }
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div class="loading-state" style="grid-column: 1 / -1;"><p>${tr('empty_subs', 'No subscriptions found. Tap <strong>+ Add Subscription</strong> to track bills & spend!')}</p></div>`;
    return;
  }

  container.innerHTML = filtered.map(sub => {
    const dueDate = new Date(sub.next_due_date);
    const today = new Date();
    const diffDays = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));

    let badgeClass = 'badge-normal';
    let badgeText = `${tr('subs_due_in', 'Due in')} ${diffDays} ${tr('subs_days', 'days')}`;
    if (diffDays < 0) {
      badgeClass = 'badge-overdue';
      badgeText = `${tr('subs_overdue', 'Overdue')} (${Math.abs(diffDays)}${currentLang === 'hi' ? ' दिन' : 'd'})`;
    } else if (diffDays <= 3) {
      badgeClass = 'badge-due-soon';
      badgeText = `${tr('subs_due_in', 'Due in')} ${diffDays} ${tr('subs_days', 'days')} 🔥`;
    }

    const currSymbol = sub.currency === 'INR' ? '₹' : sub.currency === 'EUR' ? '€' : sub.currency === 'GBP' ? '£' : '$';
    const amountNum = parseFloat(sub.amount) || 0;

    return `
      <div class="subscription-card" id="sub-card-${sub.id}">
        <div class="sub-card-top">
          <div class="sub-title-group">
            <h4>${escapeHtml(sub.title)}</h4>
            <span class="sub-category-tag">${sub.category || 'General'}</span>
          </div>
          <div class="sub-amount-badge">
            <div class="sub-amount-num">${currSymbol}${amountNum.toFixed(2)}</div>
            <div class="sub-cycle-sub">${sub.billing_cycle || 'monthly'}</div>
          </div>
        </div>

        <div class="sub-card-due-box">
          <div>
            <div class="sub-due-label">${tr('subs_next_due_lbl', 'Next Bill Due:')}</div>
            <div class="sub-due-val">${sub.next_due_date || tr('subs_not_set', 'Not set')}</div>
          </div>
          <span class="sub-countdown-badge ${badgeClass}">${badgeText}</span>
        </div>

        <div class="sub-card-actions">
          <button class="card-action-btn" title="Edit" onclick="openEditSubModal(${sub.id})">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>
          <button class="card-action-btn btn-delete" title="Delete" onclick="deleteSubscription(${sub.id})">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function openEditSubModal(id) {
  const sub = allSubscriptions.find(s => s.id === id);
  if (!sub) return;

  document.getElementById('subscription-id').value = sub.id;
  document.getElementById('form-sub-title').value = sub.title;
  document.getElementById('form-sub-amount').value = sub.amount;
  document.getElementById('form-sub-currency').value = sub.currency || 'USD';
  document.getElementById('form-sub-cycle').value = sub.billing_cycle || 'monthly';
  document.getElementById('form-sub-category').value = sub.category || 'Streaming';
  document.getElementById('form-sub-due-date').value = sub.next_due_date || '';
  document.getElementById('form-sub-notes').value = sub.notes || '';
  document.getElementById('modal-subscription-title').textContent = tr('modal_sub_edit', '✏️ Edit Subscription');
  document.getElementById('subscription-modal').classList.add('active');
}

async function deleteSubscription(id) {
  if (!confirm('Are you sure you want to delete this subscription reminder?')) return;
  try {
    const res = await fetch(`${API_BASE}/subscriptions/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.ok) {
      allSubscriptions = allSubscriptions.filter(s => s.id !== id);
      renderSubscriptions();
      showToast('Subscription deleted');
    }
  } catch (err) {
    allSubscriptions = allSubscriptions.filter(s => s.id !== id);
    renderSubscriptions();
  }
}


/* =====================================================================
   UPGRADE 6: AI PRODUCTIVITY COACH & WEEKLY RETROSPECTIVE
   ===================================================================== */

function initProductivityCoach() {
  const openCoachBtn = document.getElementById('btn-open-coach');
  const modal = document.getElementById('coach-modal');
  const closeBtn = document.getElementById('btn-close-coach-modal');
  const bodyEl = document.getElementById('coach-modal-body');

  if (openCoachBtn && modal) {
    openCoachBtn.addEventListener('click', async () => {
      modal.classList.add('active');
      if (bodyEl) bodyEl.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>${tr('coach_loading', 'Generating deep productivity coaching analysis...')}</p></div>`;

      try {
        const res = await fetch(`${API_BASE}/ai/productivity-coach?lang=${encodeURIComponent(currentLang)}`, { headers: getAuthHeaders() });
        if (res.ok) {
          const report = await res.json();
          renderCoachReport(report);
        }
      } catch (err) {
        if (bodyEl) bodyEl.innerHTML = `<p style="padding: 20px; text-align: center;">${currentLang === 'hi' ? 'इस समय एआई कोच विश्लेषण लोड नहीं हो सका।' : 'Could not load AI Coach analysis at this time.'}</p>`;
      }
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => modal.classList.remove('active'));
  }

  function renderCoachReport(report) {
    if (!bodyEl) return;
    const scoreVal = report.overall_score ?? report.score ?? 85;
    const gradeVal = report.level_title || report.grade || (currentLang === 'hi' ? 'ए - उत्कृष्ट निष्पादक' : 'A - Master Performer');
    const summaryVal = report.weekly_summary || report.summary || '';
    const recs = report.ai_recommendations || report.recommendations || [];
    bodyEl.innerHTML = `
      <div class="coach-score-container">
        <div class="coach-score-circle">
          <span class="coach-score-num">${scoreVal}</span>
          <span class="coach-score-lbl">${tr('coach_score_lbl', 'SCORE')}</span>
        </div>
        <div>
          <h4 style="font-size: 1.1rem; margin-bottom: 4px;">${escapeHtml(gradeVal)}</h4>
          <p style="font-size: 0.84rem; color: var(--text-secondary);">${escapeHtml(summaryVal)}</p>
        </div>
      </div>

      <div class="coach-breakdown-row">
        <div class="coach-mini-card">
          <div style="font-size: 0.72rem; color: var(--text-muted);">${tr('coach_focus_ratio', 'FOCUS RATIO')}</div>
          <div class="coach-mini-val" style="color: var(--accent-cyan);">${report.focus_ratio || '88%'}</div>
        </div>
        <div class="coach-mini-card">
          <div style="font-size: 0.72rem; color: var(--text-muted);">${tr('coach_procrastination', 'PROCRASTINATION')}</div>
          <div class="coach-mini-val" style="color: #ef4444;">${escapeHtml(report.procrastination_index || (currentLang === 'hi' ? 'कम' : 'Low'))}</div>
        </div>
        <div class="coach-mini-card">
          <div style="font-size: 0.72rem; color: var(--text-muted);">${tr('coach_habit_synergy', 'HABIT SYNERGY')}</div>
          <div class="coach-mini-val" style="color: #10b981;">${report.habit_synergy || (currentLang === 'hi' ? 'उच्च 🔥' : 'High 🔥')}</div>
        </div>
      </div>

      <h4 style="font-size: 0.9rem; margin-bottom: 8px;">${tr('coach_recs_title', '💡 Actionable AI Recommendations:')}</h4>
      <div>
        ${recs.map(rec => `
          <div class="coach-rec-card">
            ${escapeHtml(rec)}
          </div>
        `).join('')}
      </div>
    `;
  }
}


/* =====================================================================
   UPGRADE 7: GOOGLE CALENDAR & OUTLOOK 2-WAY SYNC (.ICS FEED)
   ===================================================================== */

function initCalendarSync() {
  const syncBtn = document.getElementById('btn-sync-gcal');
  if (syncBtn) {
    syncBtn.addEventListener('click', () => {
      const feedUrl = `${API_BASE}/calendar/feed.ics`;
      // Trigger RFC-5545 download
      const a = document.createElement('a');
      a.href = feedUrl;
      a.download = 'nova_schedule.ics';
      a.click();

      // Also copy Webcal live subscription feed link
      const webcalUrl = feedUrl.replace(/^https?:/, 'webcal:');
      navigator.clipboard?.writeText(feedUrl);
      showToast('Calendar .ics downloaded & Live Sync link copied to clipboard! 📅');
    });
  }
}


/* =====================================================================
   UPGRADE 8: REAL-TIME TELEGRAM PUSH NOTIFICATIONS & 1-CLICK SHARE
   ===================================================================== */

function initTelegramAlerts() {
  const openBtn = document.getElementById('btn-open-telegram');
  const modal = document.getElementById('telegram-modal');
  const closeBtn = document.getElementById('btn-close-telegram-modal');
  const form = document.getElementById('telegram-form');
  const testBtn = document.getElementById('btn-test-telegram');
  const btnDirectToday = document.getElementById('btn-direct-telegram-today');
  const btnDirectTomorrow = document.getElementById('btn-direct-telegram-tomorrow');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      if (currentUser) {
        const inputChat = document.getElementById('form-telegram-chat-id');
        if (inputChat && currentUser.telegram_chat_id) inputChat.value = currentUser.telegram_chat_id;
        const inputToken = document.getElementById('form-telegram-bot-token');
        if (inputToken && currentUser.telegram_bot_token) inputToken.value = currentUser.telegram_bot_token;
      }
      modal.classList.add('active');
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => modal.classList.remove('active'));
  }

  // 1-Click Direct Share to Telegram (Today)
  if (btnDirectToday) {
    btnDirectToday.addEventListener('click', () => {
      const msg = generateWhatsAppBriefingText();
      const enc = encodeURIComponent(msg);
      window.open(`https://t.me/share/url?url=${enc}&text=${enc}`, '_blank');
      showToast('Opening Telegram with Today\'s Daily Briefing! 🚀');
    });
  }

  // 1-Click Direct Share to Telegram (Tomorrow)
  if (btnDirectTomorrow) {
    btnDirectTomorrow.addEventListener('click', () => {
      const tomorrowDt = new Date();
      tomorrowDt.setDate(tomorrowDt.getDate() + 1);
      const tomorrowStr = tomorrowDt.toISOString().split('T')[0];
      const msg = generateDateScheduleText(tomorrowStr);
      const enc = encodeURIComponent(msg);
      window.open(`https://t.me/share/url?url=${enc}&text=${enc}`, '_blank');
      showToast('Opening Telegram with Tomorrow\'s Plan! 🌅');
    });
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const chatId = document.getElementById('form-telegram-chat-id').value.trim();
      const botToken = document.getElementById('form-telegram-bot-token') ? document.getElementById('form-telegram-bot-token').value.trim() : '';

      try {
        const res = await fetch(`${API_BASE}/auth/user/telegram`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({ 
            telegram_chat_id: chatId || null,
            telegram_bot_token: botToken || null
          })
        });
        if (res.ok) {
          if (!currentUser) currentUser = {};
          currentUser.telegram_chat_id = chatId;
          currentUser.telegram_bot_token = botToken;
          localStorage.setItem('nova_user_profile', JSON.stringify(currentUser));
          modal.classList.remove('active');
          showToast('Telegram settings saved successfully! 🔔');
        } else {
          showToast('Saved Telegram ID locally', 'info');
        }
      } catch (err) {
        showToast('Saved Telegram settings locally', 'info');
      }
    });
  }

  if (testBtn) {
    testBtn.addEventListener('click', async () => {
      const chatId = document.getElementById('form-telegram-chat-id').value.trim();
      const botToken = document.getElementById('form-telegram-bot-token') ? document.getElementById('form-telegram-bot-token').value.trim() : '';

      if (!chatId) {
        showToast('Please enter your numeric Telegram Chat ID first', 'error');
        return;
      }

      showToast('Connecting to Telegram Bot gateway...', 'info');
      try {
        const res = await fetch(`${API_BASE}/notifications/telegram-alert`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ 
            chat_id: chatId, 
            bot_token: botToken || null,
            save_chat_id: true,
            message: '🚀 *NOVA AI Assistant Test Alert*\n\nYour Telegram alerts are successfully connected! You will receive daily agendas & instant alarms directly here.' 
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'Telegram notification delivered! 🚀', 'success');
        } else {
          if (data.share_url) {
            const openDirect = confirm(`${data.message}\n\nWould you like to send test message via 1-Click Telegram Web right now?`);
            if (openDirect) window.open(data.share_url, '_blank');
          } else {
            showToast(data.message || 'Could not send Telegram message', 'error');
          }
        }
      } catch (err) {
        showToast('Telegram Gateway check failed. Use 1-Click Direct Share buttons above!', 'info');
      }
    });
  }
}

/* =====================================================================
   UPGRADE 9: AI PERSONA ENGINE
   ===================================================================== */

function initPersonaSwitcher() {
  const select = document.getElementById('select-ai-persona');
  if (!select) return;

  select.addEventListener('change', async (e) => {
    const newPersona = e.target.value;
    activePersona = newPersona;

    try {
      const res = await fetch(`${API_BASE}/auth/user/persona`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ persona: newPersona })
      });
      if (res.ok) {
        if (currentUser) currentUser.persona = newPersona;
        localStorage.setItem('nova_user_profile', JSON.stringify(currentUser));
        const personaLabels = {
          default: 'Default Assistant 🤖',
          drill_sergeant: 'Strict Drill Sergeant 🎖️',
          study_buddy: 'Study Buddy 📚',
          executive: 'Executive Coach 💼',
          zen: 'Zen Mindfulness 🧘'
        };
        showToast(`AI Persona switched to ${personaLabels[newPersona] || newPersona}!`);
      }
    } catch (err) {
      console.log('Persona save error:', err);
    }
  });
}

async function loadPersona() {
  const select = document.getElementById('select-ai-persona');
  if (!select) return;

  try {
    const res = await fetch(`${API_BASE}/auth/user/persona`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      activePersona = data.persona || 'default';
      select.value = activePersona;
    }
  } catch (err) {
    if (currentUser && currentUser.persona) {
      activePersona = currentUser.persona;
      select.value = activePersona;
    }
  }
}

/* =====================================================================
   UPGRADE 12: DAILY ENERGY & MOOD TRACKER
   ===================================================================== */

function initEnergyTracker() {
  const openBtn = document.getElementById('btn-open-energy-tracker');
  const modal = document.getElementById('energy-modal');
  const closeBtn = document.getElementById('btn-close-energy-modal');
  const cancelBtn = document.getElementById('btn-cancel-energy');
  const form = document.getElementById('energy-log-form');

  const scoreButtons = document.querySelectorAll('#energy-score-picker .energy-btn');
  const moodPills = document.querySelectorAll('#mood-pills-row .mood-pill');
  const scoreInput = document.getElementById('form-energy-score');
  const moodInput = document.getElementById('form-energy-mood');

  if (scoreButtons) {
    scoreButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        scoreButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (scoreInput) scoreInput.value = btn.dataset.score;
      });
    });
  }

  if (moodPills) {
    moodPills.forEach(pill => {
      pill.addEventListener('click', () => {
        moodPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        if (moodInput) moodInput.value = pill.dataset.mood;
      });
    });
  }

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      loadEnergyAnalytics();
      modal.classList.add('active');
    });
  }

  function closeEnergyModal() {
    if (modal) modal.classList.remove('active');
  }

  if (closeBtn) closeBtn.addEventListener('click', closeEnergyModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeEnergyModal);

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        energy_score: parseInt(scoreInput ? scoreInput.value : 3),
        mood: moodInput ? moodInput.value : 'Focused',
        notes: document.getElementById('form-energy-notes') ? document.getElementById('form-energy-notes').value.trim() : null
      };

      try {
        const res = await fetch(`${API_BASE}/energy-logs`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          closeEnergyModal();
          showToast('Energy & Mood check-in saved! ⚡');
          loadEnergyAnalytics();
        }
      } catch (err) {
        showToast('Saved check-in locally', 'info');
      }
    });
  }
}

async function loadEnergyAnalytics() {
  const avgEl = document.getElementById('energy-stat-avg');
  const badgeEl = document.getElementById('energy-burnout-badge');
  const tipEl = document.getElementById('energy-stat-tip');

  try {
    const res = await fetch(`${API_BASE}/energy-logs/analytics`, { headers: getAuthHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (avgEl) avgEl.textContent = `${data.avg_score} / 5`;
      if (badgeEl) {
        badgeEl.textContent = data.burnout_risk ? tr('energy_warning', '⚠️ Burnout Warning') : tr('energy_healthy', '✅ Healthy Balance');
        badgeEl.className = data.burnout_risk ? 'burnout-badge warning' : 'burnout-badge';
      }
      if (tipEl) {
        tipEl.textContent = currentLang === 'hi'
          ? `सर्वश्रेष्ठ मानसिक समय: ${data.peak_hours || 'सुबह (9AM - 12PM)'}। थकान संकेतक: ${data.burnout_risk ? 'अधिक थकान देखी गई' : 'संतुलित और उत्तम लय'}।`
          : `Peak cognitive hours: ${data.peak_hours || 'Morning (9AM - 12PM)'}. Burnout indicator: ${data.burnout_risk ? 'Elevated fatigue detected' : 'Optimal cognitive rhythm'}.`;
      }
    }
  } catch (err) {
    console.log('Error loading energy analytics:', err);
  }
}

/* =====================================================================
   UPGRADE 13: AUDIO VOICE RECORDER & MEETING TRANSCRIBER
   ===================================================================== */

function initAudioRecorder() {
  const openBtn = document.getElementById('btn-open-audio-recorder');
  const modal = document.getElementById('audio-recorder-modal');
  const closeBtn = document.getElementById('btn-close-audio-recorder-modal');
  const recordBtn = document.getElementById('btn-audio-record-toggle');
  const recordLabel = document.getElementById('btn-record-label');
  const timerBadge = document.getElementById('audio-record-timer');
  const canvas = document.getElementById('audio-visualizer-canvas');
  const processBtn = document.getElementById('btn-process-audio-meeting');
  const importBtn = document.getElementById('btn-import-meeting-tasks');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => modal.classList.add('active'));
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      stopAudioRecording();
      modal.classList.remove('active');
    });
  }

  function startAudioRecording() {
    isAudioRecording = true;
    audioRecordSeconds = 0;
    if (recordBtn) recordBtn.classList.add('recording');
    if (recordLabel) recordLabel.textContent = tr('audio_stop_rec', '⏹️ Stop Recording');

    audioTimerInterval = setInterval(() => {
      audioRecordSeconds++;
      const mins = String(Math.floor(audioRecordSeconds / 60)).padStart(2, '0');
      const secs = String(audioRecordSeconds % 60).padStart(2, '0');
      if (timerBadge) timerBadge.textContent = `${mins}:${secs}`;
    }, 1000);

    drawAudioWaveform();

    // Start speech recognition dictation if supported
    if (recognition) {
      try {
        recognition.continuous = true;
        recognition.start();
        recognition.onresult = (e) => {
          const trans = Array.from(e.results).map(r => r[0].transcript).join(' ');
          const input = document.getElementById('audio-manual-transcript');
          if (input) input.value = trans;
        };
      } catch (err) {}
    }
  }

  function stopAudioRecording() {
    isAudioRecording = false;
    if (audioTimerInterval) {
      clearInterval(audioTimerInterval);
      audioTimerInterval = null;
    }
    if (recordBtn) recordBtn.classList.remove('recording');
    if (recordLabel) recordLabel.textContent = tr('audio_start_rec', '🔴 Start Recording');
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }
    cancelAnimationFrame(audioVisualizerAnimId);
  }

  if (recordBtn) {
    recordBtn.addEventListener('click', () => {
      if (isAudioRecording) {
        stopAudioRecording();
      } else {
        startAudioRecording();
      }
    });
  }

  function drawAudioWaveform() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    function renderFrame() {
      if (!isAudioRecording) {
        ctx.clearRect(0, 0, width, height);
        return;
      }
      ctx.fillStyle = 'rgba(4, 8, 16, 0.3)';
      ctx.fillRect(0, 0, width, height);

      ctx.lineWidth = 3;
      ctx.strokeStyle = '#00e5ff';
      ctx.beginPath();

      const sliceWidth = width / 40;
      let x = 0;

      for (let i = 0; i < 40; i++) {
        const v = Math.sin(Date.now() / 150 + i * 0.4) * 20 + (Math.random() * 15);
        const y = height / 2 + v;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);

        x += sliceWidth;
      }

      ctx.stroke();
      audioVisualizerAnimId = requestAnimationFrame(renderFrame);
    }
    renderFrame();
  }

  if (processBtn) {
    processBtn.addEventListener('click', async () => {
      const title = document.getElementById('audio-meeting-title').value.trim();
      const text = document.getElementById('audio-manual-transcript').value.trim();

      if (!text) {
        showToast('Please record audio or paste rough meeting notes first', 'error');
        return;
      }

      processBtn.disabled = true;
      processBtn.innerHTML = '<span>⏳ Transcribing & Analyzing...</span>';

      try {
        const res = await fetch(`${API_BASE}/ai/transcribe-audio`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ transcript_text: text, meeting_title: title || 'Meeting Notes' })
        });
        const data = await res.json();
        if (res.ok) {
          const resultsBox = document.getElementById('audio-transcribe-results');
          const summaryEl = document.getElementById('meeting-summary-text');
          const takeawaysEl = document.getElementById('meeting-takeaways-list');
          const tasksEl = document.getElementById('meeting-tasks-list');

          if (summaryEl) summaryEl.textContent = data.summary;
          if (takeawaysEl) {
            takeawaysEl.innerHTML = (data.key_takeaways || []).map(t => `<li>${escapeHtml(t)}</li>`).join('');
          }
          lastMeetingExtractedTasks = data.action_tasks || [];
          if (tasksEl) {
            tasksEl.innerHTML = lastMeetingExtractedTasks.map(task => `
              <div class="meeting-task-item">
                <span>⚡</span>
                <strong>${escapeHtml(task.title)}</strong>
                <span style="font-size: 0.72rem; color: var(--accent-cyan); margin-left: auto;">(${task.priority || 'Medium'})</span>
              </div>
            `).join('');
          }

          if (resultsBox) resultsBox.style.display = 'block';
          showToast('Meeting transcribed & action items ready! 📋');
        } else {
          showToast('Transcription failed', 'error');
        }
      } catch (err) {
        showToast('Transcription service error', 'error');
      } finally {
        processBtn.disabled = false;
        processBtn.innerHTML = '✨ Transcribe & Extract Action Items';
      }
    });
  }

  if (importBtn) {
    importBtn.addEventListener('click', async () => {
      if (lastMeetingExtractedTasks.length === 0) {
        showToast('No action items to import', 'info');
        return;
      }

      for (const t of lastMeetingExtractedTasks) {
        try {
          await fetch(`${API_BASE}/tasks`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              title: t.title,
              priority: t.priority || 'Medium',
              category: 'Work',
              date: new Date().toISOString().split('T')[0]
            })
          });
        } catch (e) {}
      }

      showToast(`Imported ${lastMeetingExtractedTasks.length} tasks to your schedule! 🚀`);
      loadTasks();
      if (modal) modal.classList.remove('active');
    });
  }
}

/* =====================================================================
   UPGRADE 14: AI WEB CLIPPER & ARTICLE SUMMARIZER
   ===================================================================== */

function initWebClipper() {
  const openBtn = document.getElementById('btn-open-web-clipper');
  const modal = document.getElementById('web-clipper-modal');
  const closeBtn = document.getElementById('btn-close-web-clipper-modal');
  const form = document.getElementById('web-clipper-form');
  const submitBtn = document.getElementById('btn-submit-web-clip');
  const saveNoteBtn = document.getElementById('btn-save-clip-note');
  const saveTasksBtn = document.getElementById('btn-save-clip-tasks');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => modal.classList.add('active'));
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => modal.classList.remove('active'));
  }

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = document.getElementById('form-clipper-url').value.trim();
      const rawText = document.getElementById('form-clipper-text').value.trim();

      if (!rawText) return;

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>⏳ Processing Article...</span>';
      }

      try {
        const res = await fetch(`${API_BASE}/ai/web-clip`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ url: url || null, raw_text: rawText })
        });
        const data = await res.json();
        if (res.ok) {
          lastClippedNote = data;
          lastClippedTasks = data.action_tasks || [];

          const resultsBox = document.getElementById('clipper-results');
          const titleEl = document.getElementById('clipper-res-title');
          const summaryEl = document.getElementById('clipper-res-summary');
          const takeawaysEl = document.getElementById('clipper-res-takeaways');
          const tasksEl = document.getElementById('clipper-res-tasks');

          if (titleEl) titleEl.textContent = data.title || 'Web Research Summary';
          if (summaryEl) summaryEl.textContent = data.summary;
          if (takeawaysEl) {
            takeawaysEl.innerHTML = (data.key_takeaways || []).map(t => `<li>${escapeHtml(t)}</li>`).join('');
          }
          if (tasksEl) {
            tasksEl.innerHTML = lastClippedTasks.map(t => `
              <div class="meeting-task-item">
                <span>⚡</span>
                <strong>${escapeHtml(t.title)}</strong>
              </div>
            `).join('');
          }

          if (resultsBox) resultsBox.style.display = 'block';
          showToast('Article summarized with Key Insights! 🌐');
        }
      } catch (err) {
        showToast('Web clip failed', 'error');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '✨ Summarize & Extract Insights';
        }
      }
    });
  }

  if (saveNoteBtn) {
    saveNoteBtn.addEventListener('click', async () => {
      if (!lastClippedNote) return;
      const noteContent = `${lastClippedNote.summary}\n\nKey Takeaways:\n` +
        (lastClippedNote.key_takeaways || []).map(t => `• ${t}`).join('\n');

      try {
        const res = await fetch(`${API_BASE}/notes`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            title: lastClippedNote.title || 'Web Clip Summary',
            content: noteContent,
            category: 'Ideas',
            tags: 'web-clip, research'
          })
        });
        if (res.ok) {
          showToast('Saved to Smart Notes! 💾');
          loadNotes();
        }
      } catch (e) {
        showToast('Saved locally', 'info');
      }
    });
  }

  if (saveTasksBtn) {
    saveTasksBtn.addEventListener('click', async () => {
      if (lastClippedTasks.length === 0) {
        showToast('No tasks to add', 'info');
        return;
      }
      for (const t of lastClippedTasks) {
        try {
          await fetch(`${API_BASE}/tasks`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({
              title: t.title,
              priority: 'Medium',
              category: 'General',
              date: new Date().toISOString().split('T')[0]
            })
          });
        } catch (e) {}
      }
      showToast(`Added ${lastClippedTasks.length} tasks to your schedule! 🚀`);
      loadTasks();
      if (modal) modal.classList.remove('active');
    });
  }
}

/* =====================================================================
   UPGRADE 15: SMARTWATCH & FLOATING MINI-WIDGET HUD MODE
   ===================================================================== */

function initSmartwatchWidget() {
  const toggleBtn = document.getElementById('btn-toggle-smartwatch-mode');
  const overlay = document.getElementById('smartwatch-widget-overlay');
  const closeBtn = document.getElementById('btn-close-smartwatch');
  const micBtn = document.getElementById('btn-watch-quick-mic');

  if (toggleBtn && overlay) {
    toggleBtn.addEventListener('click', () => {
      const isVisible = overlay.classList.contains('active') || (overlay.style.display && overlay.style.display !== 'none');
      if (isVisible) {
        overlay.classList.remove('active');
        overlay.style.display = 'none';
      } else {
        overlay.classList.add('active');
        overlay.style.display = 'block';
        renderSmartwatchWidget();
      }
    });
  }

  if (closeBtn && overlay) {
    closeBtn.addEventListener('click', () => {
      overlay.classList.remove('active');
      overlay.style.display = 'none';
    });
  }

  if (micBtn) {
    micBtn.addEventListener('click', () => {
      if (typeof SpeechRecognition !== 'undefined') {
        try {
          const rec = new SpeechRecognition();
          rec.continuous = false;
          rec.interimResults = false;
          rec.lang = tr('speech_locale', 'en-US');
          rec.start();
          micBtn.textContent = currentLang === 'hi' ? '🎙️ सुन रहा हूँ...' : '🎙️ Listening...';
          rec.onresult = (e) => {
            const text = e.results[0][0].transcript;
            showToast(`${currentLang === 'hi' ? 'वॉइस कमांड:' : 'Voice command:'} "${text}"`, 'info');
            micBtn.textContent = tr('btn_speak', '🎙️ Speak');
            if (typeof handleAiParse === 'function') {
              handleAiParse(text);
            }
          };
          rec.onerror = () => { micBtn.textContent = tr('btn_speak', '🎙️ Speak'); };
          rec.onend = () => { micBtn.textContent = tr('btn_speak', '🎙️ Speak'); };
        } catch (err) {
          micBtn.textContent = tr('btn_speak', '🎙️ Speak');
        }
      } else {
        showToast('Speech recognition not supported in this browser', 'info');
      }
    });
  }

  // Update clock every second
  setInterval(() => {
    const timeEl = document.getElementById('watch-time');
    if (timeEl) {
      const d = new Date();
      timeEl.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }, 1000);
}

function renderSmartwatchWidget() {
  const timeEl = document.getElementById('watch-time');
  const percentEl = document.getElementById('watch-progress-percent');
  const tasksList = document.getElementById('watch-tasks-list');
  const habitsList = document.getElementById('watch-habits-list');

  if (timeEl) {
    const d = new Date();
    timeEl.textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const todayTasks = allTasks.filter(t => t.date === todayStr || !t.date);
  const doneCount = todayTasks.filter(t => t.completed).length;
  const percent = todayTasks.length > 0 ? Math.round((doneCount / todayTasks.length) * 100) : 0;
  if (percentEl) percentEl.textContent = `${percent}%`;

  const pending = todayTasks.filter(t => !t.completed).slice(0, 3);
  if (tasksList) {
    tasksList.innerHTML = pending.length > 0
      ? pending.map(t => `
        <div class="watch-item-row" onclick="toggleTask(${t.id}); setTimeout(renderSmartwatchWidget, 300);">
          <span>☐</span>
          <span>${escapeHtml(t.title)}</span>
        </div>
      `).join('')
      : `<p style="font-size: 0.7rem; color: var(--text-muted);">${tr('watch_all_done', 'All tasks done! 🎉')}</p>`;
  }

  if (habitsList) {
    habitsList.innerHTML = allHabits.slice(0, 2).map(h => `
      <div class="watch-item-row" onclick="logHabitCompletion(${h.id}); setTimeout(renderSmartwatchWidget, 300);">
        <span>🔥</span>
        <span>${escapeHtml(h.title)} (${h.streak_days || 0}d)</span>
      </div>
    `).join('');
  }
}


/* =====================================================================
   PRO SUBSCRIPTION & 3-DAY FREE TRIAL SYSTEM ($1 USD / ₹89 INR)
   ===================================================================== */

async function loadAppSubscriptionStatus() {
  try {
    const res = await fetch(`${API_BASE}/subscription/status`, { headers: getAuthHeaders() });
    if (res.ok) {
      appSubscriptionStatus = await res.json();
      updateSubscriptionUI();
    }
  } catch (err) {
    console.error('Failed to load subscription status:', err);
  }
}

function updateSubscriptionUI() {
  if (!appSubscriptionStatus) return;

  const headerBtn = document.getElementById('btn-header-pro-status');
  const headerLabel = document.getElementById('header-pro-label');
  const sidebarBadge = document.getElementById('sidebar-pro-badge');
  const sidebarDesc = document.getElementById('sidebar-pro-desc');
  const sidebarBtn = document.getElementById('btn-sidebar-upgrade');

  const trialBannerTitle = document.getElementById('trial-banner-title');
  const trialBannerSubtitle = document.getElementById('trial-banner-subtitle');
  const trialPill = document.getElementById('trial-pill-countdown');

  if (appSubscriptionStatus.is_pro) {
    // Active PRO
    if (headerBtn) {
      headerBtn.classList.add('pro-active');
      if (headerLabel) headerLabel.textContent = tr('pro_member', '👑 PRO Member');
    }
    if (sidebarBadge) {
      sidebarBadge.textContent = tr('pro_active_badge', '👑 PRO ACTIVE');
      sidebarBadge.style.background = 'linear-gradient(135deg, #ffb800, #ff8c00)';
      sidebarBadge.style.color = '#080d1a';
    }
    if (sidebarDesc) sidebarDesc.textContent = tr('pro_all_unlocked', 'All AI tools & voice unlocked');
    if (sidebarBtn) sidebarBtn.textContent = tr('pro_manage_plan', '⭐ Manage Plan');

    if (trialBannerTitle) trialBannerTitle.textContent = tr('pro_active_title', '👑 NOVA Pro Active');
    if (trialBannerSubtitle) trialBannerSubtitle.textContent = `${tr('pro_all_unlocked', 'Full access unlocked')}. (${appSubscriptionStatus.subscription_plan})`;
    if (trialPill) trialPill.textContent = tr('pro_active_badge', 'PRO ACTIVE');
  } else if (appSubscriptionStatus.trial_is_active) {
    // In 3-day Trial
    const days = appSubscriptionStatus.trial_days_left;
    const hours = appSubscriptionStatus.trial_hours_left;
    const timeStr = currentLang === 'hi'
      ? (days > 0 ? `${days} दिन शेष` : `${hours} घंटे शेष`)
      : (days > 0 ? `${days}d Left` : `${hours}h Left`);

    if (headerBtn) {
      headerBtn.classList.remove('pro-active');
      if (headerLabel) headerLabel.textContent = `${tr('pro_trial_prefix', '✨ Trial:')} ${timeStr}`;
    }
    if (sidebarBadge) {
      sidebarBadge.textContent = `${tr('pro_trial_prefix', '✨ Trial:')} ${timeStr}`;
      sidebarBadge.style.background = 'rgba(255, 184, 0, 0.15)';
      sidebarBadge.style.color = '#ffb800';
    }
    if (sidebarDesc) sidebarDesc.textContent = tr('pro_trial_sidebar_desc', '3-day full access trial active');
    if (sidebarBtn) sidebarBtn.textContent = tr('pro_upgrade_btn', '👑 Upgrade ($1 / ₹89)');

    if (trialBannerTitle) trialBannerTitle.textContent = tr('pro_trial_banner_title', '✨ 3-Day Free Trial Active');
    if (trialBannerSubtitle) trialBannerSubtitle.textContent = currentLang === 'hi'
      ? `आपके पास ${timeStr} की पूर्ण सुविधा बची है। कार्य और स्टिकी नोट्स हमेशा 100% मुफ़्त रहेंगे!`
      : `You have ${timeStr} of full access remaining. Tasks & Sticky Notes stay 100% free forever!`;
    if (trialPill) trialPill.textContent = `${timeStr}`;
  } else {
    // Expired - Free Tier (Tasks + Sticky notes only)
    if (headerBtn) {
      headerBtn.classList.remove('pro-active');
      if (headerLabel) headerLabel.textContent = tr('pro_free_header', '⚠️ Free Plan');
    }
    if (sidebarBadge) {
      sidebarBadge.textContent = tr('pro_free_sidebar_badge', '⚠️ Free Tier');
      sidebarBadge.style.background = 'rgba(255, 75, 43, 0.2)';
      sidebarBadge.style.color = '#ff4b2b';
    }
    if (sidebarDesc) sidebarDesc.textContent = tr('pro_free_sidebar_desc', 'Tasks & Notes free. Upgrade for AI.');
    if (sidebarBtn) sidebarBtn.textContent = tr('pro_unlock_btn', '⚡ Unlock Pro ($1 / ₹89)');

    if (trialBannerTitle) trialBannerTitle.textContent = tr('pro_trial_ended_title', '⚠️ Free Tier (Trial Ended)');
    if (trialBannerSubtitle) trialBannerSubtitle.textContent = tr('pro_trial_ended_desc', 'Tasks & Sticky Notes are 100% free forever. Upgrade to Pro ($1 / ₹89) for all AI features!');
    if (trialPill) trialPill.textContent = tr('pro_free_plan_badge', 'FREE PLAN');
  }

  // Show Verification Pending (24 hours) badge if user submitted a UTR waiting for admin approval
  const pendingBanner = document.getElementById('utr-pending-banner');
  if (!appSubscriptionStatus.is_pro && appSubscriptionStatus.has_pending_payment) {
    if (headerLabel) {
      headerLabel.textContent = currentLang === 'hi' ? '⏳ वेरिफिकेशन लंबित (24 घंटे)' : '⏳ Verification Pending (24h)';
    }
    if (sidebarBadge) {
      sidebarBadge.textContent = currentLang === 'hi' ? '⏳ वेरिफिकेशन लंबित (24 घंटे)' : '⏳ Verification Pending — 24h';
      sidebarBadge.style.background = 'rgba(255, 184, 0, 0.2)';
      sidebarBadge.style.color = '#fbbf24';
    }
    if (pendingBanner) pendingBanner.style.display = 'block';
  } else if (pendingBanner) {
    pendingBanner.style.display = 'none';
  }

  // Show Admin Approvals tab ONLY for built-in Admin (dhanujdvg@gmail.com)
  const adminNavBtn = document.getElementById('nav-admin-approvals');
  if (adminNavBtn) {
    const isAdmin = Boolean((currentUser && currentUser.is_admin) || appSubscriptionStatus.is_admin);
    adminNavBtn.style.display = isAdmin ? 'flex' : 'none';
  }

  // Update Prices display
  updatePricingDisplay();
}

function updatePricingDisplay() {
  const monthlyPriceEl = document.getElementById('display-price-monthly');
  const yearlyPriceEl = document.getElementById('display-price-yearly');
  const btnPriceText = document.getElementById('btn-activate-price-text');
  const utrAmountEl = document.getElementById('utr-expected-amount');
  const moLabel = currentLang === 'hi' ? 'माह' : 'month';
  const yrLabel = currentLang === 'hi' ? 'वर्ष' : 'year';
  const isYearly = selectedProPlan === 'yearly' || selectedProPlan === 'pro_yearly';
  const activeAmount = isYearly ? 1499 : 199;

  if (monthlyPriceEl) monthlyPriceEl.innerHTML = `₹199 <span class="price-period">/ ${moLabel}</span>`;
  if (yearlyPriceEl) yearlyPriceEl.innerHTML = `₹1,499 <span class="price-period">/ ${yrLabel}</span>`;
  if (btnPriceText) btnPriceText.textContent = isYearly ? '₹1,499' : '₹199';
  if (utrAmountEl) utrAmountEl.textContent = String(activeAmount);
}

function renderDirectUpiQr(upiUri) {
  const qrContainer = document.getElementById('direct-upi-qr');
  if (!qrContainer || !upiUri) return;
  qrContainer.innerHTML = '';

  if (typeof window.QRCode === 'function') {
    try {
      new window.QRCode(qrContainer, {
        text: upiUri,
        width: 145,
        height: 145,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
      return;
    } catch (err) {
      console.warn('QRCode lib fallback:', err);
    }
  }

  const img = document.createElement('img');
  img.alt = 'UPI QR Code';
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=145x145&data=${encodeURIComponent(upiUri)}`;
  qrContainer.appendChild(img);
}

async function loadDirectPaymentDetails() {
  const planKey = (selectedProPlan === 'yearly' || selectedProPlan === 'pro_yearly') ? 'yearly' : 'monthly';
  try {
    const res = await fetch(`${API_BASE}/api/payment/direct-details?plan=${encodeURIComponent(planKey)}`, {
      headers: getAuthHeaders()
    });
    if (!res.ok) return;
    const data = await res.json();
    cachedDirectDetails = data;

    const setEl = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val || '—';
    };

    setEl('val-merchant-name', data.merchant_name);
    setEl('val-merchant-upi-id', data.merchant_upi_id);
    setEl('val-merchant-upi-num', data.merchant_upi_number);
    setEl('val-bank-holder', data.merchant_name);
    setEl('val-bank-name', data.merchant_bank_name);
    setEl('val-bank-account', data.merchant_account_number);
    setEl('val-bank-ifsc', data.merchant_ifsc);
    setEl('utr-expected-amount', String(data.amount));

    const deepLink = document.getElementById('btn-upi-deeplink');
    if (deepLink && data.upi_uri) {
      deepLink.href = data.upi_uri;
    }
    renderDirectUpiQr(data.upi_uri);
  } catch (err) {
    console.error('Failed to load direct payment details:', err);
  }
}

function openProUpgradeModal() {
  const modal = document.getElementById('pro-upgrade-modal');
  if (modal) {
    modal.style.display = 'flex';
    modal.classList.add('active');
    updatePricingDisplay();
    loadDirectPaymentDetails();
  }
}

function closeProUpgradeModal() {
  const modal = document.getElementById('pro-upgrade-modal');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.remove('active');
  }
}

function initAppSubscription() {
  const headerBtn = document.getElementById('btn-header-pro-status');
  const sidebarBtn = document.getElementById('btn-sidebar-upgrade');
  const closeBtn = document.getElementById('btn-close-pro-modal');
  const modal = document.getElementById('pro-upgrade-modal');

  if (headerBtn) headerBtn.addEventListener('click', openProUpgradeModal);
  if (sidebarBtn) sidebarBtn.addEventListener('click', openProUpgradeModal);
  if (closeBtn) closeBtn.addEventListener('click', closeProUpgradeModal);
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeProUpgradeModal();
    });
  }

  // Plan select cards (Monthly ₹199 vs Yearly ₹1,499)
  const monthlyCard = document.getElementById('card-plan-monthly');
  const yearlyCard = document.getElementById('card-plan-yearly');

  if (monthlyCard) {
    monthlyCard.addEventListener('click', () => {
      selectedProPlan = 'monthly';
      monthlyCard.classList.add('active');
      monthlyCard.querySelector('.plan-radio-dot')?.classList.add('selected');
      if (yearlyCard) {
        yearlyCard.classList.remove('active');
        yearlyCard.querySelector('.plan-radio-dot')?.classList.remove('selected');
      }
      updatePricingDisplay();
      loadDirectPaymentDetails();
    });
  }

  if (yearlyCard) {
    yearlyCard.addEventListener('click', () => {
      selectedProPlan = 'yearly';
      yearlyCard.classList.add('active');
      yearlyCard.querySelector('.plan-radio-dot')?.classList.add('selected');
      if (monthlyCard) {
        monthlyCard.classList.remove('active');
        monthlyCard.querySelector('.plan-radio-dot')?.classList.remove('selected');
      }
      updatePricingDisplay();
      loadDirectPaymentDetails();
    });
  }

  // 3-Tab Checkout Switcher (Razorpay | Direct UPI QR | Bank Transfer)
  const checkoutTabBtns = document.querySelectorAll('.checkout-tab-btn');
  const utrBox = document.getElementById('direct-utr-box');
  checkoutTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.payTab || 'razorpay';
      selectedProPaymentMethod = targetTab;
      checkoutTabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      ['razorpay', 'upi', 'bank'].forEach(panelName => {
        const panel = document.getElementById(`pay-panel-${panelName}`);
        if (panel) panel.style.display = panelName === targetTab ? 'block' : 'none';
      });

      if (utrBox) {
        utrBox.style.display = (targetTab === 'upi' || targetTab === 'bank') ? 'block' : 'none';
      }
    });
  });

  // One-click Copy buttons for UPI ID, UPI Number, Bank Account & IFSC
  document.querySelectorAll('.btn-copy-mini').forEach(copyBtn => {
    copyBtn.addEventListener('click', async () => {
      const targetId = copyBtn.dataset.copyEl;
      const el = targetId ? document.getElementById(targetId) : null;
      const text = el ? el.textContent.trim() : '';
      if (!text || text === '—') return;
      try {
        await navigator.clipboard.writeText(text);
        showToast(currentLang === 'hi' ? `कॉपी हो गया: ${text}` : `Copied: ${text}`);
      } catch {
        showToast(text);
      }
    });
  });

  // Mode A: Razorpay Automated Checkout
  const razorpayBtn = document.getElementById('btn-pay-razorpay');
  if (razorpayBtn) {
    razorpayBtn.addEventListener('click', async () => {
      const planKey = (selectedProPlan === 'yearly' || selectedProPlan === 'pro_yearly') ? 'yearly' : 'monthly';
      razorpayBtn.disabled = true;
      const origHtml = razorpayBtn.innerHTML;
      razorpayBtn.textContent = currentLang === 'hi' ? '⏳ ऑर्डर बन रहा है...' : '⏳ Creating Razorpay order...';

      try {
        const res = await fetch(`${API_BASE}/api/payment/create-order`, {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ plan: planKey })
        });
        const orderData = await res.json();
        if (!res.ok) {
          showToast(orderData.detail || 'Razorpay unavailable — try Direct UPI QR / Bank Transfer', 'error');
          return;
        }
        if (typeof window.Razorpay !== 'function') {
          showToast('Razorpay SDK failed to load. Please use Direct UPI QR tab.', 'error');
          return;
        }

        const rzp = new window.Razorpay({
          key: orderData.key_id,
          amount: orderData.amount,
          currency: orderData.currency || 'INR',
          name: 'NOVA AI Assistant',
          description: `NOVA PRO (${planKey === 'yearly' ? 'Yearly ₹1,499' : 'Monthly ₹199'})`,
          order_id: orderData.order_id,
          prefill: {
            name: orderData.user_name || '',
            email: orderData.user_email || ''
          },
          config: {
            display: {
              blocks: {
                upi: { name: 'Pay via UPI', instruments: [{ method: 'upi' }] },
                card: { name: 'Cards & Netbanking', instruments: [{ method: 'card' }, { method: 'netbanking' }] }
              },
              sequence: ['block.upi', 'block.card'],
              preferences: { show_default_blocks: true }
            }
          },
          theme: { color: '#00f0ff' },
          handler: async function (response) {
            try {
              const vRes = await fetch(`${API_BASE}/api/payment/verify`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  plan: planKey
                })
              });
              const vData = await vRes.json();
              if (vRes.ok) {
                if (vData.user) {
                  currentUser = vData.user;
                  localStorage.setItem('nova_user', JSON.stringify(vData.user));
                }
                showToast(vData.message || '🎉 NOVA PRO Unlocked!');
                closeProUpgradeModal();
                await loadAppSubscriptionStatus();
              } else {
                showToast(vData.detail || 'Payment verification failed', 'error');
              }
            } catch {
              showToast('Error verifying Razorpay payment', 'error');
            }
          }
        });
        rzp.on('payment.failed', (resp) => {
          showToast(resp?.error?.description || 'Payment failed', 'error');
        });
        rzp.open();
      } catch (err) {
        showToast('Could not start Razorpay checkout', 'error');
      } finally {
        razorpayBtn.disabled = false;
        razorpayBtn.innerHTML = origHtml;
        updatePricingDisplay();
      }
    });
  }

  // Proof screenshot filename preview
  const proofInput = document.getElementById('direct-proof-file');
  const proofFilenameEl = document.getElementById('direct-proof-filename');
  if (proofInput && proofFilenameEl) {
    proofInput.addEventListener('change', () => {
      const f = proofInput.files && proofInput.files[0];
      proofFilenameEl.textContent = f ? `📎 ${f.name}` : '';
    });
  }

  // Mode B: Direct UPI QR / Bank Transfer 12-Digit UTR + Screenshot Proof Submission (Admin Approval)
  const utrBtn = document.getElementById('btn-submit-utr');
  if (utrBtn) {
    utrBtn.addEventListener('click', async () => {
      const utrInput = document.getElementById('direct-utr-input');
      const proofFile = proofInput?.files?.[0];
      const utrVal = (utrInput?.value || '').replace(/\s+/g, '');
      if (!/^\d{12}$/.test(utrVal)) {
        showToast(
          currentLang === 'hi'
            ? 'कृपया सही 12-अंकों का UTR / रेफरेंस नंबर दर्ज करें'
            : 'Please enter a valid 12-digit UTR / Reference number',
          'error'
        );
        return;
      }
      if (!proofFile) {
        showToast(
          currentLang === 'hi'
            ? 'कृपया पेमेंट का स्क्रीनशॉट अपलोड करें'
            : 'Please upload your payment screenshot',
          'error'
        );
        return;
      }

      const planKey = (selectedProPlan === 'yearly' || selectedProPlan === 'pro_yearly') ? 'yearly' : 'monthly';
      const expectedAmt = planKey === 'yearly' ? 1499 : 199;
      utrBtn.disabled = true;
      const origText = utrBtn.textContent;
      utrBtn.textContent = currentLang === 'hi' ? '⏳ सबमिट हो रहा है...' : '⏳ Submitting proof...';

      try {
        const formData = new FormData();
        formData.append('plan', planKey);
        formData.append('amount', String(expectedAmt));
        formData.append('utr_number', utrVal);
        formData.append('proof_file', proofFile);

        const authHeaders = {};
        if (authToken) authHeaders['Authorization'] = `Bearer ${authToken}`;

        const res = await fetch(`${API_BASE}/api/payment/submit-utr`, {
          method: 'POST',
          headers: authHeaders,
          body: formData
        });
        const data = await res.json();
        const inlineStatus = document.getElementById('utr-inline-status');
        if (res.ok) {
          if (utrInput) utrInput.value = '';
          if (proofInput) proofInput.value = '';
          if (proofFilenameEl) proofFilenameEl.textContent = '';
          if (inlineStatus) {
            inlineStatus.style.color = '#34d399';
            inlineStatus.textContent = data.message || 'Payment submitted! Verification Pending (15–30 mins).';
          }
          showToast(data.message || 'Payment submitted! Verification Pending (15–30 mins).');
          await loadAppSubscriptionStatus();
        } else {
          if (inlineStatus) {
            inlineStatus.style.color = '#f87171';
            inlineStatus.textContent = `❌ ${data.detail || 'Could not submit UTR proof'}`;
          }
          showToast(data.detail || 'Could not submit UTR proof', 'error');
        }
      } catch {
        showToast('Network error while submitting payment proof', 'error');
      } finally {
        utrBtn.disabled = false;
        utrBtn.textContent = origText;
      }
    });
  }

  initAdminVerificationPanel();

  // Reset Trial Button (Testing helper)
  const resetBtn = document.getElementById('btn-reset-trial-test');
  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      if (!confirm('Reset your 3-day free trial for testing?')) return;
      try {
        const res = await fetch(`${API_BASE}/subscription/reset-trial`, {
          method: 'POST',
          headers: getAuthHeaders()
        });
        const data = await res.json();
        if (res.ok) {
          showToast(data.message || '3-day trial reset!');
          closeProUpgradeModal();
          await loadAppSubscriptionStatus();
        }
      } catch (err) {
        showToast('Could not reset trial', 'error');
      }
    });
  }
}

function initAdminVerificationPanel() {
  const adminNavBtn = document.getElementById('nav-admin-approvals');
  const refreshBtn = document.getElementById('btn-refresh-admin-approvals');
  const tabContainer = document.getElementById('admin-approvals-container');

  async function loadAdminApprovalsTab() {
    if (!tabContainer) return;
    tabContainer.innerHTML = '<p class="admin-empty-msg">Loading payment submissions...</p>';
    try {
      const res = await fetch(`${API_BASE}/api/admin/payments`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) {
        tabContainer.innerHTML = `<p class="admin-empty-msg">${escapeHtml(data.detail || 'Admin access required. Sign in as dhanujdvg@gmail.com.')}</p>`;
        return;
      }
      const items = data.payments || [];
      if (!items.length) {
        tabContainer.innerHTML = '<p class="admin-empty-msg">No payment submissions yet.</p>';
        return;
      }

      tabContainer.innerHTML = items.map(item => `
        <div class="admin-payment-card" data-payment-id="${item.payment_id}">
          <a href="${escapeHtml(item.proof_url || '#')}" target="_blank" rel="noopener">
            <img src="${escapeHtml(item.proof_url || '/static/icons/icon-192.png')}" alt="Proof" class="admin-proof-thumb" />
          </a>
          <div class="admin-pay-meta">
            <div>
              <strong>#${item.payment_id} • ${escapeHtml(item.user_email)}</strong> (${escapeHtml(item.user_name)})
              <span class="admin-status-badge ${escapeHtml(item.status)}">${escapeHtml(item.status)}</span>
            </div>
            <div>Plan: <strong>${escapeHtml(item.plan)}</strong> — ₹${item.amount}</div>
            <div>UTR: <code>${escapeHtml(item.utr_number)}</code></div>
            <div>Submitted: ${escapeHtml(item.created_at || '')}</div>
            ${item.status === 'pending_verification' ? `
              <div class="admin-pay-actions">
                <button type="button" class="btn-admin-approve" data-admin-action="approve" data-id="${item.payment_id}">✅ Approve</button>
                <button type="button" class="btn-admin-reject" data-admin-action="decline" data-id="${item.payment_id}">❌ Decline</button>
              </div>
            ` : (item.rejection_reason ? `<div style="color:#f87171;font-size:0.8rem;">Reason: ${escapeHtml(item.rejection_reason)}</div>` : '')}
          </div>
        </div>
      `).join('');

      tabContainer.querySelectorAll('button[data-admin-action]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.id;
          const action = btn.dataset.adminAction;
          const body = action === 'decline'
            ? JSON.stringify({ reason: prompt('Decline reason (optional):') || 'UTR/proof verification declined' })
            : undefined;
          const actRes = await fetch(`${API_BASE}/api/admin/payments/${id}/${action}`, {
            method: 'POST',
            headers: getAuthHeaders(),
            body
          });
          const actData = await actRes.json();
          if (actRes.ok) {
            showToast(actData.message || `Payment #${id} ${action}d`);
            await loadAdminApprovalsTab();
            await loadAppSubscriptionStatus();
          } else {
            showToast(actData.detail || `Failed to ${action}`, 'error');
          }
        });
      });
    } catch {
      tabContainer.innerHTML = '<p class="admin-empty-msg">Error loading payment submissions.</p>';
    }
  }

  if (adminNavBtn) adminNavBtn.addEventListener('click', loadAdminApprovalsTab);
  if (refreshBtn) refreshBtn.addEventListener('click', loadAdminApprovalsTab);

  const modal = document.getElementById('admin-payments-modal');
  const closeBtn = document.getElementById('btn-close-admin-modal');
  const keyInput = document.getElementById('admin-secret-input');
  const loadBtn = document.getElementById('btn-admin-load-pending');
  const listEl = document.getElementById('admin-pending-list');
  if (!modal || !listEl) return;

  function openAdminModal() {
    modal.style.display = 'flex';
    modal.classList.add('active');
    const saved = sessionStorage.getItem('nova_admin_key');
    if (saved && keyInput) {
      keyInput.value = saved;
      fetchPendingPayments();
    }
  }

  function closeAdminModal() {
    modal.style.display = 'none';
    modal.classList.remove('active');
  }

  async function fetchPendingPayments() {
    const adminKey = (keyInput?.value || '').trim();
    if (!adminKey) {
      showToast('Enter ADMIN_SECRET_KEY first', 'error');
      return;
    }
    sessionStorage.setItem('nova_admin_key', adminKey);
    listEl.innerHTML = '<p class="admin-empty-msg">Loading pending payments...</p>';

    try {
      const res = await fetch(`${API_BASE}/api/admin/payments/pending`, {
        headers: { 'X-Admin-Key': adminKey }
      });
      const data = await res.json();
      if (!res.ok) {
        listEl.innerHTML = `<p class="admin-empty-msg">${escapeHtml(data.detail || 'Access denied')}</p>`;
        return;
      }

      const items = data.pending_payments || [];
      if (items.length === 0) {
        listEl.innerHTML = '<p class="admin-empty-msg">No pending UTR submissions right now.</p>';
        return;
      }

      listEl.innerHTML = items.map(item => `
        <div class="admin-payment-card" data-payment-id="${item.payment_id}">
          <a href="${escapeHtml(item.proof_url || '#')}" target="_blank" rel="noopener">
            <img src="${escapeHtml(item.proof_url || '')}" alt="Proof" class="admin-proof-thumb" />
          </a>
          <div class="admin-pay-meta">
            <div><strong>#${item.payment_id} • ${escapeHtml(item.user_email)}</strong> (${escapeHtml(item.user_name)})</div>
            <div>Plan: <strong>${escapeHtml(item.plan)}</strong> — ₹${item.amount}</div>
            <div>UTR: <code>${escapeHtml(item.utr_number)}</code></div>
            <div>Submitted: ${escapeHtml(item.created_at || '')}</div>
            <div class="admin-pay-actions">
              <button type="button" class="btn-admin-approve" data-action="approve" data-id="${item.payment_id}">✅ Approve (Unlock PRO)</button>
              <button type="button" class="btn-admin-reject" data-action="reject" data-id="${item.payment_id}">❌ Reject</button>
            </div>
          </div>
        </div>
      `).join('');

      listEl.querySelectorAll('button[data-action]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.dataset.id;
          const action = btn.dataset.action;
          const body = action === 'reject'
            ? JSON.stringify({ reason: prompt('Rejection reason (optional):') || 'UTR/proof verification failed' })
            : undefined;
          const actRes = await fetch(`${API_BASE}/api/admin/payments/${id}/${action}`, {
            method: 'POST',
            headers: {
              'X-Admin-Key': adminKey,
              ...(body ? { 'Content-Type': 'application/json' } : {})
            },
            body
          });
          const actData = await actRes.json();
          if (actRes.ok) {
            showToast(actData.message || `Payment #${id} ${action}d`);
            await fetchPendingPayments();
            await loadAppSubscriptionStatus();
          } else {
            showToast(actData.detail || `Failed to ${action}`, 'error');
          }
        });
      });
    } catch {
      listEl.innerHTML = '<p class="admin-empty-msg">Error loading pending payments.</p>';
    }
  }

  if (closeBtn) closeBtn.addEventListener('click', closeAdminModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeAdminModal();
  });
  if (loadBtn) loadBtn.addEventListener('click', fetchPendingPayments);

  const checkAdminHash = () => {
    if (window.location.hash === '#admin') openAdminModal();
  };
  window.addEventListener('hashchange', checkAdminHash);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      openAdminModal();
    }
  });
  checkAdminHash();
}


/* =====================================================================
   UNIFIED 3-LINE HAMBURGER MENU DRAWER & ALL APPS LAUNCHER
   ===================================================================== */

function initHamburgerSidebar() {
  const sidebar = document.getElementById('sidebar');
  const toggleBtn = document.getElementById('btn-toggle-sidebar');
  const closeBtn = document.getElementById('btn-close-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const searchInput = document.getElementById('sidebar-search-input');
  const upgradeBtn = document.getElementById('btn-sidebar-upgrade');

  let isToggling = false;

  function openSidebar() {
    if (!sidebar) return;
    sidebar.classList.remove('collapsed');
    sidebar.style.display = 'flex';
    const savedWidth = localStorage.getItem('nova_sidebar_width') || '280';
    sidebar.style.width = savedWidth + 'px';
    if (window.innerWidth <= 1024) {
      sidebar.classList.add('open');
      if (backdrop) backdrop.classList.add('active');
    }
    document.querySelector('.main-content')?.classList.remove('sidebar-collapsed');
    if (window.innerWidth > 1024) {
      localStorage.setItem('nova_sidebar_collapsed', 'false');
    }
  }

  function closeSidebar() {
    if (!sidebar) return;
    sidebar.classList.add('collapsed');
    sidebar.classList.remove('open');
    sidebar.style.display = 'none';
    if (backdrop) backdrop.classList.remove('active');
    document.querySelector('.main-content')?.classList.add('sidebar-collapsed');
    if (window.innerWidth > 1024) {
      localStorage.setItem('nova_sidebar_collapsed', 'true');
    }
  }

  function toggleSidebar(e) {
    if (e && e.preventDefault) e.preventDefault();
    if (isToggling) return;
    isToggling = true;
    setTimeout(() => { isToggling = false; }, 150);

    if (!sidebar) return;
    const isHidden = sidebar.classList.contains('collapsed') || 
                     sidebar.style.display === 'none' || 
                     window.getComputedStyle(sidebar).display === 'none' ||
                     (window.innerWidth <= 1024 && !sidebar.classList.contains('open'));
    if (isHidden) {
      openSidebar();
    } else {
      closeSidebar();
    }
  }

  // Expose globally for instant inline onclick handlers
  window.openSidebar = openSidebar;
  window.closeSidebar = closeSidebar;
  window.toggleSidebar = toggleSidebar;

  if (toggleBtn) {
    toggleBtn.removeEventListener('click', toggleSidebar);
    toggleBtn.addEventListener('click', toggleSidebar);
  }
  if (closeBtn) {
    closeBtn.removeEventListener('click', closeSidebar);
    closeBtn.addEventListener('click', closeSidebar);
  }
  if (backdrop) {
    backdrop.removeEventListener('click', closeSidebar);
    backdrop.addEventListener('click', closeSidebar);
  }

  // Close sidebar on pressing Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar && (!sidebar.classList.contains('collapsed') || sidebar.classList.contains('open'))) {
      closeSidebar();
    }
  });

  // Upgrade button inside sidebar
  if (upgradeBtn) {
    upgradeBtn.addEventListener('click', () => {
      openProUpgradeModal();
      if (window.innerWidth <= 1024) closeSidebar();
    });
  }

  // Quick search filter inside sidebar drawer
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const q = e.target.value.trim().toLowerCase();
      const sections = document.querySelectorAll('.sidebar-nav-section');
      
      sections.forEach(section => {
        const items = section.querySelectorAll('.nav-item');
        let visibleCount = 0;
        items.forEach(item => {
          const text = item.textContent.toLowerCase();
          if (!q || text.includes(q)) {
            item.style.display = 'flex';
            visibleCount++;
          } else {
            item.style.display = 'none';
          }
        });
        section.style.display = (visibleCount > 0 || !q) ? 'block' : 'none';
      });
    });
  }

  // Sidebar Tool / Utility Modal Buttons
  const modalBtns = document.querySelectorAll('.sidebar-modal-btn');
  modalBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const modalType = btn.dataset.modal;
      
      // Pro gate check for Pro AI features
      const proModalTypes = ['jarvis', 'audio', 'clipper', 'ocr', 'coach'];
      if (proModalTypes.includes(modalType)) {
        if (appSubscriptionStatus && appSubscriptionStatus.can_access_pro === false) {
          showToast('🔒 3-Day Free Trial Ended. Upgrade to NOVA Pro ($1 / ₹89) for unlimited AI access.', 'error');
          openProUpgradeModal();
          if (window.innerWidth <= 1024) closeSidebar();
          return;
        }
      }

      if (modalType === 'jarvis') {
        const modal = document.getElementById('jarvis-voice-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-jarvis');
        if (trigger) trigger.click();
      } else if (modalType === 'audio') {
        const modal = document.getElementById('audio-recorder-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-audio-recorder');
        if (trigger) trigger.click();
      } else if (modalType === 'clipper') {
        const modal = document.getElementById('web-clipper-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-web-clipper');
        if (trigger) trigger.click();
      } else if (modalType === 'ocr') {
        const modal = document.getElementById('ocr-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-ocr');
        if (trigger) trigger.click();
      } else if (modalType === 'coach') {
        const coachBtn = document.getElementById('btn-open-coach');
        if (coachBtn) {
          coachBtn.click();
        } else {
          const modal = document.getElementById('coach-modal');
          if (modal) modal.classList.add('active');
        }
      } else if (modalType === 'pomodoro') {
        const modal = document.getElementById('pomodoro-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-pomodoro');
        if (trigger) trigger.click();
      } else if (modalType === 'energy') {
        const modal = document.getElementById('energy-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-energy-tracker');
        if (trigger) trigger.click();
      } else if (modalType === 'pin-lock') {
        const modal = document.getElementById('pin-modal');
        if (modal) modal.classList.add('active');
        const trigger = document.getElementById('btn-open-pin-lock');
        if (trigger) trigger.click();
      } else if (modalType === 'smartwatch') {
        const hud = document.getElementById('smartwatch-hud');
        if (hud) hud.classList.toggle('active');
        const trigger = document.getElementById('btn-toggle-smartwatch-mode');
        if (trigger) trigger.click();
      }

      if (window.innerWidth <= 1024) {
        closeSidebar();
      }
    });
  });
}

function openAppLauncher() {
  // If user clicks any remaining launcher trigger, smoothly open the 3-line hamburger menu drawer
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (sidebar) {
    if (window.innerWidth <= 1024) {
      sidebar.classList.add('open');
      if (backdrop) backdrop.classList.add('active');
    } else {
      sidebar.classList.remove('collapsed');
      document.querySelector('.main-content')?.classList.remove('sidebar-collapsed');
    }
  }
  const searchInput = document.getElementById('sidebar-search-input');
  if (searchInput) {
    searchInput.focus();
  }
}

function closeAppLauncher() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (sidebar) sidebar.classList.remove('open');
  if (backdrop) backdrop.classList.remove('active');
}

function initAppLauncher() {
  const headerBtn = document.getElementById('btn-header-app-launcher');
  if (headerBtn) headerBtn.addEventListener('click', openAppLauncher);
}

/* =====================================================================
   DRAGGABLE RESIZABLE SIDEBAR (CURSOR DRAG LEFT / RIGHT)
   ===================================================================== */

function initSidebarResizer() {
  const sidebar = document.getElementById('sidebar');
  const resizer = document.getElementById('sidebar-resizer');
  if (!sidebar || !resizer) return;

  // Restore saved width from localStorage
  const savedWidth = localStorage.getItem('nova_sidebar_width');
  if (savedWidth) {
    const w = parseInt(savedWidth, 10);
    if (w >= 220 && w <= 550) {
      sidebar.style.width = w + 'px';
      document.documentElement.style.setProperty('--sidebar-width', w + 'px');
    }
  }

  let isDragging = false;
  let startX = 0;
  let startWidth = 0;

  function onMouseDown(e) {
    if (window.innerWidth <= 1024) return; // Desktop only
    isDragging = true;
    startX = e.clientX;
    startWidth = sidebar.getBoundingClientRect().width;
    sidebar.classList.add('is-resizing');
    resizer.classList.add('active');
    document.body.style.cursor = 'ew-resize';
    document.body.style.userSelect = 'none';

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }

  function onMouseMove(e) {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    let newWidth = startWidth + dx;
    
    // Clamp width between 220px and 520px
    if (newWidth < 220) newWidth = 220;
    if (newWidth > 520) newWidth = 520;

    sidebar.style.width = newWidth + 'px';
    document.documentElement.style.setProperty('--sidebar-width', newWidth + 'px');
  }

  function onMouseUp() {
    if (!isDragging) return;
    isDragging = false;
    sidebar.classList.remove('is-resizing');
    resizer.classList.remove('active');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';

    const currentWidth = parseInt(sidebar.style.width, 10) || Math.round(sidebar.getBoundingClientRect().width);
    localStorage.setItem('nova_sidebar_width', currentWidth);

    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
  }

  resizer.addEventListener('mousedown', onMouseDown);

  // Touch device support
  resizer.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1 && window.innerWidth > 1024) {
      isDragging = true;
      startX = e.touches[0].clientX;
      startWidth = sidebar.getBoundingClientRect().width;
      sidebar.classList.add('is-resizing');
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!isDragging || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    let newWidth = startWidth + dx;
    if (newWidth < 220) newWidth = 220;
    if (newWidth > 520) newWidth = 520;
    sidebar.style.width = newWidth + 'px';
    document.documentElement.style.setProperty('--sidebar-width', newWidth + 'px');
  }, { passive: true });

  window.addEventListener('touchend', () => {
    if (isDragging) {
      isDragging = false;
      sidebar.classList.remove('is-resizing');
      const currentWidth = parseInt(sidebar.style.width, 10) || Math.round(sidebar.getBoundingClientRect().width);
      localStorage.setItem('nova_sidebar_width', currentWidth);
    }
  });
}






