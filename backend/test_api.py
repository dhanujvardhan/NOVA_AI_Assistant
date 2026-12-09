import sys
import os

sys.path.append(os.path.join(os.path.dirname(__file__)))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

print("Starting NOVA AI Assistant Test Suite...")

# 1. Test Home /
r = client.get("/")
assert r.status_code == 200, f"Home failed: {r.status_code}"
print("[PASS] GET / (Static Web UI) status 200 OK")

# 2. Test Create Task
task_data = {
    "title": "Test Python Study",
    "description": "NumPy and FastAPI review",
    "date": "2026-09-30",
    "time": "16:00",
    "priority": "High",
    "category": "Study",
    "subtasks": ["Read docs", "Write code"]
}
r = client.post("/tasks", json=task_data)
assert r.status_code == 201, f"Create task failed: {r.text}"
created = r.json()
task_id = created["id"]
print(f"[PASS] POST /tasks -> created task #{task_id} with subtasks")

# 3. Test Toggle Task
r = client.patch(f"/tasks/{task_id}/toggle")
assert r.status_code == 200
assert r.json()["completed"] is True
print(f"[PASS] PATCH /tasks/{task_id}/toggle -> completed=True")

# 4. Test Task Stats
r = client.get("/tasks/stats/summary")
assert r.status_code == 200
stats = r.json()
print(f"[PASS] GET /tasks/stats/summary -> total: {stats['total_tasks']}, completion_rate: {stats['completion_rate']}%")

# 5. Test AI Parse Task (Hinglish/English test)
r = client.post("/ai/parse-task", json={"prompt": "Gym kal shaam 6 baje urgent workout", "auto_create": False})
assert r.status_code == 200
parsed = r.json()
print(f"[PASS] POST /ai/parse-task -> '{parsed['task']['title']}' on {parsed['task']['date']} at {parsed['task']['time']} ({parsed['task']['priority']})")

# 6. Test AI Subtasks Breakdown
r = client.post("/ai/breakdown", json={"task_title": "Prepare Machine Learning Presentation"})
assert r.status_code == 200
subtasks = r.json()["subtasks"]
print(f"[PASS] POST /ai/breakdown -> {len(subtasks)} subtasks generated successfully")

# 7. Test AI Daily Briefing
r = client.get("/ai/briefing")
assert r.status_code == 200
briefing = r.json()
print(f"[PASS] GET /ai/briefing -> {briefing['greeting']} | {briefing['summary']}")

# 8. Test AI Chat
r = client.post("/ai/chat", json={"message": "Hello NOVA! Kya kaam pending hai aaj?"})
assert r.status_code == 200
chat_res = r.json()
print(f"[PASS] POST /ai/chat -> Reply: {chat_res['reply'][:65]}...")

# 9. Test Notes CRUD
r = client.post("/notes", json={"title": "AI Architecture", "content": "FastAPI + PWA ready for Play Store", "tags": "python, pwa", "category": "Work"})
assert r.status_code == 201
note_id = r.json()["id"]
print(f"[PASS] POST /notes -> created note #{note_id}")

r = client.get("/notes")
assert r.status_code == 200
assert len(r.json()) > 0
print(f"[PASS] GET /notes -> retrieved {len(r.json())} notes")

# 10. Test Sticky Notes CRUD & Conversion
r = client.post("/sticky-notes", json={
    "title": "Grocery Checklist",
    "content": "• Milk\n• Bread\n• Organic Eggs",
    "color": "yellow",
    "is_pinned": True,
    "tags": "groceries, home"
})
assert r.status_code == 201
sticky_data = r.json()
sticky_id = sticky_data["id"]
print(f"[PASS] POST /sticky-notes -> created sticky #{sticky_id} ({sticky_data['color']}) pinned={sticky_data['is_pinned']}")

# Change Color
r = client.patch(f"/sticky-notes/{sticky_id}/color?color=pink")
assert r.status_code == 200
assert r.json()["color"] == "pink"
print(f"[PASS] PATCH /sticky-notes/{sticky_id}/color -> updated color to pink")

# Toggle Pin
r = client.patch(f"/sticky-notes/{sticky_id}/pin")
assert r.status_code == 200
assert r.json()["is_pinned"] is False
print(f"[PASS] PATCH /sticky-notes/{sticky_id}/pin -> unpinned successfully")

# Convert to Task
r = client.post(f"/sticky-notes/{sticky_id}/convert-task")
assert r.status_code == 200
conv_task = r.json()
conv_task_id = conv_task["id"]
print(f"[PASS] POST /sticky-notes/{sticky_id}/convert-task -> created task #{conv_task_id} with title '{conv_task['title']}'")

# AI Polish Sticky Note
r = client.post("/ai/polish-sticky", json={"text": "call doctor tomorrow morning and buy medicines", "style": "bullet_points"})
assert r.status_code == 200
assert "polished_text" in r.json()
print(f"[PASS] POST /ai/polish-sticky -> Polished text: {r.json()['polished_text']}")

# Cleanup
client.delete(f"/tasks/{task_id}")
client.delete(f"/tasks/{conv_task_id}")
client.delete(f"/notes/{note_id}")
client.delete(f"/sticky-notes/{sticky_id}")
print("[PASS] Cleanup completed successfully.")
print("\n=== ALL 10 TEST SUITES PASSED FLAWLESSLY! ===")

