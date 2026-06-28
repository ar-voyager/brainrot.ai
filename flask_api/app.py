from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any
from uuid import uuid4

from flask import Flask, jsonify, request

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = BASE_DIR / "database" / "resources.json"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_resources() -> list[dict[str, Any]]:
    if not DATA_FILE.exists():
        return []
    with DATA_FILE.open("r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        return []
    cleaned: list[dict[str, Any]] = []
    for item in data:
        if not isinstance(item, dict):
            continue
        if "id" not in item or "title" not in item or "url" not in item:
            continue
        item.setdefault("category", "General")
        item.setdefault("description", "")
        item.setdefault("tags", [])
        item.setdefault("created_at", _now_iso())
        item.setdefault("updated_at", item["created_at"])
        cleaned.append(item)
    return cleaned


def _save_resources(resources: list[dict[str, Any]]) -> None:
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile("w", encoding="utf-8", delete=False, dir=DATA_FILE.parent) as tf:
        json.dump(resources, tf, indent=2)
        temp_name = tf.name
    Path(temp_name).replace(DATA_FILE)


def _normalize_tags(raw: Any) -> list[str]:
    if isinstance(raw, list):
        tags = [str(tag).strip() for tag in raw]
    elif isinstance(raw, str):
        tags = [part.strip() for part in re.split(r"[,|]", raw)]
    else:
        tags = []
    return [tag for tag in tags if tag]


def _validate_payload(payload: dict[str, Any], partial: bool = False) -> tuple[dict[str, Any], list[str]]:
    errors: list[str] = []
    out: dict[str, Any] = {}

    if not partial or "title" in payload:
        title = str(payload.get("title", "")).strip()
        if not title:
            errors.append("Title is required.")
        else:
            out["title"] = title

    if not partial or "url" in payload:
        url = str(payload.get("url", "")).strip()
        if not url:
            errors.append("URL is required.")
        elif not re.match(r"^https?://", url, re.IGNORECASE):
            errors.append("URL must start with http:// or https://")
        else:
            out["url"] = url

    if "category" in payload or not partial:
        category = str(payload.get("category", "General")).strip() or "General"
        out["category"] = category

    if "description" in payload or not partial:
        out["description"] = str(payload.get("description", "")).strip()

    if "tags" in payload or not partial:
        out["tags"] = _normalize_tags(payload.get("tags", []))

    return out, errors


def create_flask_app() -> Flask:
    app = Flask(__name__)

    @app.get("/resources")
    def list_resources():
        search = request.args.get("search", "").strip().lower()
        category = request.args.get("category", "all").strip().lower()
        sort = request.args.get("sort", "latest").strip().lower()

        resources = _load_resources()

        def match(item: dict[str, Any]) -> bool:
            if category != "all" and item.get("category", "").strip().lower() != category:
                return False
            if not search:
                return True
            blob = " ".join(
                [
                    str(item.get("title", "")),
                    str(item.get("description", "")),
                    str(item.get("url", "")),
                    " ".join(item.get("tags", [])),
                    str(item.get("category", "")),
                ]
            ).lower()
            return search in blob

        filtered = [r for r in resources if match(r)]

        if sort == "title":
            filtered.sort(key=lambda x: x.get("title", "").lower())
        else:
            filtered.sort(key=lambda x: x.get("updated_at", ""), reverse=True)

        categories = sorted({r.get("category", "General") for r in resources})

        return jsonify({"items": filtered, "categories": categories, "count": len(filtered), "total": len(resources)})

    @app.post("/resources")
    def create_resource():
        payload = request.get_json(silent=True) or {}
        clean, errors = _validate_payload(payload, partial=False)
        if errors:
            return jsonify({"errors": errors}), 400

        resources = _load_resources()
        now = _now_iso()
        item = {
            "id": str(uuid4()),
            **clean,
            "created_at": now,
            "updated_at": now,
        }
        resources.append(item)
        _save_resources(resources)
        return jsonify(item), 201

    @app.put("/resources/<resource_id>")
    def update_resource(resource_id: str):
        payload = request.get_json(silent=True) or {}
        clean, errors = _validate_payload(payload, partial=True)
        if errors:
            return jsonify({"errors": errors}), 400

        resources = _load_resources()
        for idx, item in enumerate(resources):
            if item.get("id") == resource_id:
                updated = {**item, **clean, "updated_at": _now_iso()}
                resources[idx] = updated
                _save_resources(resources)
                return jsonify(updated)

        return jsonify({"error": "Resource not found"}), 404

    @app.delete("/resources/<resource_id>")
    def delete_resource(resource_id: str):
        resources = _load_resources()
        kept = [item for item in resources if item.get("id") != resource_id]
        if len(kept) == len(resources):
            return jsonify({"error": "Resource not found"}), 404
        _save_resources(kept)
        return ("", 204)

    return app

