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
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const nf = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', {minimumFractionDigits: d, maximumFractionDigits: d});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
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
  let curveMode = 'roc';
  function renderCurve() {
    if (keys.length) {
      const isPr = curveMode === 'pr';
      const src = isPr ? rocEl.dataset.prImg : rocEl.dataset.rocImg;
      const alt = isPr ? 'Kurva Precision-Recall semua model terlatih' : 'Kurva ROC semua model terlatih';
      $('#curve-sub').textContent = isPr
        ? 'Mendatar: recall. Tegak: precision. PR-AUC utama pada data timpang.'
        : 'Mendatar: false positive rate. Tegak: recall. Semua model terlatih.';
      rocEl.innerHTML = `<img class="roc-img" src="${src}" alt="${alt}" data-zoom-title="${alt}">`;
      $('#auc').className = 'auc-grid';
      const metricKey = isPr ? 'pr_auc' : 'roc_auc';
      const metricLabel = isPr ? 'PR-AUC' : 'ROC-AUC';
      $('#auc').innerHTML = keys.map((k, i) => `<div><b>${nf(modelEntries[k][metricKey] || 0, 2)}</b><span class="sw" style="background:${colors[i]}"></span>${metricLabel} ${MODEL_LABELS[k]}</div>`).join('');
    } else {
      const fpr = nums(11, i => nf(i / 10, 1));
      lineChart(rocEl, {id: 'rc', w: 300, label: 'Kurva ROC', labels: fpr, series: d.roc.series.map((s, k) => ({...s, color: ['#0095FF', '#0FA968'][k]})), max: 1, step: .25, every: 5, area: true, tick: v => nf(v, 2), fmt: v => 'recall ' + nf(v, 2)});
      $('#auc').innerHTML = d.roc.series.map((s, k) => `<div><b>${nf(s.auc, 2)}</b><span class="sw" style="background:${['#0095FF', '#0FA968'][k]}"></span>AUC ${s.name}</div>`).join('');
    }
  }
  $$('#curve-tabs .seg-tab').forEach(btn => {
    btn.onclick = () => {
      curveMode = btn.dataset.curve;
      $$('#curve-tabs .seg-tab').forEach(b => {
        const on = b === btn;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on);
      });
      renderCurve();
    };
  });
  renderCurve();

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

  function renderConfusion(c, label, thr) {
    const pr = c.tp / (c.tp + c.fp), rc = c.tp / (c.tp + c.fn);
    $('#cm-model').textContent = label + ', data uji' + (thr != null ? ` · ambang ${nf(thr, 2)}` : '');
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
      renderConfusion({model: MODEL_LABELS[k] || k, tn, fp, fn, tp}, MODEL_LABELS[k] || k, m.threshold);
    } else {
      renderConfusion({...d.confusion, model: MODEL_LABELS[d.confusion.model] || d.confusion.model}, MODEL_LABELS[d.confusion.model] || d.confusion.model);
    }
  }
  cmSelect.onchange = updateConfusion;
  updateConfusion();
}

// --- Bagian aset notebook tambahan (Kurva Training, Eksperimen, SHAP, Error Analysis, Misclassification) ---
const TRAIN_ASSETS = {
  fnn: {label: 'FNN', img: '/static/img/fnn_training_curve.png', desc: '60 epoch max, early stopping PR-AUC, class weight'},
  tabnet: {label: 'TabNet', img: '/static/img/tabnet_training_curve.png', desc: 'Sequential attention tabular (n_d=n_a=16, n_steps=3)'},
  xgboost: {label: 'XGBoost', img: '/static/img/xgb_training_curve.png', desc: 'Histogram boosting, early stopping 50 round pada aucpr'},
  random_forest: {label: 'Random Forest', img: '/static/img/rf_training_curve.png', desc: '100 pohon (warm_start per 10), balanced_subsample'},
  fnn_e4_no_term_realestate: {label: 'FNN E4', img: '/static/img/fnn_e4_training_curve.png', desc: 'Ablasi FNN tanpa fitur Term dan RealEstate'}
};

