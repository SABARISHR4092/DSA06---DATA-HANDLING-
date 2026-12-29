from fastapi import APIRouter, Query, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
import csv
import io
from backend.app.services import system_v2_service
from backend.app.services.cache import clear_api_cache, get_cache_stats

router = APIRouter(tags=["Academic DHV, Alerts & Reports"])


class AlertRuleCreate(BaseModel):
    name: str
    hazard_type: str
    metric: str = "severity_score"
    operator: str = ">="
    threshold: float
    region: str = "All"


@router.get("/api/dhv/pipeline-stats")
def get_dhv_pipeline_stats(
    region: Optional[str] = Query(None),
    hazard_type: Optional[str] = Query(None),
    min_severity: Optional[float] = Query(None),
):
    return system_v2_service.get_dhv_pipeline_summary(region=region, hazard_type=hazard_type, min_severity=min_severity)


@router.get("/api/alerts/rules")
def get_alert_rules():
    return system_v2_service.list_alert_rules()


@router.post("/api/alerts/rules")
def add_alert_rule(rule: AlertRuleCreate):
    return system_v2_service.create_alert_rule(
        name=rule.name,
        hazard_type=rule.hazard_type,
        metric=rule.metric,
        operator=rule.operator,
        threshold=rule.threshold,
        region=rule.region,
    )


@router.delete("/api/alerts/rules/{rule_id}")
def remove_alert_rule(rule_id: int):
    ok = system_v2_service.delete_alert_rule(rule_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Rule not found")
    return {"deleted": True, "id": rule_id}


@router.get("/api/alerts/evaluated")
def get_evaluated_alerts():
    return system_v2_service.evaluate_alert_rules()


@router.get("/api/reports/generate")
def generate_report(
    report_type: str = Query("Weekly Global Hazard Summary"),
    region: Optional[str] = Query(None),
    hazard_type: Optional[str] = Query(None),
    days: int = Query(7),
    format: str = Query("json", description="json or csv"),
):
    report = system_v2_service.generate_environmental_report(
        report_type=report_type, region=region, hazard_type=hazard_type, days=days
    )
    if format.lower() == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["event_id", "hazard_type", "title", "lat", "lon", "magnitude_or_value", "unit", "severity_score", "severity_level", "timestamp_utc", "source", "region"])
        for r in report["records"]:
            writer.writerow([
                r["event_id"], r["hazard_type"], r["title"], r["lat"], r["lon"],
                r["magnitude_or_value"], r["unit"], r["severity_score"], r["severity_level"],
                r["timestamp_utc"], r["source"], r["region"],
            ])
        buf.seek(0)
        return StreamingResponse(
            iter([buf.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="earthwatch_report_{report_type.lower().replace(" ", "_")}.csv"'},
        )
    return report


@router.get("/api/system/cache-stats")
def cache_stats():
    return get_cache_stats()


@router.post("/api/system/cache-clear")
def cache_clear(prefix: Optional[str] = Query(None)):
    cleared = clear_api_cache(prefix=prefix)
    return {"cleared": cleared}
