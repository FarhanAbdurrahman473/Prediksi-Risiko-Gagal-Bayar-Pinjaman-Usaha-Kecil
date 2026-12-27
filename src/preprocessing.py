import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

TARGET_COL = "MIS_Status"
LEAKAGE_COLS = ["ChgOffDate", "ChgOffPrinGr", "BalanceGross", "DisbursementDate", "DisbursementGross"]
ID_COLS = ["LoanNr_ChkDgt", "Name", "City", "Zip", "Bank"]
DROP_COLS = LEAKAGE_COLS + ID_COLS
MONEY_COLS = ["GrAppv", "SBA_Appv"]
NUMERIC_COLS = ["Term", "NoEmp", "CreateJob", "RetainedJob", "GrAppv", "SBA_Appv", "SBA_Portion"]
CATEGORICAL_COLS = ["State", "BankState", "Sector", "NewExist", "UrbanRural", "RevLineCr", "LowDoc"]
BINARY_COLS = ["IsFranchise", "RealEstate", "SameState"]
FEATURE_COLS = NUMERIC_COLS + BINARY_COLS + CATEGORICAL_COLS

RAW_DEFAULT = Path(__file__).resolve().parents[1] / "SBAnational.csv"

SECTOR_GROUPS = {"31": "31-33", "32": "31-33", "33": "31-33",
                 "44": "44-45", "45": "44-45",
                 "48": "48-49", "49": "48-49"}


def resolve_data_path(path=None):
    if path:
        p = Path(path)
        if p.exists():
            return p
    candidates = [
        RAW_DEFAULT,
        Path.cwd() / "SBAnational.csv",
        Path.cwd() / "UAP" / "SBAnational.csv",
        Path(__file__).resolve().parents[2] / "UAP" / "SBAnational.csv",
    ]
    for p in candidates:
        if p.exists():
            return p
    raise FileNotFoundError("SBAnational.csv tidak ditemukan. Letakkan file di folder UAP atau set path manual.")


def _clean_money(series):
    return pd.to_numeric(series.astype(str).str.replace(r"[$,]", "", regex=True).str.strip(), errors="coerce")


def _clean_approval_fy(series):
    s = series.astype(str).str.strip()
    s = s.str.extract(r"(\d{4})", expand=False)
    return pd.to_numeric(s, errors="coerce")


def _normalize_cat(series, valid=None, unknown="Unknown"):
    s = series.astype(str).str.strip().str.upper()
    s = s.replace({"": unknown, "NAN": unknown, "NONE": unknown, "NULL": unknown, "<NA>": unknown})
    if valid is not None:
        s = s.where(s.isin(valid), unknown)
    return s


def load_raw(path=None, nrows=None):
    return pd.read_csv(resolve_data_path(path), low_memory=False, nrows=nrows)