const SHAP_ASSETS = {
  fnn: {label: 'FNN', img: '/static/img/shap_summary_fnn.png', note: 'Permutation SHAP pada 100 sampel uji FNN. Tenor (Term) dan lokasi/bank paling dominan.'},
  xgb: {label: 'XGBoost', img: '/static/img/shap_summary_xgb.png', note: 'SHAP native (pred_contribs) pada 1.000 sampel uji XGBoost. Term, BankState, dan SBA_Portion dominan.'},
  rf: {label: 'Random Forest', img: '/static/img/shap_summary_rf.png', note: 'TreeExplainer pada 200 sampel uji Random Forest. Term, RetainedJob, dan RealEstate paling berpengaruh.'}
};

function setupLightbox() {
  const modal = $('#fig-modal');
  if (!modal) return;
  const imgEl = $('#fig-modal-img');
  const titleEl = $('#fig-modal-title');
  const closeBtn = $('#fig-modal-close');
  document.addEventListener('click', e => {
    const img = e.target.closest('.fig-box img, .roc-img');
    if (!img) return;
    imgEl.src = img.src;
    imgEl.alt = img.alt || '';
    titleEl.textContent = img.dataset.zoomTitle || img.alt || 'Pratinjau gambar';
    if (typeof modal.showModal === 'function') modal.showModal();
  });
  closeBtn.addEventListener('click', () => modal.close());
  modal.addEventListener('click', e => {
    if (e.target === modal) modal.close();
  });
}

function renderTrainingPanel(metrics) {
  const tabsEl = $('#train-tabs');
  const figEl = $('#train-fig');
  const metaEl = $('#train-meta');
  if (!tabsEl || !figEl) return;

  const models = (metrics && metrics.models) || {};
  const valScores = (metrics && metrics.val_pr_auc) || {};
  const avail = MODEL_ORDER.filter(k => TRAIN_ASSETS[k]);
  let active = avail[0];

  function draw() {
    const info = TRAIN_ASSETS[active];
    const m = models[active] || {};
    const valPr = valScores[active];
    $('#train-sub').textContent = info.desc;
    figEl.innerHTML = `<img src="${info.img}" alt="Kurva training & validasi ${info.label}" data-zoom-title="Kurva Training & Validation — ${info.label}">`;
    const items = [
      valPr != null ? `<div><b>${nf(valPr, 4)}</b>PR-AUC Validasi</div>` : '',
      m.pr_auc != null ? `<div><b>${nf(m.pr_auc, 4)}</b>PR-AUC Uji</div>` : '',
      m.f1 != null ? `<div><b>${nf(m.f1, 4)}</b>F1 Uji</div>` : '',
      m.roc_auc != null ? `<div><b>${nf(m.roc_auc, 4)}</b>ROC-AUC Uji</div>` : '',
      m.threshold != null ? `<div><b>${nf(m.threshold, 2)}</b>Ambang F1</div>` : ''
    ].filter(Boolean);
    metaEl.innerHTML = items.join('');
    $$('.seg-tab', tabsEl).forEach(b => {
      const on = b.dataset.m === active;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });
  }

  tabsEl.innerHTML = avail.map(k => `<button type="button" class="seg-tab" data-m="${k}" aria-selected="${k === active}">${TRAIN_ASSETS[k].label}</button>`).join('');
  $$('.seg-tab', tabsEl).forEach(b => { b.onclick = () => { active = b.dataset.m; draw(); }; });
  draw();
}

