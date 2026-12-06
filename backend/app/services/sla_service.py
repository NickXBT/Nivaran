"""Proactive SLA deadline calculation, pre-breach risk scoring, and periodic watchdog sweeper."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from app.db import DatabaseRepository
from app.services.audit_service import record_audit_event
from app.services.event_bus import get_event_bus

_ALERT_SEVERITY_RANK = {
    "NONE": 0,
    "AT_RISK": 1,
    "ESCALATED": 2,
    "BREACHED": 3,
}
_TERMINAL_STATUSES = {"Closed", "Resolved", "Auto-Resolved"}


def _coerce_utc(value: Any, fallback: datetime | None = None) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value.strip():
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)
    return fallback or datetime.now(timezone.utc)


@dataclass(frozen=True)
class SlaAssessment:
    """Computed SLA deadline, risk probability, and escalation alert status."""

    sla_days: int
    due_at: datetime
    sla_risk_score: float
    sla_alert_status: str  # "NONE" | "AT_RISK" | "BREACHED" | "ESCALATED"
    historical_breach_rate: float
    historical_avg_days: float
    rationale: str


def evaluate_sla_risk(
    repo: DatabaseRepository,
    *,
    category_id: str,
    sla_days: int,
    priority: str,
    sensitive: bool,
    duplicate_count: int = 1,
    created_at: datetime | None = None,
    cached_stats: dict[str, dict[str, Any]] | None = None,
    now: datetime | None = None,
) -> SlaAssessment:
    """Compute due_at and proactive SLA risk from seeded historical breach baselines."""
    current_time = _coerce_utc(now)
    created_utc = _coerce_utc(created_at, fallback=current_time)
    sla_days_int = max(1, int(sla_days))
    due_at = created_utc + timedelta(days=sla_days_int)

    stats_by_cat = cached_stats if cached_stats is not None else repo.get_historical_sla_stats()
    cat_stats = stats_by_cat.get(category_id, {})
    breach_rate = float(cat_stats.get("breach_rate", 0.50))
    avg_days = float(cat_stats.get("avg_resolution_days", float(sla_days_int)))

    risk = 0.55 * breach_rate
    if sla_days_int <= 2:
        risk += 0.20
    if priority in {"CRITICAL", "HIGH"}:
        risk += 0.12
    if sensitive:
        risk += 0.08
    if duplicate_count >= 2:
        risk += min(0.20, 0.08 * (duplicate_count - 1))

    # Factor elapsed progress toward deadline alongside historical risk
    total_window_secs = max(1.0, float(sla_days_int * 86400))
    elapsed_secs = max(0.0, (current_time - created_utc).total_seconds())
    progress_ratio = elapsed_secs / total_window_secs
    if progress_ratio >= 1.0:
        risk = 1.0
        alert_status = "BREACHED"
    else:
        if progress_ratio >= 0.75:
            risk = max(risk, 0.80)
        elif progress_ratio >= 0.50:
            risk = max(risk, 0.60)

        if risk >= 0.80 or (sensitive and sla_days_int <= 1) or duplicate_count >= 3:
            alert_status = "ESCALATED"
        elif risk >= 0.58:
            alert_status = "AT_RISK"
        else:
            alert_status = "NONE"

    risk_clamped = round(min(1.0, max(0.0, risk)), 3)
    rationale = (
        f"Demo SLA={sla_days_int}d (due {due_at.date().isoformat()}); historical category breach rate "
        f"{breach_rate:.0%} (avg {avg_days:.1f}d); cluster size={duplicate_count}."
    )

    return SlaAssessment(
        sla_days=sla_days_int,
        due_at=due_at,
        sla_risk_score=risk_clamped,
        sla_alert_status=alert_status,
        historical_breach_rate=breach_rate,
        historical_avg_days=avg_days,
        rationale=rationale,
    )


def sweep_open_grievances(
    repo: DatabaseRepository,
    *,
    now: datetime | None = None,
    publish_events: bool = True,
) -> dict[str, Any]:
    """Scan open grievances and monotonically escalate approaching or breached SLAs."""
    current_time = _coerce_utc(now)
    open_rows = [
        g
        for g in repo.list_grievances(limit=500)
        if g.get("status") not in _TERMINAL_STATUSES
    ]
    cached_stats = repo.get_historical_sla_stats()
    bus = get_event_bus()

    escalated_ids: list[str] = []
    breached_count = 0
    at_risk_count = 0

    for row in open_rows:
        gid = row["grievance_id"]
        created_utc = _coerce_utc(row.get("created_at"), fallback=current_time)
        sla_days = max(1, int(row.get("sla_days") or 7))
        due_utc = _coerce_utc(row.get("due_at"), fallback=created_utc + timedelta(days=sla_days))

        assessment = evaluate_sla_risk(
            repo,
            category_id=row["category_id"],
            sla_days=sla_days,
            priority=row.get("priority", "MEDIUM"),
            sensitive=bool(row.get("sensitive")),
            duplicate_count=1,
            created_at=created_utc,
            cached_stats=cached_stats,
            now=current_time,
        )
        # Honor explicit due_at override if set earlier/later than created_at + sla_days
        target_status = assessment.sla_alert_status
        target_risk = assessment.sla_risk_score
        if current_time >= due_utc:
            target_status = "BREACHED"
            target_risk = 1.0
        else:
            remaining_secs = (due_utc - current_time).total_seconds()
            window_secs = max(1.0, float(sla_days * 86400))
            if (
                remaining_secs <= 0.25 * window_secs
                and _ALERT_SEVERITY_RANK[target_status] < _ALERT_SEVERITY_RANK["ESCALATED"]
            ):
                target_status = "ESCALATED"
                target_risk = max(target_risk, 0.80)
            elif (
                remaining_secs <= 0.50 * window_secs
                and _ALERT_SEVERITY_RANK[target_status] < _ALERT_SEVERITY_RANK["AT_RISK"]
            ):
                target_status = "AT_RISK"
                target_risk = max(target_risk, 0.60)

        current_status = row.get("sla_alert_status", "NONE")
        current_rank = _ALERT_SEVERITY_RANK.get(current_status, 0)
        target_rank = _ALERT_SEVERITY_RANK.get(target_status, 0)
        current_risk = float(row.get("sla_risk_score") or 0.0)

        should_escalate = target_rank > current_rank or (
            target_status == "BREACHED" and current_risk < 1.0
        )
        if not should_escalate:
            continue

        repo.update_grievance(
            gid,
            {
                "sla_alert_status": target_status,
                "sla_risk_score": round(max(current_risk, target_risk), 3),
            },
        )
        record_audit_event(
            repo,
            grievance_id=gid,
            actor="AI_SYSTEM",
            agent_or_user_name="sla-watchdog-sweeper",
            action=f"SLA_AUTO_{target_status}",
            policy_rule_applied="PROACTIVE_SLA_WATCHDOG",
            decision_summary=(
                f"Periodic SLA sweeper updated alert from {current_status} to {target_status} "
                f"(due {due_utc.isoformat()}, risk={max(current_risk, target_risk):.2f})."
            ),
        )
        escalated_ids.append(gid)
        if target_status == "BREACHED":
            breached_count += 1
        elif target_status in {"AT_RISK", "ESCALATED"}:
            at_risk_count += 1

        if publish_events:
            bus.publish(
                "sla_escalated",
                {
                    "grievance_id": gid,
                    "department_id": row["department_id"],
                    "taluka": row["broad_location_taluka"],
                    "sla_alert_status": target_status,
                    "previous_alert_status": current_status,
                    "message": f"SLA Watchdog escalated {gid} ({row['broad_location_taluka']}) to {target_status}.",
                },
            )

    return {
        "checked_count": len(open_rows),
        "escalated_count": len(escalated_ids),
        "breached_count": breached_count,
        "at_risk_count": at_risk_count,
        "escalated_ids": escalated_ids,
        "swept_at": current_time.isoformat(),
    }
