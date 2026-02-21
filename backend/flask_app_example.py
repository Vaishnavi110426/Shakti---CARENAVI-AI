import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
import math

from flask import Flask, jsonify, redirect, render_template, request, url_for

from web3_integration_example import (
    DEFAULT_CHAIN_ID,
    load_contract_meta,
    store_report_hash,
    verify_report_hash,
)

try:
    from flask_cors import CORS
except ImportError:
    CORS = None

try:
    from pymongo import MongoClient
    from pymongo.errors import PyMongoError
except ImportError:
    MongoClient = None
    PyMongoError = Exception


BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_QR_DIR = BASE_DIR / "static" / "qr_codes"
TEMPLATES_DIR = BASE_DIR / "templates"
EMERGENCY_JSON = BASE_DIR / "backend" / "emergency_records.json"
PUBLIC_APP_URL = os.getenv("PUBLIC_APP_URL", "http://127.0.0.1:5000")

app = Flask(__name__, template_folder=str(TEMPLATES_DIR), static_folder=str(BASE_DIR / "static"))
if CORS is not None:
    CORS(app)

MONGO_URI = os.getenv("MONGO_URI", "mongodb://127.0.0.1:27017/")
MONGO_DB = os.getenv("MONGO_DB", "CARENAVIAI")
MONGO_BLOCKCHAIN_COLLECTION = os.getenv("MONGO_BLOCKCHAIN_COLLECTION", "blockchain_audit")
MONGO_HOSPITAL_COLLECTION = os.getenv("MONGO_HOSPITAL_COLLECTION", "Hospital_db")

_mongo_client = None


def _get_audit_collection():
    global _mongo_client
    if MongoClient is None:
        return None
    if _mongo_client is None:
        _mongo_client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=2500)
    try:
        _mongo_client.admin.command("ping")
    except Exception:
        return None
    return _mongo_client[MONGO_DB][MONGO_BLOCKCHAIN_COLLECTION]


def _get_hospital_collection():
    global _mongo_client
    if MongoClient is None:
        return None
    if _mongo_client is None:
        _mongo_client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=2500)
    try:
        _mongo_client.admin.command("ping")
    except Exception:
        return None
    return _mongo_client[MONGO_DB][MONGO_HOSPITAL_COLLECTION]


def _record_filter(record):
    return {
        "report_id": int(record["report_id"]),
        "report_hash": str(record["report_hash"]).lower(),
        "chain_id": int(record["chain_id"]),
        "contract_address": str(record["contract_address"]).lower(),
    }


def _to_public_record(record):
    if not record:
        return None
    normalized = dict(record)
    if "_id" in normalized:
        normalized["_id"] = str(normalized["_id"])
    return normalized


def _upsert_audit_record(record):
    collection = _get_audit_collection()
    if collection is None:
        return "skip_mongo"
    key_filter = _record_filter(record)
    result = collection.update_one(key_filter, {"$set": record}, upsert=True)
    return "inserted" if result.upserted_id is not None else "updated"


def _load_audit_records(report_id=None):
    collection = _get_audit_collection()
    if collection is None:
        return []
    query = {}
    if report_id is not None:
        query["report_id"] = int(report_id)
    records = list(collection.find(query).sort("_id", -1))
    return [_to_public_record(r) for r in records]


def _load_emergency_record():
    if not EMERGENCY_JSON.exists():
        return None
    try:
        with EMERGENCY_JSON.open("r", encoding="utf-8") as f:
            data = json.load(f)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def _save_emergency_record(record: dict):
    EMERGENCY_JSON.parent.mkdir(parents=True, exist_ok=True)
    with EMERGENCY_JSON.open("w", encoding="utf-8") as f:
        json.dump(record, f, indent=2)


def _resolve_contract_address():
    env_address = os.getenv("REPORT_REGISTRY_ADDRESS", "")
    if env_address:
        return env_address
    address, _ = load_contract_meta()
    return address


@app.get("/")
def home():
    record = _load_emergency_record()
    qr_exists = bool(record and record.get("qr_image"))
    qr_image = record.get("qr_image") if record else None
    return render_template(
        "home.html",
        qr_exists=qr_exists,
        qr_image=qr_image,
    )


@app.get("/health")
def health():
    mongo_ok = False
    try:
        coll = _get_audit_collection()
        if coll is not None:
            coll.database.client.admin.command("ping")
            mongo_ok = True
    except Exception:
        mongo_ok = False
    return jsonify({"ok": True, "mongo": mongo_ok})