function renderExperimentsPanel(metrics, experiments) {
  const bodyEl = $('#exp-body');
  const tabsEl = $('#exp-tabs');
  if (!bodyEl || !tabsEl) return;

  const expData = (metrics && metrics.experiments) || experiments || {};
  const stageVal = expData.stage_val || (experiments && experiments.stage_val) || {};
  const e3 = expData.e3_optuna || (experiments && experiments.fnn_e3) || {};
  const calib = (metrics && metrics.calibration) || {};
  const overfit = (metrics && metrics.overfitting) || [];

  let mode = 'summary';
  let overfitView = 'curves';

  function draw() {
    $$('.seg-tab', tabsEl).forEach(b => {
      const on = b.dataset.exp === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });

    if (mode === 'summary') {
      $('#exp-sub').textContent = 'Perbandingan tahap eksperimen E1–E4 pada validasi dan hasil kalibrasi Isotonic FNN';
      const rows = Object.entries(stageVal).map(([name, v]) => {
        const pr = v.val_pr_auc || 0;
        const w = Math.max(4, Math.min(100, pr * 100));
        return `<tr>
          <td><b>${esc(name)}</b></td>
          <td class="r">${nf(v.val_acc || 0, 4)}</td>
          <td><div class="bar" style="--c:#5B5CE6"><i style="width:${w}%"></i></div></td>
          <td class="r">${nf(pr, 4)}</td>
          <td class="r">${v.val_f1 != null ? nf(v.val_f1, 4) : '—'}</td>
        </tr>`;
      }).join('');

      const bp = e3.best_params || {};
      const paramChips = [
        bp.dropout != null ? `dropout ${nf(bp.dropout, 2)}` : '',
        bp.bs != null ? `batch ${bp.bs}` : '',
        bp.lr != null ? `lr ${Number(bp.lr).toExponential(2)}` : '',
        bp.wd != null ? `wd ${Number(bp.wd).toExponential(1)}` : ''
      ].filter(Boolean).map(t => `<span class="chip">${esc(t)}</span>`).join('');

      bodyEl.innerHTML = `
        <div class="tbl-scroll">
          <table class="tbl-compact">
            <thead><tr><th>Tahap Eksperimen</th><th class="r">Val Acc</th><th>Skala PR-AUC</th><th class="r">Val PR-AUC</th><th class="r">Val F1</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" class="muted">Data eksperimen belum tersedia.</td></tr>'}</tbody>
          </table>
        </div>
        <div class="callouts">
          <div class="callout mint">
            <b>Kalibrasi Isotonic (FNN-ONNX)</b>
            <div>Brier score turun <b>${nf(calib.brier_before || 0, 4)} → ${nf(calib.brier_after || 0, 4)}</b>, ambang terkalibrasi <b>${nf(calib.thr_cal || 0.39, 2)}</b>.</div>
          </div>
          <div class="callout lilac">
            <b>Tuning Optuna E3 (${e3.n_trials || 20} trial · ${nf(e3.subset_size || 100000)} baris)</b>
            <div>Val PR-AUC ${nf(e3.val_pr_auc || 0, 4)} · Val Acc ${nf(e3.val_accuracy || 0, 4)}</div>
            <div class="chips">${paramChips}</div>
          </div>
        </div>`;
    } else if (mode === 'stage') {
      $('#exp-sub').textContent = 'Progres akurasi validasi per epoch/round & per tahap eksperimen E1–E4';
      bodyEl.innerHTML = `
        <div class="fig-box">
          <img src="/static/img/validation_accuracy_by_stage.png" alt="Validation accuracy per stage dan eksperimen E1–E4" data-zoom-title="Validation Accuracy per Stage & Eksperimen E1–E4">
        </div>`;
    } else {
      $('#exp-sub').textContent = 'Selisih performa train vs validasi (klik gambar untuk memperbesar)';
      const imgSrc = overfitView === 'bar' ? '/static/img/overfitting_gap.png' : '/static/img/overfitting_gap_curves.png';
      const imgAlt = overfitView === 'bar' ? 'Overfitting Gap Train vs Validation Accuracy' : 'Overfitting Gap per Training Stage';
      const oRows = overfit.map(r => `<tr>
        <td><b>${esc(r.model)}</b></td>
        <td class="r">${nf(r.train_acc, 4)}</td>
        <td class="r">${nf(r.val_acc, 4)}</td>
        <td class="r"><span class="badge ${Math.abs(r.gap_acc) <= 0.03 ? 'ok-b' : 'fp'}">${r.gap_acc >= 0 ? '+' : ''}${nf(r.gap_acc, 4)}</span></td>
        <td class="r">${nf(r.val_pr_auc, 4)}</td>
      </tr>`).join('');
      bodyEl.innerHTML = `
        <div class="toolbar">
          <div class="seg-tabs">
            <button type="button" class="seg-tab ${overfitView === 'curves' ? 'on' : ''}" data-ov="curves">Kurva Gap per Tahap</button>
            <button type="button" class="seg-tab ${overfitView === 'bar' ? 'on' : ''}" data-ov="bar">Batang Train vs Val</button>
          </div>
        </div>
        <div class="fig-box"><img src="${imgSrc}" alt="${imgAlt}" data-zoom-title="${imgAlt}"></div>
        ${oRows ? `<div class="tbl-scroll" style="margin-top:12px;"><table class="tbl-compact">
          <thead><tr><th>Model</th><th class="r">Train Acc</th><th class="r">Val Acc</th><th class="r">Gap Acc</th><th class="r">Val PR-AUC</th></tr></thead>
          <tbody>${oRows}</tbody>
        </table></div>` : ''}`;
      $$('[data-ov]', bodyEl).forEach(b => { b.onclick = () => { overfitView = b.dataset.ov; draw(); }; });
    }
  }

  $$('.seg-tab', tabsEl).forEach(b => { b.onclick = () => { mode = b.dataset.exp; draw(); }; });
  draw();
}

