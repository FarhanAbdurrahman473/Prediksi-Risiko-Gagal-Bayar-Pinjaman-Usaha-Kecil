(() => {
'use strict';

// Jika file ini ada, dashboard memakai data asli. Jika tidak, dipakai SAMPLE
// dan label "Data contoh" tampil di setiap kartu. Bentuk SAMPLE = bentuk JSON.
const DATA_URL = '/static/data/dashboard.json';
const METRICS_URL = '/api/metrics';
const MODEL_ORDER = ['fnn', 'tabnet', 'xgboost', 'random_forest', 'fnn_e4_no_term_realestate'];
const MODEL_LABELS = {
  fnn: 'FNN', tabnet: 'TabNet', xgboost: 'XGBoost',
  random_forest: 'Random Forest', fnn_e4_no_term_realestate: 'FNN E4'
};
const MODEL_COLORS = ['#0095FF', '#0FA968', '#884DFF', '#F2784B', '#FA5A7D'];
const METRIC_K = ['accuracy', 'precision', 'recall', 'f1', 'roc_auc', 'pr_auc'];

const nums = (n, f) => Array.from({length: n}, (_, i) => f(i));
const SAMPLE = {
  kpis: [
    {tone: 'pink',  icon: 'i-port',   value: '899.164', label: 'Total pinjaman', note: '27 kolom, 17 fitur dipakai'},
    {tone: 'peach', icon: 'i-info',   value: '17,5%',   label: 'Gagal bayar',    note: 'kelas minoritas (CHGOFF)'},
    {tone: 'mint',  icon: 'i-model',  value: '0,77',    label: 'F1 terbaik',     note: 'TabNet, data uji'},
    {tone: 'lilac', icon: 'i-assess', value: '2',       label: 'Model dilatih',  note: 'FNN dan TabNet'}
  ],
  trend: {
    labels: nums(11, i => String(2000 + i)),
    series: [
      {name: 'Semua pinjaman', values: [14, 15, 16, 17, 18, 16, 17, 19, 24, 29, 22]},
      {name: 'Properti',       values: [2, 2, 3, 3, 4, 3, 4, 5, 7, 9, 6]},
      {name: 'Non-properti',   values: [18, 19, 21, 22, 23, 21, 22, 25, 31, 36, 28]}
    ]
  },
  metrics: {
    labels: ['Accuracy', 'Precision', 'Recall', 'F1', 'ROC-AUC'],
    series: [
      {name: 'FNN',    values: [0.91, 0.78, 0.72, 0.75, 0.95]},
      {name: 'TabNet', values: [0.92, 0.80, 0.74, 0.77, 0.96]}
    ]
  },
  roc: {
    series: [
      {name: 'FNN',    values: [0, .62, .78, .86, .91, .94, .96, .98, .99, .995, 1], auc: 0.95},
      {name: 'TabNet', values: [0, .66, .81, .88, .92, .95, .97, .98, .99, .997, 1], auc: 0.96}
    ]
  },
  sectors: [
    {name: 'Akomodasi & makanan', short: 'Akom.', code: 72, actual: 25, pred: 24},
    {name: 'Konstruksi',          short: 'Konst.', code: 23, actual: 23, pred: 22},
    {name: 'Ritel',               short: 'Ritel', code: 44, actual: 20, pred: 19},
    {name: 'Manufaktur',          short: 'Manuf.', code: 31, actual: 18, pred: 18},
    {name: 'Jasa profesional',    short: 'Jasa', code: 54, actual: 16, pred: 17},
    {name: 'Kesehatan',           short: 'Kes.', code: 62, actual: 9,  pred: 10}
  ],
  confusion: {model: 'TabNet', tn: 104700, fp: 6575, fn: 6500, tp: 17100}
  // states: {TX: 17.2, CA: 15.1, ...}  (opsional; jika kosong dibuat nilai contoh)
};

const TILES = ['AK . . . . . . . . . ME', '. . . . . . . . . VT NH', 'WA ID MT ND MN IL WI MI NY RI MA',
  'OR NV WY SD IA IN OH PA NJ CT .', 'CA UT CO NE MO KY WV VA MD DE .', '. AZ NM KS AR TN NC SC DC . .',
  '. . . OK LA MS AL GA . . .', 'HI . . TX . . . . FL . .'].map(r => r.split(' '));
const COL = ['#884DFF', '#0FA968', '#FF5B5B'];
const TONE = ['#0A7FD8', '#0C8F59', '#7B3FF0', '#C26A00'];

const $ = (s, r = document) => r.querySelector(s);
const nf = (n, d = 0) => n.toLocaleString('id-ID', {minimumFractionDigits: d, maximumFractionDigits: d});
const legend = s => `<div class="legend">${s.map(x => `<span><i style="background:${x.color}"></i>${x.name}</span>`).join('')}</div>`;

// Kurva halus (Catmull-Rom diubah menjadi Bezier)
function curve(p) {
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += `C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c[0]},${c[1]}`;
  }
  return d;
}

function frame(o, W, H, L, T, ih) {
  let s = '';
  for (let v = 0; v <= o.max + 1e-9; v += o.step) {
    const y = T + ih * (1 - v / o.max);
    s += `<line x1="${L}" x2="${W - 8}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" class="tick">${o.tick ? o.tick(v) : v}</text>`;
  }
  return s;
}

function lineChart(el, o) {
  const W = o.w || 460, H = 230, L = 38, R = 12, T = 12, B = 26, iw = W - L - R, ih = H - T - B, n = o.labels.length;
  o.series.forEach((s, k) => s.color = s.color || COL[k]);
  o.max = o.max || Math.ceil(Math.max(...o.series.flatMap(s => s.values)) / o.step) * o.step;
  const x = i => L + iw * i / (n - 1), y = v => T + ih * (1 - v / o.max);
  let s = frame(o, W, H, L, T, ih);
  o.labels.forEach((t, i) => { if (i % (o.every || 1) === 0) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="tick">${t}</text>`; });
  o.series.forEach((se, k) => {
    const d = curve(se.values.map((v, i) => [x(i), y(v)]));
    if (o.area) s += `<defs><linearGradient id="${o.id}${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.color}" stop-opacity=".3"/><stop offset="1" stop-color="${se.color}" stop-opacity="0"/></linearGradient></defs><path d="${d}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="url(#${o.id}${k})"/>`;
    s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="3" stroke-linecap="round"/>`;
  });
  s += `<g class="hov" display="none"><line y1="${T}" y2="${T + ih}" class="guide"/>${o.series.map(se => `<circle r="5" fill="${se.color}" stroke="#fff" stroke-width="2"/>`).join('')}</g><rect x="${L}" y="${T}" width="${iw}" height="${ih}" fill="transparent"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="min-width:${W * .8 | 0}px" role="img" aria-label="${o.label}">${s}</svg><div class="tip" hidden></div>${legend(o.series)}`;

  const svg = $('svg', el), g = $('.hov', svg), tip = $('.tip', el);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / iw * (n - 1))));
    g.setAttribute('display', 'inline');
    const ln = $('line', g); ln.setAttribute('x1', x(i)); ln.setAttribute('x2', x(i));
    g.querySelectorAll('circle').forEach((c, k) => { c.setAttribute('cx', x(i)); c.setAttribute('cy', y(o.series[k].values[i])); });
    tip.hidden = false;
    tip.style.left = Math.min(85, Math.max(15, x(i) / W * 100)) + '%';
    tip.innerHTML = `<b>${o.labels[i]}</b>` + o.series.map(se => `${se.name}: ${o.fmt(se.values[i])}`).join('<br>');
  });
  svg.addEventListener('pointerleave', () => { g.setAttribute('display', 'none'); tip.hidden = true; });
}

function barChart(el, o) {
  const W = o.w || 560, H = 230, L = 38, R = 8, T = 12, B = 26, iw = W - L - R, ih = H - T - B, n = o.labels.length, m = o.series.length;
  const g = iw / n, bw = Math.min(14, g * .7 / m), y = v => T + ih * (1 - v / o.max);
  o.series.forEach((s, k) => s.color = s.color || COL[k]);
  let s = frame(o, W, H, L, T, ih);
  o.labels.forEach((t, i) => {
    const x0 = L + g * i + (g - (m * bw + (m - 1) * 3)) / 2;
    s += `<text x="${L + g * i + g / 2}" y="${H - 6}" text-anchor="middle" class="tick">${t}</text>`;
    o.series.forEach((se, k) => {
      const v = se.values[i];
      s += `<rect x="${x0 + k * (bw + 3)}" y="${y(v)}" width="${bw}" height="${y(0) - y(v)}" rx="3" fill="${se.color}"><title>${t}, ${se.name}: ${o.fmt(v)}</title></rect>`;
    });
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="min-width:${W * .8 | 0}px" role="img" aria-label="${o.label}">${s}</svg>${legend(o.series)}`;
}

let cur;
function render(d, sample) {
  cur = d;
  document.querySelectorAll('[data-sample]').forEach(e => e.hidden = !sample);

  const modelEntries = d.models || {};
  const keys = MODEL_ORDER.filter(k => modelEntries[k]);
  const colors = MODEL_COLORS.slice(0, keys.length);

  if (keys.length) {
    const bestF1 = keys.reduce((a, k) => (modelEntries[k].f1 || 0) > (modelEntries[a].f1 || 0) ? k : a, keys[0]);
    d.kpis = d.kpis.map(k => {
      if (k.label === 'Model dilatih') return {...k, value: String(keys.length), note: 'Semua model di notebook'};
      if (k.label === 'F1 terbaik') return {...k, value: nf(modelEntries[bestF1].f1, 2), note: `${MODEL_LABELS[bestF1]}, data uji`};
      return k;
    });
    d.metrics = {
      labels: ['Accuracy', 'Precision', 'Recall', 'F1', 'ROC-AUC', 'PR-AUC'],
      series: keys.map(k => ({name: MODEL_LABELS[k], values: METRIC_K.map(c => modelEntries[k][c] || 0)}))
    };
  }
  $('#kpis').innerHTML = d.kpis.map(k => `<div class="kpi ${k.tone}"><span class="dot"><svg class="ic" aria-hidden="true"><use href="#${k.icon}"/></svg></span><b>${k.value}</b><p>${k.label}</p><small>${k.note}</small></div>`).join('');

  lineChart($('#trend'), {id: 'tr', label: 'Tingkat gagal bayar per tahun persetujuan', labels: d.trend.labels, series: d.trend.series, step: 10, every: 2, tick: v => v + '%', fmt: v => nf(v, 1) + '%'});
  barChart($('#metrics'), {label: 'Perbandingan metrik semua model terlatih', labels: d.metrics.labels, series: d.metrics.series.map((s, k) => ({...s, color: colors[k] || COL[k]})), max: 1, step: .25, tick: v => v * 100 + '%', fmt: v => nf(v, 2)});

  const rocEl = $('#roc');
  if (keys.length) {
    rocEl.innerHTML = `<img class="roc-img" src="${rocEl.dataset.rocImg}" alt="Kurva ROC semua model terlatih">`;
    $('#auc').className = 'auc-grid';
    $('#auc').innerHTML = keys.map((k, i) => `<div><b>${nf(modelEntries[k].roc_auc || 0, 2)}</b><span class="sw" style="background:${colors[i]}"></span>ROC-AUC ${MODEL_LABELS[k]}</div>`).join('');
  } else {
    const fpr = nums(11, i => nf(i / 10, 1));
    lineChart(rocEl, {id: 'rc', w: 300, label: 'Kurva ROC', labels: fpr, series: d.roc.series.map((s, k) => ({...s, color: ['#0095FF', '#0FA968'][k]})), max: 1, step: .25, every: 5, area: true, tick: v => nf(v, 2), fmt: v => 'recall ' + nf(v, 2)});
    $('#auc').innerHTML = d.roc.series.map((s, k) => `<div><b>${nf(s.auc, 2)}</b><span class="sw" style="background:${['#0095FF', '#0FA968'][k]}"></span>AUC ${s.name}</div>`).join('');
  }

  const sec = d.sectors, avg = k => sec.reduce((a, s) => a + s[k], 0) / sec.length;
  barChart($('#ap'), {label: 'Tingkat gagal bayar aktual dan rata-rata sektor', w: 300, labels: sec.map(s => s.short), series: [{name: 'Aktual', values: sec.map(s => s.actual), color: '#0FA968'}, {name: 'Rata-rata', values: sec.map(s => s.pred), color: '#884DFF'}], max: 30, step: 10, tick: v => v + '%', fmt: v => nf(v, 1) + '%'});
  $('#avg-a').textContent = nf(avg('actual'), 1) + '%';
  $('#avg-p').textContent = nf(avg('pred'), 1) + '%';

  const sorted = [...sec].sort((a, b) => b.actual - a.actual), mx = sorted[0].actual;
  $('#sectors').innerHTML = sorted.map((s, i) => `<tr data-n="${s.name.toLowerCase()}" style="--c:${TONE[i % 4]}"><td>${String(i + 1).padStart(2, '0')}</td><td>${s.name}</td><td><div class="bar"><i style="width:${s.actual / mx * 100}%"></i></div></td><td class="r"><span class="badge">${nf(s.actual)}%</span></td></tr>`).join('');

  const abbr = TILES.flat().filter(t => t !== '.');
  const st = d.states || Object.fromEntries(abbr.map((a, i) => [a, 8 + (i * 7919 + 13) % 2100 / 100]));
  const vals = Object.values(st), lo = Math.min(...vals), hi = Math.max(...vals);
  $('#tiles').innerHTML = TILES.flat().map(t => t === '.' ? '<i></i>' :
    `<div class="tile" data-s="${t}" title="${t}: ${nf(st[t], 1)}%${sample ? ' (contoh)' : ''}" style="background:color-mix(in srgb,#8B8CF0 ${(st[t] - lo) / (hi - lo) * 100}%,#EDE9FE)">${t}</div>`).join('');

  const cmSelect = $('#cm-select');
  cmSelect.innerHTML = keys.length
    ? keys.map(k => `<option value="${k}">${MODEL_LABELS[k]}</option>`).join('')
    : `<option value="${d.confusion.model}">${d.confusion.model}</option>`;
  cmSelect.value = d.best_model && keys.includes(d.best_model) ? d.best_model : (keys[0] || d.confusion.model);

  function renderConfusion(c, label) {
    const pr = c.tp / (c.tp + c.fp), rc = c.tp / (c.tp + c.fn);
    $('#cm-model').textContent = label + ', data uji';
    const cell = (v, base, cls) => `<div class="cell ${cls}"><b>${nf(v)}</b><small>${nf(v / base * 100, 1)}% baris</small></div>`;
    $('#cm').innerHTML = `<span></span><span class="h">Prediksi lunas</span><span class="h">Prediksi gagal bayar</span>
      <span class="h">Aktual lunas</span>${cell(c.tn, c.tn + c.fp, 'ok')}${cell(c.fp, c.tn + c.fp, 'bad')}
      <span class="h">Aktual gagal bayar</span>${cell(c.fn, c.fn + c.tp, 'bad key')}${cell(c.tp, c.fn + c.tp, 'ok')}
      <div class="cm-s"><span><b>${nf(pr, 2)}</b>Precision</span><span><b>${nf(rc, 2)}</b>Recall</span></div>`;
  }
  function updateConfusion() {
    const k = cmSelect.value, m = modelEntries[k];
    if (m && m.confusion_matrix) {
      const [[tn, fp], [fn, tp]] = m.confusion_matrix;
      renderConfusion({model: MODEL_LABELS[k] || k, tn, fp, fn, tp}, MODEL_LABELS[k] || k);
    } else {
      renderConfusion({...d.confusion, model: MODEL_LABELS[d.confusion.model] || d.confusion.model}, MODEL_LABELS[d.confusion.model] || d.confusion.model);
    }
  }
  cmSelect.onchange = updateConfusion;
  updateConfusion();
}

// Pencarian: menyaring tabel sektor dan menandai petak negara bagian
$('#q').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  let n = 0;
  document.querySelectorAll('#sectors tr').forEach(r => { const h = !q || r.dataset.n.includes(q); r.hidden = !h; n += h; });
  $('#none').hidden = n > 0;
  document.querySelectorAll('.tile').forEach(t => t.classList.toggle('hit', !!q && t.dataset.s.toLowerCase() === q));
});

// Ekspor tabel sektor ke CSV
$('#export').addEventListener('click', () => {
  const rows = [['Sektor', 'Kode NAICS', 'Aktual (%)', 'Prediksi (%)'], ...cur.sectors.map(s => [s.name, s.code, s.actual, s.pred])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], {type: 'text/csv'}));
  a.download = 'sektor.csv';
  a.click();
  URL.revokeObjectURL(a.href);
});

// Menu di layar kecil
const menu = $('#menu');
const toggle = open => { document.body.classList.toggle('nav-open', open); menu.setAttribute('aria-expanded', open); };
menu.addEventListener('click', () => toggle(!document.body.classList.contains('nav-open')));
document.querySelectorAll('#sidebar a').forEach(a => a.addEventListener('click', () => toggle(false)));

Promise.all([
  fetch(DATA_URL).then(r => r.ok ? r.json() : Promise.reject()),
  fetch(METRICS_URL).then(r => r.ok ? r.json() : {})
]).then(([d, metrics]) => {
  d.models = metrics.models || {};
  d.best_model = metrics.best_model;
  render(d, false);
}).catch(() => render(SAMPLE, true));
})();