def build_features(df):
    """Hitung/normalisasi fitur turunan secara konsisten (dipakai training & web)."""
    df = df.copy()

    for col in MONEY_COLS + ["DisbursementGross", "BalanceGross", "ChgOffPrinGr"]:
        if col in df.columns:
            # only clean if still object-like/money formatted
            if df[col].dtype == object:
                df[col] = _clean_money(df[col])
            else:
                df[col] = pd.to_numeric(df[col], errors="coerce")

    for col in ["Term", "NoEmp", "CreateJob", "RetainedJob", "FranchiseCode", "UrbanRural", "ApprovalFY"]:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    # NewExist: 1.0/1 = Existing, 2.0/2 = New, lainnya Unknown
    ne_raw = pd.to_numeric(df.get("NewExist", pd.Series([np.nan] * len(df), index=df.index)), errors="coerce")
    df["NewExist"] = ne_raw.map({1.0: "Existing", 2.0: "New", 1: "Existing", 2: "New"}).fillna("Unknown")

    # UrbanRural: 1 = Urban, 2 = Rural, 0/others = Unknown
    ur_raw = pd.to_numeric(df.get("UrbanRural", pd.Series([np.nan] * len(df), index=df.index)), errors="coerce")
    df["UrbanRural"] = ur_raw.map({1.0: "Urban", 2.0: "Rural", 1: "Urban", 2: "Rural"}).fillna("Unknown")

    df["RevLineCr"] = _normalize_cat(df.get("RevLineCr", "Unknown"), valid={"Y", "N"}, unknown="Unknown")
    df["LowDoc"] = _normalize_cat(df.get("LowDoc", "Unknown"), valid={"Y", "N"}, unknown="Unknown")
    df["State"] = _normalize_cat(df.get("State", "Unknown"), unknown="Unknown")
    df["BankState"] = _normalize_cat(df.get("BankState", "Unknown"), unknown="Unknown")

    naics_raw = df["NAICS"] if "NAICS" in df.columns else pd.Series(0, index=df.index)
    naics_num = pd.to_numeric(naics_raw, errors="coerce").fillna(0)
    naics = naics_num.astype(int).astype(str).str.zfill(6)
    sector = naics.str[:2].where(naics_num != 0, "Unknown")
    sector = sector.where(sector.str.match(r"^\d{2}$"), "Unknown")
    df["Sector"] = sector.replace(SECTOR_GROUPS)

    fc_raw = df["FranchiseCode"] if "FranchiseCode" in df.columns else pd.Series(0, index=df.index)
    fc = pd.to_numeric(fc_raw, errors="coerce").fillna(0)
    df["IsFranchise"] = (~fc.isin([0, 1])).astype(np.int8)

    term = pd.to_numeric(df.get("Term", 0), errors="coerce").fillna(0)
    df["RealEstate"] = (term >= 240).astype(np.int8)

    same = (df["State"] == df["BankState"]) & (df["State"] != "Unknown") & (df["BankState"] != "Unknown")
    df["SameState"] = same.astype(np.int8)

    gr = pd.to_numeric(df.get("GrAppv", np.nan), errors="coerce")
    sba = pd.to_numeric(df.get("SBA_Appv", np.nan), errors="coerce")
    df["SBA_Portion"] = (sba / gr.replace({0: np.nan})).clip(0, 1.5)

    # ensure numeric cols exist
    for col in NUMERIC_COLS:
        if col not in df.columns:
            df[col] = np.nan
    for col in BINARY_COLS:
        if col not in df.columns:
            df[col] = 0
    for col in CATEGORICAL_COLS:
        if col not in df.columns:
            df[col] = "Unknown"
    return df


def clean_df(df):
    df = df.copy()
    df.columns = [c.strip() for c in df.columns]
    df = df[df[TARGET_COL].notna()].copy()
    df[TARGET_COL] = df[TARGET_COL].astype(str).str.strip().str.upper()
    df = df[df[TARGET_COL].isin(["P I F", "CHGOFF"])].copy()
    df["target"] = (df[TARGET_COL] == "CHGOFF").astype(np.int8)

    for col in MONEY_COLS + ["DisbursementGross", "BalanceGross", "ChgOffPrinGr"]:
        if col in df.columns:
            df[col] = _clean_money(df[col])

    if "ApprovalFY" in df.columns:
        df["ApprovalFY"] = _clean_approval_fy(df["ApprovalFY"])

    # filter sebelum drop tanggal (sesuai rencana)
    if "DisbursementDate" in df.columns:
        disb = pd.to_datetime(df["DisbursementDate"], errors="coerce")
        df = df[disb <= pd.Timestamp("2010-12-31")].copy()

    df = build_features(df)

    keep = [c for c in FEATURE_COLS + ["target"] if c in df.columns]
    return df[keep].copy()