function renderShapPanel() {
  const tabsEl = $('#shap-tabs');
  const figEl = $('#shap-fig');
  const noteEl = $('#shap-note');
  if (!tabsEl || !figEl) return;

  let active = 'fnn';
  function draw() {
    const item = SHAP_ASSETS[active];
    $$('.seg-tab', tabsEl).forEach(b => {
      const on = b.dataset.shap === active;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });
    figEl.innerHTML = `<img src="${item.img}" alt="SHAP Summary ${item.label}" data-zoom-title="SHAP Feature Importance — ${item.label}">`;
    noteEl.textContent = item.note;
  }
  $$('.seg-tab', tabsEl).forEach(b => { b.onclick = () => { active = b.dataset.shap; draw(); }; });
  draw();
}

function renderErrorPanel(errData) {
  const bodyEl = $('#err-body');
  const tabsEl = $('#err-tabs');
  if (!bodyEl || !tabsEl) return;

  const rows = (errData && errData.rows) || [];
  const models = Array.from(new Set(rows.map(r => r.model)));
  const segs = Array.from(new Set(rows.map(r => r.segment)));
  let mode = 'table';
  let selModel = models[0] || 'FNN';
  let selSeg = segs[0] || 'RealEstate';

  function draw() {
    $$('.seg-tab', tabsEl).forEach(b => {
      const on = b.dataset.err === mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });

    if (mode === 'table') {
      $('#err-sub').textContent = 'False negative rate (gagal bayar lolos) & false positive rate per segmen';
      const filtered = rows
        .filter(r => r.model === selModel && r.segment === selSeg)
        .sort((a, b) => (b.fn_rate || 0) - (a.fn_rate || 0));

      const trs = filtered.slice(0, 12).map(r => `<tr>
        <td><b>${esc(r.segment_value)}</b></td>
        <td class="r">${nf(r.n)}</td>
        <td class="r">${nf(r.actual_pos)}</td>
        <td class="r">${nf(r.fn)}</td>
        <td class="r"><span class="badge fn">${nf((r.fn_rate || 0) * 100, 1)}%</span></td>
        <td class="r"><span class="badge fp">${nf((r.fp_rate || 0) * 100, 1)}%</span></td>
      </tr>`).join('');

      bodyEl.innerHTML = `
        <div class="toolbar">
          <div class="filters">
            <select id="err-seg-sel" class="sel" aria-label="Pilih segmen">${segs.map(s => `<option value="${esc(s)}" ${s === selSeg ? 'selected' : ''}>Segmen: ${esc(s)}</option>`).join('')}</select>
            <select id="err-mod-sel" class="sel" aria-label="Pilih model">${models.map(m => `<option value="${esc(m)}" ${m === selModel ? 'selected' : ''}>Model: ${esc(m)}</option>`).join('')}</select>
          </div>
          <span class="sub">${filtered.length > 12 ? `Menampilkan 12 dari ${filtered.length} nilai` : `${filtered.length} kategori`}</span>
        </div>
        <div class="tbl-scroll">
          <table class="tbl-compact">
            <thead><tr><th>Nilai Segmen</th><th class="r">Total</th><th class="r">Gagal Bayar</th><th class="r">FN</th><th class="r">FN Rate</th><th class="r">FP Rate</th></tr></thead>
            <tbody>${trs || '<tr><td colspan="6" class="muted">Data analisis kesalahan belum tersedia.</td></tr>'}</tbody>
          </table>
        </div>`;

      const segSel = $('#err-seg-sel', bodyEl);
      const modSel = $('#err-mod-sel', bodyEl);
      if (segSel) segSel.onchange = () => { selSeg = segSel.value; draw(); };
      if (modSel) modSel.onchange = () => { selModel = modSel.value; draw(); };
    } else if (mode === 'chart') {
      $('#err-sub').textContent = 'Heatmap sektor & grafik batang FN rate per segmen untuk kelima model';
      bodyEl.innerHTML = `<div class="fig-box"><img src="/static/img/error_analysis.png" alt="Analisis kesalahan per segmen" data-zoom-title="Analisis Kesalahan — False Negative Rate per Segmen"></div>`;
    } else {
      $('#err-sub').textContent = 'Proporsi target MIS_Status (PIF vs CHGOFF) pada dataset mentah SBA';
      bodyEl.innerHTML = `<div class="fig-box"><img src="/static/img/target_distribution.png" alt="Distribusi target MIS_Status" data-zoom-title="Distribusi Target MIS_Status"></div>`;
    }
  }

  $$('.seg-tab', tabsEl).forEach(b => { b.onclick = () => { mode = b.dataset.err; draw(); }; });
  draw();
}

