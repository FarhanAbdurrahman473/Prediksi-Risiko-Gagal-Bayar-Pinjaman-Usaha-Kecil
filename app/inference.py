from pathlib import Path
import numpy as np
from src.preprocessing import Preprocessor, load_json, build_features, FEATURE_COLS, NUMERIC_COLS, BINARY_COLS, CATEGORICAL_COLS

ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = ROOT / "models"

try:
    import onnxruntime as ort
except Exception:
    ort = None


def _to_native(v):
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        return float(v)
    if isinstance(v, (np.bool_,)):
        return bool(v)
    return v


class ModelService:
    def __init__(self, models_dir=None):
        self.models_dir = Path(models_dir) if models_dir else MODELS_DIR
        self.preprocessor = None
        self.meta = None
        self.metrics = None
        self.sessions = {}
        self.calibrators = {}
        self.baseline_payload = None
        self.base_values = {}
        self.load()

    def load(self):
        prep_path = self.models_dir / "preprocessor.joblib"
        meta_path = self.models_dir / "meta.json"
        metrics_path = self.models_dir / "metrics.json"
        self.preprocessor = Preprocessor.load(prep_path) if prep_path.exists() else None
        self.meta = load_json(meta_path) if meta_path.exists() else (self.preprocessor.meta() if self.preprocessor else None)
        self.metrics = load_json(metrics_path) if metrics_path.exists() else None
        self.sessions = {}
        self.calibrators = {}
        if ort is not None:
            for name in ["fnn", "tabnet"]:
                p = self.models_dir / f"{name}.onnx"
                if p.exists():
                    self.sessions[name] = ort.InferenceSession(str(p), providers=["CPUExecutionProvider"])
        # load calibrators if present
        try:
            import joblib
            for name in ["fnn", "tabnet", "xgboost", "random_forest"]:
                cp = self.models_dir / f"calibrator_{name}.joblib"
                if cp.exists():
                    self.calibrators[name] = joblib.load(cp)
            # generic fallback
            g = self.models_dir / "calibrator.joblib"
            if g.exists() and "fnn" not in self.calibrators:
                self.calibrators["fnn"] = joblib.load(g)
        except Exception:
            pass
        self._build_baseline()
        self._compute_base_values()

    @property
    def available_models(self):
        return sorted(self.sessions.keys())

    def threshold_for(self, model_name):
        cal = self.calibrators.get(model_name)
        if cal is not None and self.metrics:
            calib = self.metrics.get("calibration") or {}
            if calib.get("model") == model_name and calib.get("thr_cal") is not None:
                return float(calib["thr_cal"])
            if self.metrics.get("thr_cal") is not None:
                return float(self.metrics["thr_cal"])
        if self.metrics and model_name in self.metrics.get("models", {}):
            t = self.metrics["models"][model_name].get("threshold")
            if t is not None:
                return float(t)
        return 0.5

    def _build_baseline(self):
        # baseline = "rata-rata pinjaman" proxy: median numerik, binary 0, kategorikal Unknown
        if not self.meta:
            self.baseline_payload = {}
            return
        b = {}
        meds = (self.preprocessor.num_medians if self.preprocessor else {}) or {}
        for c in NUMERIC_COLS:
            b[c] = float(meds.get(c, 0.0))
        for c in BINARY_COLS:
            b[c] = 0
        for c in CATEGORICAL_COLS:
            b[c] = "Unknown"
        # keep a sensible reference state pair unknown
        self.baseline_payload = b

    def _compute_base_values(self):
        self.base_values = {}
        if not self.sessions or not self.preprocessor or not self.baseline_payload:
            return
        for name in self.available_models:
            try:
                self.base_values[name] = self._predict_prob(self.baseline_payload, name)
            except Exception:
                pass

    def base_value_for(self, model_name):
        if model_name in self.base_values:
            return self.base_values[model_name]
        if self.base_values:
            # fallback to first
            k = sorted(self.base_values.keys())[0]
            return self.base_values[k]
        return 0.18

    def sanitize_payload(self, payload):
        # normalize/derive fields via single source of truth
        p = dict(payload or {})
        # pass through raw-like fields; build_features handles coercion/derivation
        try:
            import pandas as pd
            df = build_features(pd.DataFrame([p]))
            row = df.iloc[0].to_dict()
        except Exception:
            row = dict(p)
        clean = {}
        for c in NUMERIC_COLS + BINARY_COLS + CATEGORICAL_COLS:
            clean[c] = row.get(c, p.get(c))
        # keep any extra user fields harmlessly out of model input; return feature payload
        return clean

    def _prepare(self, payload):
        if self.preprocessor is None:
            raise RuntimeError("Preprocessor belum tersedia. Jalankan notebook training terlebih dahulu.")
        p = self.sanitize_payload(payload)
        num_df, cat_df = self.preprocessor.transform_one(p)
        x_num = num_df.to_numpy(dtype=np.float32)
        x_cat = cat_df.to_numpy(dtype=np.int64)
        return x_num, x_cat, p

    def _predict_prob(self, payload, model_name):
        if model_name not in self.sessions:
            if not self.sessions:
                raise RuntimeError("Model ONNX belum tersedia. Jalankan notebook untuk ekspor model.")
            model_name = self.available_models[0]
        x_num, x_cat, _ = self._prepare(payload)
        sess = self.sessions[model_name]
        inputs = {i.name for i in sess.get_inputs()}
        feed = {}
        if "x_num" in inputs:
            feed["x_num"] = x_num
        if "x_cat" in inputs:
            feed["x_cat"] = x_cat
        if not feed:
            feed[sess.get_inputs()[0].name] = np.concatenate([x_num, x_cat.astype(np.float32)], axis=1)
        out = sess.run(None, feed)[0]
        prob = float(np.array(out).reshape(-1)[0])
        # calibrate if calibrator exists
        cal = self.calibrators.get(model_name)
        if cal is not None:
            try:
                prob = float(cal.predict([prob])[0])
            except Exception:
                pass
        return max(0.0, min(1.0, prob))

    def band_for(self, prob, threshold):
        if prob >= threshold:
            return "high"
        if prob >= 0.5 * threshold:
            return "review"
        return "ok"

    def label_for_band(self, band):
        return {"ok": "Risiko rendah", "review": "Perlu ditinjau", "high": "Risiko tinggi"}.get(band, "Perlu ditinjau")

    def predict_one(self, payload, model_name="fnn"):
        if model_name not in self.sessions:
            if not self.sessions:
                raise RuntimeError("Model ONNX belum tersedia. Jalankan notebook untuk ekspor model.")
            model_name = self.available_models[0]
        prob = self._predict_prob(payload, model_name)
        threshold = self.threshold_for(model_name)
        band = self.band_for(prob, threshold)
        base_value = self.base_value_for(model_name)
        clean = self.sanitize_payload(payload)
        return {
            "model": model_name,
            "probability": prob,
            "prob_default": prob,  # compat
            "prob_pif": 1 - prob,
            "label": "CHGOFF" if prob >= threshold else "PIF",
            "risk_level": self.label_for_band(band),
            "band": band,
            "threshold": threshold,
            "base_value": base_value,
            "input": {k: _to_native(v) for k, v in clean.items()},
        }

    def predict_batch(self, rows, model_name="fnn"):
        results = []
        for row in rows:
            r = self.predict_one(row, model_name=model_name)
            r["input"] = row
            results.append(r)
        return results
