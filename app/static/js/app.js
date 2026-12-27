function formToObject(form) {
  const fd = new FormData(form);
  const obj = {};
  for (const [k, v] of fd.entries()) {
    if (v === '') continue;
    const n = Number(v);
    // keep State/BankState/Sector as string even if numeric-like
    if (['State','BankState','Sector','NewExist','UrbanRural','RevLineCr','LowDoc','model'].includes(k)) {
      obj[k] = v;
    } else if (!Number.isNaN(n) && v.trim() !== '') {
      obj[k] = n;
    } else {
      obj[k] = v;
    }
  }
  return obj;
}

async function postJSON(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request gagal');
  return data;
}