let misFilterText = '';
let redrawMis = null;
function renderMisclassificationPanel(misData) {
  const viewTabs = $('#mis-view-tabs');
  const modelTabs = $('#mis-model-tabs');
  const toolbar = $('#mis-toolbar');
  const errSel = $('#mis-err-filter');
  const bodyEl = $('#mis-body');
  if (!viewTabs || !modelTabs || !bodyEl) return;

  const rows = (misData && misData.rows) || [];
  const models = Array.from(new Set(rows.map(r => r.model)));
  let view = 'table';
  let selModel = models[0] || 'FNN';
  let errType = 'all';

  function draw() {
    $$('.seg-tab', viewTabs).forEach(b => {
      const on = b.dataset.misView === view;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });
    toolbar.hidden = view !== 'table';

    if (view === 'img') {
      bodyEl.innerHTML = `<div class="fig-box"><img src="/static/img/misclassification_examples.png" alt="Ringkasan contoh salah klasifikasi 5 model" data-zoom-title="Contoh Salah Klasifikasi per Model (Top 5 FN + Top 5 FP)"></div>`;
      return;
    }

    $$('.seg-tab', modelTabs).forEach(b => {
      const on = b.dataset.misM === selModel;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
    });

    const filtered = rows.filter(r => {
      if (r.model !== selModel) return false;
      if (errType !== 'all' && r.error !== errType) return false;
      if (misFilterText) {
        const hay = `${r.row_id} ${r.sector} ${r.state} ${r.new_exist} ${r.urban_rural} ${r.error}`.toLowerCase();
        if (!hay.includes(misFilterText)) return false;
      }
      return true;
    });

    const trs = filtered.map(r => {
      const isFn = r.error === 'False Negative';
      const cls = isFn ? 'fn' : 'fp';
      const pct = Math.min(100, Math.max(0, (r.prob || 0) * 100));
      const thrPct = Math.min(100, Math.max(0, (r.threshold || 0.5) * 100));
      const chips = [
        `Term ${r.term} bln`,
        `GrAppv USD ${nf(r.gr_appv)}`,
        `SBA ${nf((r.sba_portion || 0) * 100)}%`,
        `Sektor ${r.sector}`,
        `${r.state}`,
        `${r.new_exist}`,
        `${r.urban_rural}`
      ].map(t => `<span class="chip">${esc(t)}</span>`).join('');

      return `<tr>
        <td><span class="badge ${cls}">${esc(r.error)}</span></td>
        <td class="r">#${r.row_id}</td>
        <td><b>${esc(r.actual)} → ${esc(r.predicted)}</b></td>
        <td class="prob-cell">
          <div><b>${nf(r.prob, 3)}</b> <span class="sub">(thr ${nf(r.threshold, 2)})</span></div>
          <div class="prob-bar"><i class="${cls}" style="width:${pct}%"></i><span class="prob-thr" style="left:${thrPct}%"></span></div>
        </td>
        <td><div class="chips">${chips}</div></td>
      </tr>`;
    }).join('');

    bodyEl.innerHTML = `<div class="tbl-scroll">
      <table class="tbl-compact">
        <thead><tr><th>Tipe Error</th><th class="r">RowID</th><th>Aktual → Pred</th><th>Probabilitas</th><th>Fitur Pinjaman</th></tr></thead>
        <tbody>${trs || '<tr><td colspan="5" class="muted">Tidak ada contoh salah klasifikasi yang cocok.</td></tr>'}</tbody>
      </table>
    </div>`;
  }

  modelTabs.innerHTML = models.map(m => `<button type="button" class="seg-tab" data-mis-m="${esc(m)}" aria-selected="${m === selModel}">${esc(m)}</button>`).join('');
  $$('.seg-tab', modelTabs).forEach(b => { b.onclick = () => { selModel = b.dataset.misM; draw(); }; });
  $$('.seg-tab', viewTabs).forEach(b => { b.onclick = () => { view = b.dataset.misView; draw(); }; });
  if (errSel) errSel.onchange = () => { errType = errSel.value; draw(); };
  redrawMis = draw;
  draw();
}