@app.post("/api/blockchain/store")
def store_hash():
    try:
        payload = request.get_json(force=True)
        report_id = int(payload["report_id"])
        report_hash = str(payload["report_hash"]).lower()

        result = store_report_hash(report_id, report_hash)
        chain_id = int(os.getenv("CHAIN_ID", str(DEFAULT_CHAIN_ID)))
        contract_address = _resolve_contract_address()

        audit_record = {
            "report_id": report_id,
            "report_hash": report_hash,
            "tx_hash": result["tx_hash"],
            "status": int(result["status"]),
            "block_number": int(result["block_number"]),
            "gas_used": int(result["gas_used"]),
            "chain_id": chain_id,
            "contract_address": contract_address,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        audit_action = _upsert_audit_record(audit_record)

        return jsonify(
            {
                "ok": result["status"] == 1,
                "tx_hash": result["tx_hash"],
                "block_number": result["block_number"],
                "gas_used": result["gas_used"],
                "audit_backend": "mongodb" if audit_action != "skip_mongo" else "skip",
                "audit_action": audit_action,
            }
        )
    except PyMongoError as exc:
        return jsonify({"ok": False, "error": f"MongoDB error: {exc}"}), 500
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


@app.get("/api/blockchain/verify")
def verify_hash():
    try:
        report_id = int(request.args["report_id"])
        report_hash = str(request.args["report_hash"]).lower()

        is_valid = verify_report_hash(report_id, report_hash)
        latest_record = None
        records = _load_audit_records(report_id=report_id)
        for rec in records:
            if rec.get("report_hash") == report_hash:
                latest_record = rec
                break
        return jsonify(
            {
                "ok": True,
                "is_valid": bool(is_valid),
                "audit_record": latest_record,
            }
        )
    except PyMongoError as exc:
        return jsonify({"ok": False, "error": f"MongoDB error: {exc}"}), 500
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


@app.get("/api/blockchain/audit")
def audit_records():
    try:
        report_id = request.args.get("report_id")
        records = _load_audit_records(report_id=report_id)
        return jsonify({"ok": True, "count": len(records), "records": records})
    except PyMongoError as exc:
        return jsonify({"ok": False, "error": f"MongoDB error: {exc}"}), 500
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return r * c


@app.get("/api/hospitals/nearby")
def hospitals_nearby():
    try:
        lat = float(request.args.get("lat"))
        lon = float(request.args.get("long") or request.args.get("lon"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "lat and long are required floats"}), 400

    limit = min(int(request.args.get("limit", 10)), 50)

    coll = _get_hospital_collection()
    if coll is None:
        return jsonify({"ok": False, "error": "MongoDB not available"}), 500

    docs = list(coll.find({}, {"_id": 0}))
    enriched = []
    for d in docs:
        try:
            hlat = float(d.get("latitude"))
            hlon = float(d.get("longitude"))
        except (TypeError, ValueError):
            continue
        dist = _haversine_km(lat, lon, hlat, hlon)
        enriched.append(
            {
                "id": d.get("id") or d.get("hospital_id"),
                "name": d.get("hospital_name") or d.get("name"),
                "latitude": hlat,
                "longitude": hlon,
                "contact": d.get("contact"),
                "type": d.get("type"),
                "google_map_link": d.get("google_map_link"),
                "distance_km": round(dist, 2),
            }
        )

    enriched.sort(key=lambda x: x["distance_km"])
    return jsonify({"ok": True, "count": len(enriched[:limit]), "hospitals": enriched[:limit]})


@app.get("/enter-details")
def enter_details():
    return render_template("enter_details.html")


@app.post("/generate-qr")
def generate_qr():
    name = request.form.get("name", "").strip()
    age = request.form.get("age", "").strip()
    blood_group = request.form.get("blood_group", "").strip()
    emergency_contact = request.form.get("emergency_contact", "").strip()
    allergies = request.form.get("allergies", "").strip()

    if not (name and age and blood_group and emergency_contact):
        return redirect(url_for("enter_details"))

    try:
        age_int = int(age)
        if age_int <= 0:
            raise ValueError
    except ValueError:
        return redirect(url_for("enter_details"))

    public_id = uuid.uuid4().hex
    qr_url = f"{PUBLIC_APP_URL}/emergency/{public_id}"

    import qrcode

    STATIC_QR_DIR.mkdir(parents=True, exist_ok=True)
    qr_path = STATIC_QR_DIR / f"{public_id}.png"
    img = qrcode.make(qr_url)
    img.save(qr_path)

    record = {
        "public_id": public_id,
        "name": name,
        "age": age_int,
        "blood_group": blood_group,
        "emergency_contact": emergency_contact,
        "allergies": allergies,
        "qr_image": f"{public_id}.png",
        "qr_url": qr_url,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _save_emergency_record(record)
    return redirect(url_for("home"))


@app.get("/emergency/<public_id>")
def emergency_profile(public_id):
    record = _load_emergency_record()
    if not record or record.get("public_id") != public_id:
        return "Emergency profile not found", 404
    return render_template("emergency_profile.html", record=record)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=True)
