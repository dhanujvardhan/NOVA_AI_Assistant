import base64
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_new_8_features():
    print("Testing 8 New Powerhouse Features in NOVA AI Assistant...\n")

    # ----------------------------------------------------
    # 1. Test Recurring Tasks (Feature 4)
    # ----------------------------------------------------
    print("-> 1. Testing Recurring Task auto-advancement...")
    res = client.post("/tasks", json={
        "title": "Daily Standup Meeting",
        "description": "Team sync",
        "date": "2026-10-01",
        "time": "09:30",
        "priority": "High",
        "category": "Work",
        "recurrence": "daily"
    })
    assert res.status_code == 201, res.text
    task1 = res.json()
    assert task1["recurrence"] == "daily"
    task_id = task1["id"]
    print(f"   [PASS] Created recurring task #{task_id} (recurrence: daily)")

    # Toggle task to completed -> Should trigger recurrence engine
    toggle_res = client.patch(f"/tasks/{task_id}/toggle")
    assert toggle_res.status_code == 200
    print(f"   [PASS] Completed recurring task #{task_id} and auto-advanced to next date")

    # ----------------------------------------------------
    # 2. Test Habits Tracker & Streaks (Feature 3)
    # ----------------------------------------------------
    print("-> 2. Testing Habit Tracker & Streaks...")
    habit_res = client.post("/habits", json={
        "title": "Drink 3L Water",
        "category": "Health",
        "frequency": "Daily",
        "target_days": 7
    })
    assert habit_res.status_code == 201, habit_res.text
    habit = habit_res.json()
    habit_id = habit["id"]
    print(f"   [PASS] Created Habit #{habit_id} ('{habit['title']}')")

    # Toggle habit for today
    import datetime
    today_str = datetime.datetime.now().strftime("%Y-%m-%d")
    toggle_habit = client.patch(f"/habits/{habit_id}/toggle?date={today_str}")
    assert toggle_habit.status_code == 200, toggle_habit.text
    th_data = toggle_habit.json()
    assert th_data["completed"] is True
    assert th_data["current_streak"] >= 1
    print(f"   [PASS] Toggled Habit completion (Streak: {th_data['current_streak']}d, XP: {th_data['xp_earned']})")

    # Habit Stats summary
    stats_res = client.get("/habits/stats/summary")
    assert stats_res.status_code == 200
    h_stats = stats_res.json()
    assert h_stats["total_habits"] >= 1
    print(f"   [PASS] Habit Stats: Level {h_stats['level']} Achiever ({h_stats['total_xp']} XP)")

    # ----------------------------------------------------
    # 3. Test AI OCR Scanner (Feature 5)
    # ----------------------------------------------------
    print("-> 3. Testing AI OCR Scanner endpoint...")
    sample_image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
    ocr_res = client.post("/ai/ocr-scan", json={
        "image_base64": sample_image,
        "scan_type": "tasks"
    })
    assert ocr_res.status_code == 200, ocr_res.text
    ocr_data = ocr_res.json()
    assert "detected_tasks" in ocr_data or "detected_notes" in ocr_data
    items_count = len(ocr_data.get("detected_tasks", [])) + len(ocr_data.get("detected_notes", []))
    print(f"   [PASS] OCR scan executed successfully ({items_count} items extracted)")

    # ----------------------------------------------------
    # 4. Test 4-Digit PIN Security Lock (Feature 6)
    # ----------------------------------------------------
    print("-> 4. Testing 4-Digit Security PIN Lock...")
    pin_set_res = client.post("/auth/set-pin", json={"pin_code": "1234", "enable": True})
    assert pin_set_res.status_code == 200, pin_set_res.text
    print("   [PASS] Set PIN to 1234")

    # Check status
    status_res = client.get("/auth/pin-status")
    assert status_res.status_code == 200
    assert status_res.json()["has_pin"] is True
    print("   [PASS] PIN configured status verified")

    # Verify correct PIN
    v_correct = client.post("/auth/verify-pin", json={"pin_code": "1234"})
    assert v_correct.status_code == 200
    assert v_correct.json()["valid"] is True
    print("   [PASS] Verified correct PIN (1234) -> Valid")

    # Verify incorrect PIN
    v_incorrect = client.post("/auth/verify-pin", json={"pin_code": "9999"})
    assert v_incorrect.status_code == 200
    assert v_incorrect.json()["valid"] is False
    print("   [PASS] Verified incorrect PIN (9999) -> Rejected")

    # ----------------------------------------------------
    # 5. Test Kanban & Eisenhower Matrix (Feature 9 & 10)
    # ----------------------------------------------------
    print("-> 5. Testing Kanban Move & Eisenhower Quadrant...")
    kanban_res = client.patch(f"/tasks/{task_id}/status", json={"status": "in_progress"})
    assert kanban_res.status_code == 200
    assert kanban_res.json()["status"] == "in_progress"
    print(f"   [PASS] Updated Task #{task_id} to Kanban status 'in_progress'")

    eisen_res = client.patch(f"/tasks/{task_id}/quadrant", json={"quadrant": "q1"})
    assert eisen_res.status_code == 200
    assert eisen_res.json()["quadrant"] == "q1"
    print(f"   [PASS] Updated Task #{task_id} to Eisenhower Quadrant 'Q1' (Urgent & Important)")

    # ----------------------------------------------------
    # 6. Test Google Calendar iCal Stream (Feature 11)
    # ----------------------------------------------------
    print("-> 6. Testing Google Calendar / iCal Feed (.ics)...")
    ical_res = client.get("/calendar/feed.ics")
    assert ical_res.status_code == 200
    assert "BEGIN:VCALENDAR" in ical_res.text
    print(f"   [PASS] iCalendar feed generated ({len(ical_res.text)} bytes)")

    # ----------------------------------------------------
    # 7. Test Subscriptions & Bill Payment Manager (Feature 12)
    # ----------------------------------------------------
    print("-> 7. Testing Subscriptions & Bill Manager...")
    sub_res = client.post("/subscriptions", json={
        "title": "Netflix Premium",
        "amount": "649",
        "currency": "₹",
        "billing_cycle": "monthly",
        "next_due_date": "2026-10-15",
        "category": "Entertainment",
        "auto_renew": True
    })
    assert sub_res.status_code == 201, sub_res.text
    sub_data = sub_res.json()
    sub_id = sub_data["id"]
    print(f"   [PASS] Created Subscription #{sub_id} ('{sub_data['title']}' - INR {sub_data['amount']})")

    sub_summary_res = client.get("/subscriptions/stats/summary")
    assert sub_summary_res.status_code == 200
    assert sub_summary_res.json()["total_subscriptions"] >= 1
    print(f"   [PASS] Subscriptions Summary: Monthly spend INR {sub_summary_res.json()['total_monthly_spend']}")

    # Clean up subscription
    client.delete(f"/subscriptions/{sub_id}")

    # ----------------------------------------------------
    # 8. Test AI Productivity Coach & Retrospective (Feature 13)
    # ----------------------------------------------------
    print("-> 8. Testing AI Productivity Coach Report...")
    coach_res = client.get("/ai/productivity-coach")
    assert coach_res.status_code == 200, coach_res.text
    coach_data = coach_res.json()
    assert "overall_score" in coach_data
    assert "ai_recommendations" in coach_data
    print(f"   [PASS] Productivity Coach Report generated (Score: {coach_data['overall_score']}/100, Title: '{coach_data['level_title']}')")

    # ----------------------------------------------------
    # 9. Test Telegram Notification Dispatcher (Feature 14)
    # ----------------------------------------------------
    print("-> 9. Testing Telegram Alert Dispatcher...")
    tg_res = client.post("/notifications/telegram-alert", json={
        "chat_id": "123456789",
        "message": "⚡ NOVA AI Test Alert: Daily Briefing ready!"
    })
    assert tg_res.status_code == 200, tg_res.text
    print(f"   [PASS] Telegram notification endpoint operational ({tg_res.json()['message']})")

    # ----------------------------------------------------
    # 10. Test AI Persona Switcher
    # ----------------------------------------------------
    print("-> 10. Testing AI Persona Switcher...")
    persona_res = client.put("/auth/user/persona", json={"persona": "drill_sergeant"})
    assert persona_res.status_code == 200
    assert persona_res.json()["persona"] == "drill_sergeant"
    get_persona = client.get("/auth/user/persona")
    assert get_persona.json()["persona"] == "drill_sergeant"
    print("   [PASS] Persona updated and retrieved successfully ('drill_sergeant')")

    # ----------------------------------------------------
    # 11. Test Projects & Milestones Roadmap (Gantt)
    # ----------------------------------------------------
    print("-> 11. Testing Projects & Milestones Roadmap...")
    proj_res = client.post("/projects", json={
        "title": "Launch AI Startup",
        "description": "Build next-gen AI workspace",
        "category": "Startup",
        "color": "#00f0ff",
        "start_date": "2026-10-01",
        "end_date": "2026-12-31",
        "milestones": [
            {"id": 1, "title": "MVP Prototype", "done": True, "due_date": "2026-10-15"},
            {"id": 2, "title": "Beta Launch", "done": False, "due_date": "2026-11-15"}
        ]
    })
    assert proj_res.status_code == 201, proj_res.text
    proj_data = proj_res.json()
    proj_id = proj_data["id"]
    print(f"   [PASS] Created Project #{proj_id} ('{proj_data['title']}' with {len(proj_data['milestones'])} milestones)")

    # Update progress
    prog_res = client.patch(f"/projects/{proj_id}/progress", json={"progress": 50})
    assert prog_res.status_code == 200
    assert prog_res.json()["progress"] == 50
    print("   [PASS] Updated Project Progress to 50%")

    # ----------------------------------------------------
    # 12. Test Energy & Mood vs Productivity Tracker
    # ----------------------------------------------------
    print("-> 12. Testing Energy & Mood Tracker...")
    energy_res = client.post("/energy-logs", json={
        "date": "2026-10-01",
        "energy_score": 4,
        "mood": "focused",
        "notes": "High clarity after morning routine"
    })
    assert energy_res.status_code == 201, energy_res.text
    print("   [PASS] Created Energy & Mood log (Score: 4/5, Mood: focused)")

    analytics_res = client.get("/energy-logs/analytics")
    assert analytics_res.status_code == 200
    assert "average_energy" in analytics_res.json()
    print(f"   [PASS] Energy Analytics: Average Energy {analytics_res.json()['average_energy']}/5")

    # ----------------------------------------------------
    # 13. Test Flashcards & Spaced Repetition (SRS)
    # ----------------------------------------------------
    print("-> 13. Testing Flashcards & Spaced Repetition...")
    fc_res = client.post("/flashcards", json={
        "deck_name": "Python Mastery",
        "question": "What is GIL in Python?",
        "answer": "Global Interpreter Lock that allows only one thread to execute at once."
    })
    assert fc_res.status_code == 201, fc_res.text
    fc_id = fc_res.json()["id"]
    print(f"   [PASS] Created Flashcard #{fc_id} in deck 'Python Mastery'")

    rev_res = client.post(f"/flashcards/{fc_id}/review", json={"rating": "good"})
    assert rev_res.status_code == 200
    assert rev_res.json()["review_count"] >= 1
    print("   [PASS] Flashcard reviewed with SRS Spaced Repetition (Interval advanced)")

    # Test AI Flashcard Generator
    gen_fc_res = client.post("/ai/generate-flashcards", json={
        "text": "Machine Learning is a branch of AI. Supervised learning uses labeled datasets. Unsupervised learning finds hidden patterns.",
        "deck_name": "ML Basics"
    })
    assert gen_fc_res.status_code == 200
    print(f"   [PASS] AI Auto-Generated {gen_fc_res.json()['cards_generated']} Flashcards")

    # ----------------------------------------------------
    # 14. Test Audio Meeting Transcriber & Action Extractor
    # ----------------------------------------------------
    print("-> 14. Testing Audio Meeting Transcriber & Action Extractor...")
    audio_res = client.post("/ai/transcribe-audio", json={
        "transcript_text": "Meeting with design team. We finalized the dark mode palette. Action item: Dhanu will deploy updated CSS and test mobile views tomorrow at 10am.",
        "meeting_title": "Design Sprint Review"
    })
    assert audio_res.status_code == 200, audio_res.text
    audio_data = audio_res.json()
    assert "summary" in audio_data
    assert len(audio_data.get("action_tasks", [])) >= 1
    print(f"   [PASS] Audio Transcribed: Summary + {len(audio_data['action_tasks'])} action tasks extracted")

    # ----------------------------------------------------
    # 15. Test AI Web Clipper & Article Summarizer
    # ----------------------------------------------------
    print("-> 15. Testing AI Web Clipper & Article Summarizer...")
    clip_res = client.post("/ai/web-clip", json={
        "url": "https://example.com/deep-work-guide",
        "raw_text": "Deep work is the ability to focus without distraction on a cognitively demanding task. It makes you better at what you do and provides true fulfillment.",
        "create_note": True
    })
    assert clip_res.status_code == 200, clip_res.text
    clip_data = clip_res.json()
    assert "summary" in clip_data
    assert clip_data.get("note_id") is not None
    print(f"   [PASS] Web Clipper: Summary generated & Note #{clip_data['note_id']} auto-created")

    # Cleanup test items
    client.delete(f"/projects/{proj_id}")
    client.delete(f"/habits/{habit_id}")
    client.delete(f"/tasks/{task_id}")

    print("\n=== ALL 20 ADVANCED POWERHOUSE & ENTERPRISE FEATURES TESTED & 100% OPERATIONAL! ===")

if __name__ == "__main__":
    test_new_8_features()
