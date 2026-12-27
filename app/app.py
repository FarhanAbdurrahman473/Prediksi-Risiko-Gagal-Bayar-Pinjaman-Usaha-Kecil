import csv
import io
from pathlib import Path

from flask import Flask, jsonify, render_template, request, send_file, redirect, url_for

from app.explain import explain_payload
from app.inference import ModelService
from src.preprocessing import load_json

ROOT = Path(__file__).resolve().parents[1]
app = Flask(__name__)
service = ModelService(models_dir=ROOT / "models")


def _default_meta():
    return {
        "numeric_cols": ["Term", "NoEmp", "CreateJob", "RetainedJob", "GrAppv", "SBA_Appv", "SBA_Portion"],
        "binary_cols": ["IsFranchise", "RealEstate", "SameState"],
        "categorical_cols": ["State", "BankState", "Sector", "NewExist", "UrbanRural", "RevLineCr", "LowDoc"],
        "cat_vocab": {
            "State": ["Unknown"], "BankState": ["Unknown"],
            "Sector": ["Unknown", "11", "21", "22", "23", "31", "32", "33", "42", "44", "45", "48", "49", "51", "52", "53", "54", "56", "61", "62", "71", "72", "81", "92"],
            "NewExist": ["Unknown", "Existing", "New"], "UrbanRural": ["Unknown", "Urban", "Rural"],
            "RevLineCr": ["Unknown", "Y", "N"], "LowDoc": ["Unknown", "Y", "N"],
        },
        "defaults": {"Term": 84, "NoEmp": 5, "CreateJob": 0, "RetainedJob": 5, "GrAppv": 100000, "SBA_Appv": 80000, "SBA_Portion": 0.8, "IsFranchise": 0, "RealEstate": 0, "SameState": 1, "State": "CA", "BankState": "CA", "Sector": "72", "NewExist": "Existing", "UrbanRural": "Urban", "RevLineCr": "N", "LowDoc": "N"},
    }


def _load_static_json(name, default):
    p = ROOT / "app" / "static" / "data" / name
    if p.exists():
        try:
            return load_json(p)
        except Exception:
            return default
    return default


@app.get("/")
def index():
    return render_template("assess.html", active="assess")


# legacy redirects
@app.get("/predict-page")
def predict_page():
    return redirect(url_for("index"))


@app.get("/explain-page")
def explain_page():
    return redirect(url_for("index"))


@app.get("/simulate-page")
def simulate_page():
    return redirect(url_for("index"))


@app.get("/dashboard")
def dashboard_page():
    return render_template("dashboard.html", active="dashboard")


@app.get("/dashboard-page")
def dashboard_page_legacy():
    return redirect(url_for("dashboard_page"))


@app.get("/portofolio")
def portfolio_page():
    return render_template("portfolio.html", active="portfolio")


@app.get("/model")
def model_page():
    return render_template("model.html", active="model")


@app.get("/unggah-massal")
def batch_page():
    return render_template("batch.html", active="batch")


@app.get("/tentang-data")
def about_page():
    return render_template("about.html", active="about")


@app.get("/api/meta")
def api_meta():
    meta = service.meta or _default_meta()
    meta["available_models"] = service.available_models or ["fnn"]
    meta["model_loaded"] = bool(service.available_models)
    meta["thresholds"] = {m: service.threshold_for(m) for m in meta["available_models"]}
    meta["base_values"] = {m: service.base_value_for(m) for m in meta["available_models"]}
    meta["defaults"] = (meta.get("defaults") or _default_meta()["defaults"])
    meta["example"] = _load_static_json("example.json", {"note": "Contoh dari data uji.", "payload": meta["defaults"]})
    meta["features"] = _load_static_json("features.json", {})
    return jsonify(meta)


@app.post("/api/predict")
def api_predict():
    payload = request.get_json(force=True) or {}
    model = payload.pop("model", "fnn")
    try:
        result = service.predict_one(payload, model_name=model)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.post("/api/explain")
def api_explain():
    payload = request.get_json(force=True) or {}
    model = payload.pop("model", "fnn")
    try:
        result = explain_payload(service, payload, model_name=model)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.post("/api/batch")
def api_batch():
    model = request.form.get("model", "fnn")
    file = request.files.get("file")
    if not file:
        return jsonify({"error": "File CSV diperlukan"}), 400
    text = file.read().decode("utf-8-sig", errors="ignore")
    reader = csv.DictReader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return jsonify({"error": "File CSV kosong atau kolom tidak terbaca."}), 400
    required_any = {"Term", "GrAppv", "SBA_Appv", "Sector", "NAICS"}
    if not (set(rows[0].keys()) & required_any):
        return jsonify({"error": "Kolom tidak dikenali. Pastikan CSV punya kolom seperti Term, GrAppv, SBA_Appv, Sector/NAICS. Unduh templat CSV."}), 400
    if len(rows) > 500:
        return jsonify({"error": f"File berisi {len(rows)} baris. Batasnya 500 baris."}), 400
    preds = service.predict_batch(rows, model_name=model)
    out = io.StringIO()
    base_fields = list(rows[0].keys())
    extra = ["prob_default", "label", "risk_level", "model"]
    fieldnames = base_fields + [k for k in extra if k not in base_fields]
    writer = csv.DictWriter(out, fieldnames=fieldnames)
    writer.writeheader()
    for p in preds:
        row = dict(p["input"])
        row.update({k: p[k] for k in ["prob_default", "label", "risk_level", "model"]})
        writer.writerow(row)
    mem = io.BytesIO(out.getvalue().encode("utf-8"))
    return send_file(mem, mimetype="text/csv", as_attachment=True, download_name="predictions.csv")


@app.get("/api/metrics")
def api_metrics():
    metrics_path = ROOT / "models" / "metrics.json"
    if metrics_path.exists():
        return jsonify(load_json(metrics_path))
    return jsonify({"status": "not_available", "message": "metrics.json belum ada. Jalankan notebook training."})


@app.get("/api/experiments")
def api_experiments():
    exp_path = ROOT / "models" / "experiments.json"
    if exp_path.exists():
        return jsonify(load_json(exp_path))
    return jsonify({"status": "not_available", "message": "experiments.json belum ada. Jalankan notebook training."})


@app.get("/health")
def health():
    return {"ok": True, "models": service.available_models}


if __name__ == "__main__":
    app.run(debug=True)
