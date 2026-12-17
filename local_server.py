#!/usr/bin/env python3
"""Small local-only server for the Garmin Health Insights Lab.

It serves the Vite build and accepts CSV/JSON/ZIP imports at /api/import.
The normalizer intentionally keeps provenance fields so imported rows can be
opened from the UI without sending anything off-device.
"""

from __future__ import annotations

import csv
import io
import json
import mimetypes
import os
import re
import zipfile
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
DIST_DIR = ROOT / "dist"


def clean_key(value: str) -> str:
    return re.sub(r"[^a-z0-9]", "", value.lower())


def field(row: dict[str, Any], names: list[str]) -> Any:
    normalized = {clean_key(key): value for key, value in row.items()}
    for name in names:
        value = normalized.get(clean_key(name))
        if value not in (None, ""):
            return value
    return None


def number(value: Any) -> float | None:
    if value in (None, ""):
        return None
    match = re.search(r"-?\d+(?:\.\d+)?", str(value).replace(",", ""))
    return float(match.group(0)) if match else None


def minutes(value: Any) -> float:
    if isinstance(value, (int, float)):
        return value / 60 if value > 10000 else float(value)
    text = str(value or "")
    parts = text.split(":")
    try:
        numbers = [float(part) for part in parts]
        if len(numbers) == 3:
            return numbers[0] * 60 + numbers[1] + numbers[2] / 60
        if len(numbers) == 2:
            return numbers[0] + numbers[1] / 60
    except ValueError:
        pass
    return number(value) or 0


def activity_type(value: Any) -> str:
    text = str(value or "").lower()
    if "run" in text:
        return "Run"
    if any(word in text for word in ("bike", "ride", "cycl")):
        return "Ride"
    if "strength" in text:
        return "Strength"
    if any(word in text for word in ("walk", "hike")):
        return "Walk"
    if "swim" in text:
        return "Swim"
    return "Other"


def timestamp(value: Any) -> datetime:
    text = str(value or "").strip().replace("Z", "+00:00")
    try:
        parsed = datetime.fromisoformat(text)
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return datetime.now(timezone.utc)


def normalize(rows: list[dict[str, Any]], source_file: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    records: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str]] = set()
    warnings: list[str] = []
    for index, row in enumerate(rows):
        date = timestamp(field(row, ["date", "startTimeLocal", "startTime", "activityDate", "beginTimestamp"]))
        kind_value = field(row, ["activityType", "activityTypeName", "sport", "type", "distance", "trainingLoad"])
        duration = minutes(field(row, ["duration", "elapsedTime", "movingTime", "time", "totalTime"]))
        activity = activity_type(kind_value)
        distance = number(field(row, ["distanceKm", "distance", "totalDistance"])) or 0
        if re.search(r"mile|mi", next((key for key in row if "distance" in clean_key(key)), ""), re.I):
            distance *= 1.60934
        elif distance > 1000:
            distance /= 1000
        load = number(field(row, ["trainingLoad", "load", "aerobicTrainingEffect"]))
        if load is None and duration:
            load = round(duration * (1.25 if activity == "Run" else 1.05 if activity == "Ride" else .8))
        record = {
            "id": f"{source_file}-{index}",
            "timestamp": date.isoformat(),
            "date": date.date().isoformat(),
            "type": activity,
            "title": str(field(row, ["title", "activityName", "name"]) or f"{activity} session"),
            "durationMin": duration,
            "distanceKm": distance,
            "paceSecPerKm": number(field(row, ["avgPace", "pace", "averagePace"])),
            "powerW": number(field(row, ["avgPower", "averagePower", "power"])),
            "avgHr": number(field(row, ["avgHr", "averageHr", "averageHeartRate", "heartRate"])),
            "restingHr": number(field(row, ["restingHr", "restingHeartRate", "rhr"])),
            "hrv": number(field(row, ["hrv", "hrvMs", "heartRateVariability"])),
            "sleepScore": number(field(row, ["sleepScore", "sleepQuality"])),
            "sleepHours": minutes(field(row, ["sleepHours", "sleepDuration", "totalSleepTime", "timeAsleep"])) or None,
            "remHours": number(field(row, ["rem", "remSleep", "remHours"])),
            "deepHours": number(field(row, ["deep", "deepSleep", "deepHours"])),
            "coreHours": number(field(row, ["core", "coreSleep", "coreHours"])),
            "awakenings": number(field(row, ["awakenings", "awakeCount"])),
            "heartRateDip": number(field(row, ["heartRateDip", "hrDip"])),
            "bodyBattery": number(field(row, ["bodyBattery", "bodyBatteryValue"])),
            "stress": number(field(row, ["stress", "stressLevel", "averageStress"])),
            "trainingLoad": load,
            "calories": number(field(row, ["calories", "totalCalories"])),
            "elevationM": number(field(row, ["elevationGain", "elevation", "totalAscent"])),
            "sourceFile": source_file,
            "sourceRow": index + 2,
            "kind": "activity" if duration or activity != "Other" else "health",
        }
        fingerprint = (record["date"], record["title"], str(record["durationMin"]))
        if fingerprint in seen:
            continue
        seen.add(fingerprint)
        records.append(record)
    if not records:
        warnings.append("No normalized rows were found in the import.")
    dates = sorted(record["date"] for record in records)
    metrics = ["sleepScore", "sleepHours", "hrv", "restingHr", "bodyBattery", "stress", "trainingLoad", "distanceKm"]
    coverage = {metric: round(sum(record.get(metric) is not None for record in records) / len(records) * 100) if records else 0 for metric in metrics}
    quality = {"sourceFiles": [source_file], "rawRows": len(rows), "normalizedRows": len(records), "duplicateRows": len(rows) - len(records), "dateStart": dates[0] if dates else None, "dateEnd": dates[-1] if dates else None, "coverage": coverage, "warnings": warnings}
    return records, quality


