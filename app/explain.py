from src.preprocessing import NUMERIC_COLS, BINARY_COLS, CATEGORICAL_COLS

FEATURE_LABELS = {
    "Term": "Tenor pinjaman",
    "NoEmp": "Jumlah karyawan",
    "CreateJob": "Lapangan kerja baru",
    "RetainedJob": "Lapangan kerja dipertahankan",
    "GrAppv": "Nilai pinjaman disetujui",
    "SBA_Appv": "Jaminan SBA",
    "SBA_Portion": "Porsi jaminan SBA",
    "IsFranchise": "Waralaba",
    "RealEstate": "Dijaminkan properti",
    "SameState": "Bank dan usaha satu negara bagian",
    "State": "Negara bagian usaha",
    "BankState": "Negara bagian bank",
    "Sector": "Sektor usaha",
    "NewExist": "Usaha baru",
    "UrbanRural": "Lokasi usaha",
    "RevLineCr": "Kredit bergulir",
    "LowDoc": "Pengajuan dokumen ringkas",
}

SECTOR_NAMES = {
    "11":"Pertanian/kehutanan/perikanan","21":"Pertambangan","22":"Utilitas","23":"Konstruksi",
    "31":"Manufaktur","32":"Manufaktur","33":"Manufaktur","42":"Perdagangan grosir",
    "44":"Ritel","45":"Ritel","48":"Transportasi/pergudangan","49":"Transportasi/pergudangan",
    "51":"Informasi","52":"Keuangan & asuransi","53":"Real estat & sewa","54":"Jasa profesional",
    "55":"Manajemen perusahaan","56":"Jasa administrasi","61":"Pendidikan","62":"Kesehatan",
    "71":"Seni & hiburan","72":"Akomodasi & makanan","81":"Jasa lain","92":"Administrasi publik","Unknown":"Tidak diketahui"
}


def _display_value(feature, value):
    if value is None:
        return "-"
    if feature == "Sector":
        code = str(value)
        name = SECTOR_NAMES.get(code, code)
        return f"{name} ({code})" if code != "Unknown" else name
    if feature in ("IsFranchise", "RealEstate", "SameState"):
        v = str(value) in ["1", "True", "true"]
        if feature == "IsFranchise":
            return "Ya" if v else "Bukan waralaba"
        if feature == "RealEstate":
            return "Ya" if v else "Tidak"
        return "Ya" if v else "Tidak"
    if feature == "NewExist":
        return {"Existing":"Usaha lama","New":"Usaha baru"}.get(str(value), str(value))
    if feature == "UrbanRural":
        return {"Urban":"Perkotaan","Rural":"Pedesaan"}.get(str(value), str(value))
    if feature in ("RevLineCr", "LowDoc"):
        return {"Y":"Ya","N":"Tidak"}.get(str(value), str(value))
    if feature in ("GrAppv", "SBA_Appv"):
        try:
            n = float(value)
            # format simple id-ID style
            s = f"{n:,.0f}".replace(",", ".")
            return f"USD {s}"
        except Exception:
            return str(value)
    if feature == "SBA_Portion":
        try:
            return f"{float(value)*100:.0f}%"
        except Exception:
            return str(value)
    if feature == "Term":
        try:
            return f"{int(float(value))} bulan"
        except Exception:
            return str(value)
    if feature in ("NoEmp", "CreateJob", "RetainedJob"):
        try:
            return str(int(float(value)))
        except Exception:
            return str(value)
    return str(value)


def _baseline_for_feature(service, feature, payload):
    # baseline mirrors service baseline concept
    if feature in NUMERIC_COLS:
        meds = (service.preprocessor.num_medians if service.preprocessor else {}) or {}
        return meds.get(feature, 0.0)
    if feature in BINARY_COLS:
        return 0
    return "Unknown"


def explain_payload(service, payload, model_name="fnn", max_display=5):
    base_pred = service.predict_one(payload, model_name=model_name)
    prob = base_pred["probability"]
    base_value = base_pred["base_value"]
    threshold = base_pred["threshold"]
    band = base_pred["band"]

    # compute raw local effects (perturbation to baseline for each feature)
    raw = []
    for col in NUMERIC_COLS + BINARY_COLS + CATEGORICAL_COLS:
        p = dict(payload)
        p[col] = _baseline_for_feature(service, col, payload)
        prob_pert = service._predict_prob(p, model_name=model_name)
        # positive delta means this feature's current value increases risk vs baseline
        delta = prob - prob_pert
        raw.append({"feature": col, "delta": float(delta)})

    total = sum(x["delta"] for x in raw)
    target = prob - base_value
    # normalize to satisfy additivity (distribute proportionally; fallback to equal)
    scale = 0.0
    if abs(total) > 1e-9:
        scale = target / total
    else:
        # no signal; put everything into a tiny residual on largest? keep zeros
        scale = 0.0
    norm = []
    for item in raw:
        d = item["delta"] * scale if abs(total) > 1e-9 else 0.0
        norm.append({"feature": item["feature"], "delta": d})

    # fix rounding residual into largest abs
    resid = target - sum(x["delta"] for x in norm)
    if norm:
        norm.sort(key=lambda x: abs(x["delta"]), reverse=True)
        norm[0]["delta"] += resid

    norm.sort(key=lambda x: abs(x["delta"]), reverse=True)
    top = norm[:max_display]
    rest = norm[max_display:]
    rest_sum = sum(x["delta"] for x in rest)
    contributions = []
    for item in top:
        f = item["feature"]
        contributions.append({
            "feature": f,
            "label": FEATURE_LABELS.get(f, f),
            "display": _display_value(f, payload.get(f)),
            "delta": round(float(item["delta"]), 6),
        })
    if rest:
        contributions.append({
            "feature": "__other__",
            "label": f"Faktor kecil lainnya ({len(rest)})",
            "display": "",
            "delta": round(float(rest_sum), 6),
        })

    check_sum = sum(x["delta"] for x in contributions)
    additive_ok = abs(check_sum - target) <= 0.0055

    return {
        "model": model_name,
        "probability": round(prob, 6),
        "base_value": round(base_value, 6),
        "threshold": round(threshold, 6),
        "band": band,
        "risk_level": base_pred["risk_level"],
        "contributions": contributions,
        "additive_ok": additive_ok,
        "note": "Kontribusi dihitung dengan perturbasi lokal pada ruang probabilitas dan dinormalisasi agar aditif.",
    }