def split_df(df, test_size=0.15, val_size=0.15, random_state=42):
    train_df, temp_df = train_test_split(df, test_size=test_size + val_size, stratify=df["target"], random_state=random_state)
    rel_val = val_size / (test_size + val_size)
    val_df, test_df = train_test_split(temp_df, test_size=1 - rel_val, stratify=temp_df["target"], random_state=random_state)
    return train_df.reset_index(drop=True), val_df.reset_index(drop=True), test_df.reset_index(drop=True)


class Preprocessor:
    def __init__(self):
        self.num_medians = {}
        self.scaler = StandardScaler()
        self.cat_maps = {}
        self.cat_vocab = {}
        self.fitted = False

    def fit(self, df):
        X = df.copy()
        for col in NUMERIC_COLS:
            self.num_medians[col] = float(pd.to_numeric(X[col], errors="coerce").median()) if col in X else 0.0
        num = self._num_frame(X, fit=True)
        self.scaler.fit(num)
        for col in CATEGORICAL_COLS:
            vals = _normalize_cat(X[col], unknown="Unknown") if col in X else pd.Series(["Unknown"] * len(X))
            cats = ["Unknown"] + sorted([v for v in vals.dropna().unique().tolist() if v != "Unknown"])
            self.cat_vocab[col] = cats
            self.cat_maps[col] = {v: i for i, v in enumerate(cats)}
        self.fitted = True
        return self

    def _num_frame(self, df, fit=False):
        out = pd.DataFrame(index=df.index)
        for col in NUMERIC_COLS:
            s = pd.to_numeric(df[col], errors="coerce") if col in df.columns else pd.Series(np.nan, index=df.index)
            med = self.num_medians.get(col, 0.0)
            if fit:
                med = float(s.median()) if s.notna().any() else 0.0
                self.num_medians[col] = med
            s = s.fillna(med)
            if col in ["NoEmp", "CreateJob", "RetainedJob", "GrAppv", "SBA_Appv"]:
                s = np.log1p(s.clip(lower=0))
            out[col] = s.astype(float)
        return out

    def transform(self, df):
        if not self.fitted:
            raise RuntimeError("Preprocessor belum di-fit.")
        X = df.copy()
        num = self._num_frame(X, fit=False)
        num_scaled = pd.DataFrame(self.scaler.transform(num), columns=NUMERIC_COLS, index=X.index)
        for col in BINARY_COLS:
            num_scaled[col] = pd.to_numeric(X[col], errors="coerce").fillna(0).astype(int).clip(0, 1).values if col in X.columns else 0
        cat_out = {}
        for col in CATEGORICAL_COLS:
            mapping = self.cat_maps[col]
            unk = mapping.get("Unknown", 0)
            vals = _normalize_cat(X[col], unknown="Unknown") if col in X.columns else pd.Series(["Unknown"] * len(X), index=X.index)
            cat_out[col] = vals.map(mapping).fillna(unk).astype(np.int64)
        cat_df = pd.DataFrame(cat_out, index=X.index)
        return num_scaled[NUMERIC_COLS + BINARY_COLS], cat_df

    def transform_one(self, payload):
        df = pd.DataFrame([payload])
        df = build_features(df)
        return self.transform(df)

    def save(self, path):
        joblib.dump(self, path)

    @staticmethod
    def load(path):
        obj = joblib.load(path)
        if not isinstance(obj, Preprocessor):
            raise TypeError("File preprocessor tidak valid")
        return obj

    def meta(self):
        return {
            "numeric_cols": NUMERIC_COLS,
            "binary_cols": BINARY_COLS,
            "categorical_cols": CATEGORICAL_COLS,
            "feature_cols": FEATURE_COLS,
            "cat_vocab": self.cat_vocab,
            "num_medians": self.num_medians,
        }


def prepare_datasets(path=None, nrows=None):
    raw = load_raw(path=path, nrows=nrows)
    clean = clean_df(raw)
    train_df, val_df, test_df = split_df(clean)
    prep = Preprocessor().fit(train_df)
    return (train_df, val_df, test_df, prep)


def save_json(obj, path):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)
