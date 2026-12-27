/* Format helpers (id-ID) */
const fmtInt = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const fmt1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmt2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt3 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const fmtPct = (v, digits=0) => new Intl.NumberFormat('id-ID', { style:'percent', minimumFractionDigits:digits, maximumFractionDigits:digits }).format(v);
const fmtPctNum = (v, digits=0) => { // v is 0-1
  const n = v * 100;
  return new Intl.NumberFormat('id-ID', { minimumFractionDigits:digits, maximumFractionDigits:digits }).format(n);
};
const fmtMoney = (v) => 'USD ' + fmtInt.format(Math.round(Number(v)||0));
const fmtPoints = (v) => {
  const pts = v * 100;
  const sign = pts > 0 ? '+' : (pts < 0 ? '−' : '');
  const abs = new Intl.NumberFormat('id-ID', { minimumFractionDigits:0, maximumFractionDigits:1 }).format(Math.abs(pts));
  return sign + abs;
};
const fmtSignedPctPoints = (v) => fmtPoints(v);

function qs(sel, el=document){ return el.querySelector(sel); }
function qsa(sel, el=document){ return Array.from(el.querySelectorAll(sel)); }

async function postJSON(url, payload, signal) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}
async function getJSON(url) {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