def parse_bytes(payload: bytes, name: str) -> tuple[list[dict[str, Any]], str]:
    files: list[tuple[str, bytes]] = []
    if name.lower().endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            files = [(item.filename, archive.read(item)) for item in archive.infolist() if not item.is_dir() and item.filename.lower().endswith((".csv", ".json"))]
    else:
        files = [(name, payload)]
    rows: list[dict[str, Any]] = []
    sources: list[str] = []
    for file_name, raw in files:
        sources.append(file_name)
        text = raw.decode("utf-8-sig", errors="replace")
        if file_name.lower().endswith(".json"):
            parsed = json.loads(text)
            if isinstance(parsed, list):
                rows.extend(item for item in parsed if isinstance(item, dict))
            elif isinstance(parsed, dict):
                values = next((parsed[key] for key in ("activities", "activityList", "records", "data", "sleep") if isinstance(parsed.get(key), list)), None)
                rows.extend(values if values is not None else [parsed])
        else:
            rows.extend(list(csv.DictReader(io.StringIO(text))))
    return rows, ", ".join(sources) or name


class Handler(BaseHTTPRequestHandler):
    def _json(self, value: Any, status: int = 200) -> None:
        body = json.dumps(value).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/api/data":
            normalized = DATA_DIR / "normalized.json"
            self._json(json.loads(normalized.read_text()) if normalized.exists() else {"records": [], "quality": {"warnings": ["No local import yet."]}})
            return
        requested = (DIST_DIR if DIST_DIR.exists() else ROOT) / (self.path.lstrip("/") or "index.html")
        if not requested.exists() or requested.is_dir():
            requested = (DIST_DIR if DIST_DIR.exists() else ROOT) / "index.html"
        content = requested.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(str(requested))[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/api/import":
            self._json({"error": "not found"}, 404)
            return
        length = int(self.headers.get("Content-Length", "0"))
        try:
            payload = self.rfile.read(length)
            name = self.headers.get("X-Filename", "import")
            rows, source = parse_bytes(payload, name)
            records, quality = normalize(rows, source)
            DATA_DIR.mkdir(exist_ok=True)
            result = {"records": records, "quality": quality, "isDemo": False}
            (DATA_DIR / "normalized.json").write_text(json.dumps(result, indent=2))
            (DATA_DIR / "data-quality.json").write_text(json.dumps(quality, indent=2))
            self._json(result)
        except Exception as error:  # keep the local tool useful for malformed exports
            self._json({"error": str(error)}, 400)

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[local] {format % args}")


if __name__ == "__main__":
    port = int(os.environ.get("GARMIN_PORT", "4173"))
    print(f"Garmin Health Insights Lab: http://127.0.0.1:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