// Pencarian: menyaring tabel sektor, menandai petak negara bagian, dan menyaring salah klasifikasi
$('#q').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  let n = 0;
  document.querySelectorAll('#sectors tr').forEach(r => { const h = !q || r.dataset.n.includes(q); r.hidden = !h; n += h; });
  $('#none').hidden = n > 0;
  document.querySelectorAll('.tile').forEach(t => t.classList.toggle('hit', !!q && t.dataset.s.toLowerCase() === q));
  misFilterText = q;
  if (redrawMis) redrawMis();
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

setupLightbox();

const optJson = url => fetch(url).then(r => r.ok ? r.json() : null).catch(() => null);

Promise.all([
  fetch(DATA_URL).then(r => r.ok ? r.json() : Promise.reject()),
  fetch(METRICS_URL).then(r => r.ok ? r.json() : {}),
  optJson('/api/experiments'),
  optJson('/static/data/error_analysis.json'),
  optJson('/static/data/misclassification_examples.json')
]).then(([d, metrics, experiments, errData, misData]) => {
  d.models = metrics.models || {};
  d.best_model = metrics.best_model;
  render(d, false);
  renderTrainingPanel(metrics);
  renderExperimentsPanel(metrics, experiments);
  renderShapPanel();
  renderErrorPanel(errData);
  renderMisclassificationPanel(misData);
}).catch(() => {
  render(SAMPLE, true);
  renderTrainingPanel({});
  renderExperimentsPanel({}, {});
  renderShapPanel();
  renderErrorPanel({});
  renderMisclassificationPanel({});
});
})();
