"""Tests for periodic/manual SLA watchdog sweeper and real-time SSE event streaming."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json

from fastapi.testclient import TestClient

from app.db import DatabaseRepository
from app.routers.admin import stream_admin_events
from app.security import AuthenticatedUser
from app.services.event_bus import AdminEventBus, get_event_bus
from app.services.sla_service import sweep_open_grievances


def _seed_ticket(
    repo: DatabaseRepository,
    client: TestClient,
    citizen_headers: dict[str, str],
    *,
    complaint_text: str,
    category_id: str = "C001",
    confidence_score: float = 0.72,
) -> dict:
    res = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            "raw_complaint_text": complaint_text,
            "english_complaint_text": complaint_text,
            "category_id": category_id,
            "broad_location_taluka": "Nanded",
            "broad_location_locality": "Vazirabad",
            "confidence_score": confidence_score,
            "confirmed_by_citizen": True,
        },
    )
    assert res.status_code == 201
    return res.json()


def test_sla_sweeper_escalates_overdue_and_near_due_idempotently(
    repo: DatabaseRepository,
    client: TestClient,
    citizen_headers: dict[str, str],
) -> None:
    overdue = _seed_ticket(
        repo,
        client,
        citizen_headers,
        complaint_text="Unrepaired culvert in Nanded city ward.",
    )
    near_due = _seed_ticket(
        repo,
        client,
        citizen_headers,
        complaint_text="Overflowing drain near Vazirabad market.",
    )
    closed_overdue = _seed_ticket(
        repo,
        client,
        citizen_headers,
        complaint_text="Garbage clearance already completed.",
    )

    now = datetime.now(timezone.utc)
    repo.update_grievance(
        overdue["grievance_id"],
        {
            "created_at": now - timedelta(days=10),
            "due_at": now - timedelta(days=1),
            "sla_days": 7,
            "sla_alert_status": "NONE",
            "sla_risk_score": 0.2,
        },
    )
    repo.update_grievance(
        near_due["grievance_id"],
        {
            "created_at": now - timedelta(days=8),
            "due_at": now + timedelta(days=2),
            "sla_days": 10,
            "sla_alert_status": "NONE",
            "sla_risk_score": 0.2,
        },
    )
    repo.update_grievance(
        closed_overdue["grievance_id"],
        {
            "status": "Closed",
            "created_at": now - timedelta(days=15),
            "due_at": now - timedelta(days=5),
            "sla_alert_status": "NONE",
        },
    )

    first_sweep = sweep_open_grievances(repo, now=now, publish_events=False)
    assert first_sweep["escalated_count"] == 2
    assert set(first_sweep["escalated_ids"]) == {
        overdue["grievance_id"],
        near_due["grievance_id"],
    }

    overdue_after = repo.get_grievance(overdue["grievance_id"])
    near_due_after = repo.get_grievance(near_due["grievance_id"])
    closed_after = repo.get_grievance(closed_overdue["grievance_id"])

    assert overdue_after is not None and overdue_after["sla_alert_status"] == "BREACHED"
    assert overdue_after["sla_risk_score"] == 1.0
    assert near_due_after is not None and near_due_after["sla_alert_status"] == "ESCALATED"
    assert closed_after is not None and closed_after["sla_alert_status"] == "NONE"

    logs = repo.list_audit_logs(grievance_id=overdue["grievance_id"], limit=20)
    assert any(
        entry["actor"] == "AI_SYSTEM"
        and entry["action"] == "SLA_AUTO_BREACHED"
        and entry["policy_rule_applied"] == "PROACTIVE_SLA_WATCHDOG"
        for entry in logs
    )

    # Running a second sweep immediately must not produce duplicate updates
    second_sweep = sweep_open_grievances(repo, now=now, publish_events=False)
    assert second_sweep["escalated_count"] == 0


def test_sla_sweep_endpoint_requires_officer_rbac(
    client: TestClient,
    citizen_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    denied = client.post("/api/admin/sla-sweep", headers=citizen_headers)
    assert denied.status_code == 403

    allowed = client.post("/api/admin/sla-sweep", headers=officer_headers)
    assert allowed.status_code == 200
    body = allowed.json()
    assert {"checked_count", "escalated_count", "breached_count", "at_risk_count", "swept_at"} <= set(
        body.keys()
    )


def test_sse_endpoint_auth_and_live_event_stream(
    client: TestClient,
    citizen_headers: dict[str, str],
) -> None:
    unauth = client.get("/api/admin/events")
    assert unauth.status_code in {401, 403}

    citizen_denied = client.get("/api/admin/events", headers=citizen_headers)
    assert citizen_denied.status_code == 403

    class _FakeRequest:
        async def is_disconnected(self) -> bool:
            return False

    async def _verify_stream() -> None:
        bus = get_event_bus()
        officer = AuthenticatedUser(
            user_id="officer-test-01",
            role="officer",
            display_name="Duty Officer",
        )
        response = await stream_admin_events(_FakeRequest(), officer)  # type: ignore[arg-type]
        gen = response.body_iterator

        first_chunk = await asyncio.wait_for(gen.__anext__(), timeout=2.0)
        assert "event: connected" in first_chunk

        bus.publish_grievance_event(
            "grievance_created",
            {
                "grievance_id": "GRV-2026-9999",
                "status": "In Progress",
                "priority": "HIGH",
                "sla_alert_status": "NONE",
                "department_id": "D001",
                "broad_location_taluka": "Nanded",
                "sensitive": True,
                "raw_complaint_text": "SECRET PII MUST NOT BROADCAST",
                "citizen_phone": "+919876543210",
            },
            "New grievance logged.",
        )

        second_chunk = await asyncio.wait_for(gen.__anext__(), timeout=2.0)
        assert "event: grievance_created" in second_chunk
        assert "SECRET PII" not in second_chunk
        assert "+919876543210" not in second_chunk

        data_line = next(l for l in second_chunk.splitlines() if l.startswith("data: "))
        payload = json.loads(data_line[6:])
        assert payload["data"]["grievance_id"] == "GRV-2026-9999"
        assert payload["data"]["sensitive"] is True

        await gen.aclose()

    asyncio.run(_verify_stream())


def test_event_bus_drops_oldest_when_queue_full() -> None:
    async def _run() -> None:
        bus = AdminEventBus(max_queue_size=2)
        sub_id, queue = bus.subscribe()
        bus.publish("e1", {"n": 1})
        bus.publish("e2", {"n": 2})
        bus.publish("e3", {"n": 3})
        await asyncio.sleep(0)
        assert queue.qsize() == 2
        first = queue.get_nowait()
        second = queue.get_nowait()
        assert [first["type"], second["type"]] == ["e2", "e3"]
        bus.unsubscribe(sub_id)
        assert bus.subscriber_count == 0

    asyncio.run(_run())
