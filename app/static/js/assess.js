(function(){
  const form = document.getElementById('assess-form');
  if(!form) return;

  const els = {
    sector: qs('#Sector'),
    term: qs('#Term'), termVal: qs('#Term_val'),
    gr: qs('#GrAppv'), grHint: qs('#GrAppv_hint'),
    portionRange: qs('#SBA_Portion_range'), portionVal: qs('#SBA_Portion_val'), portion: qs('#SBA_Portion'),
    sbaAppv: qs('#SBA_Appv'), sbaAppvDisplay: qs('#SBA_Appv_display'),
    noEmp: qs('#NoEmp'),
    state: qs('#State'), bankState: qs('#BankState'),
    sameDisplay: qs('#SameState_display'),
    urban: qs('#UrbanRural'), rev: qs('#RevLineCr'), lowdoc: qs('#LowDoc'),
    franchise: qs('#IsFranchise'), createJob: qs('#CreateJob'), retainedJob: qs('#RetainedJob'),
    realEstateDisplay: qs('#RealEstate_display'),
    model: qs('#model-select'), showOther: qs('#show-other-model'),
    ruler: qs('#ruler-chart'), miniRuler: qs('#mini-ruler-chart'),
    verdict: qs('#verdict'), vNum: qs('#verdict-number'), vLabel: qs('#verdict-label'), vSub: qs('#verdict-sub'),
    vModel: qs('#verdict-model'), vTh: qs('#verdict-threshold'),
    status: qs('#status-area'), compareStatus: qs('#compare-status'),
    btnCompare: qs('#btn-compare'), btnClearCompare: qs('#btn-clear-compare'), btnReset: qs('#btn-reset'),
    factorTbody: qs('#factor-tbody'),
    miniPct: qs('#mini-pct'), miniLabel: qs('#mini-label'),
    exampleNote: qs('#example-note'),
  };

  let meta = null;
  let examplePayload = null;
  let compare = null; // {probability}
  let lastResult = null;
  let lastExplain = null;
  let otherResult = null;
  let debounceTimer = null;
  let predictCtrl = null;
  let explainCtrl = null;
  let booting = false;
  let bootTimer = null;
  let pendingExplain = false;

  const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

  function populateStates(){
    const opts = ['<option value="Unknown">Tidak diketahui</option>'].concat(US_STATES.map(s=>`<option value="${s}">${s}</option>`)).join('');
    els.state.innerHTML = opts;
    els.bankState.innerHTML = opts;
  }

  function getPayload(){
    const p = {};
    const fd = new FormData(form);
    for (const [k,v] of fd.entries()) p[k]=v;
    // normalize types
    p.Term = Number(p.Term||0);
    p.NoEmp = Number(p.NoEmp||0);
    p.CreateJob = Number(p.CreateJob||0);
    p.RetainedJob = Number(p.RetainedJob||0);
    p.GrAppv = Number(p.GrAppv||0);
    p.SBA_Portion = Number(p.SBA_Portion||0);
    p.SBA_Appv = Math.round(p.GrAppv * p.SBA_Portion);
    p.IsFranchise = Number(p.IsFranchise||0);
    p.RealEstate = p.Term >= 240 ? 1 : 0;
    p.SameState = (String(p.State||'').toUpperCase() === String(p.BankState||'').toUpperCase() && String(p.State||'').toUpperCase() !== 'UNKNOWN' && p.State) ? 1 : 0;
    p.model = els.model.value || 'fnn';
    return p;
  }

  function syncDerived(){
    const term = Number(els.term.value||0);
    const gr = Number(els.gr.value||0);
    const portionPct = Number(els.portionRange.value||0);
    const portion = portionPct/100;
    els.termVal.textContent = fmtInt.format(term);
    els.portionVal.textContent = fmtPctNum(portion,0) + '%';
    els.portion.value = String(portion);
    const sba = Math.round(gr * portion);
    els.sbaAppv.value = String(sba);
    els.sbaAppvDisplay.textContent = fmtMoney(sba);
    const same = (els.state.value && els.state.value !== 'Unknown' && els.state.value === els.bankState.value);
    els.sameDisplay.textContent = same ? 'Ya' : 'Tidak';
    els.realEstateDisplay.textContent = term >= 240 ? 'Ya' : 'Tidak';
    // range warning
    if(meta && meta.features && meta.features.numeric && meta.features.numeric.GrAppv){
      const r = meta.features.numeric.GrAppv;
      if(gr > r.max || (gr>0 && gr < r.min)){
        els.grHint.textContent = `Nilai ini di luar rentang data latih (${fmtMoney(r.min)}–${fmtMoney(r.max)}). Hasilnya kurang bisa diandalkan.`;
        els.grHint.className = 'field-hint status-warn';
      } else {
        els.grHint.textContent = '';
        els.grHint.className = 'field-hint';
      }
    }
  }

  function fillForm(payload){
    if(!payload) return;
    const set = (id, val) => { const el = qs('#'+id); if(el && val !== undefined && val !== null) el.value = String(val); };
    set('Sector', payload.Sector ?? '72');
    set('Term', payload.Term ?? 60);
    set('GrAppv', payload.GrAppv ?? 10000);
    const portion = Number(payload.SBA_Portion ?? 0.5);
    els.portionRange.value = String(Math.round(portion*100));
    set('NoEmp', payload.NoEmp ?? 0);
    // NewExist radio
    const ne = payload.NewExist || 'Existing';
    const radio = form.querySelector(`input[name="NewExist"][value="${ne}"]`) || form.querySelector('input[name="NewExist"][value="Unknown"]');
    if(radio) radio.checked = true;
    set('State', payload.State ?? 'Unknown');
    set('BankState', payload.BankState ?? 'Unknown');
    set('UrbanRural', payload.UrbanRural ?? 'Unknown');
    set('RevLineCr', payload.RevLineCr ?? 'Unknown');
    set('LowDoc', payload.LowDoc ?? 'Unknown');
    set('IsFranchise', String(Number(payload.IsFranchise||0)));
    set('CreateJob', payload.CreateJob ?? 0);
    set('RetainedJob', payload.RetainedJob ?? 0);
    syncDerived();
  }

  function setStatus(msg, kind){
    els.status.textContent = msg || '';
    els.status.className = 'inline-note ' + (kind==='error'?'status-error':kind==='warn'?'status-warn':kind==='ok'?'status-ok':'');
  }

  function setVerdict(result){
    if(!result){ return; }
    const p = result.probability;
    const base = result.base_value;
    const diffPts = Math.round((p-base)*100);
    const abs = Math.abs(diffPts);
    const dir = diffPts >= 0 ? 'di atas' : 'di bawah';
    els.vNum.textContent = fmtPctNum(p,0) + '%';
    els.vLabel.textContent = result.risk_level || 'Perlu ditinjau';
    els.vSub.textContent = `${abs} poin ${dir} rata-rata pinjaman (${fmtPctNum(base,0)}%).`;
    els.vModel.textContent = `Model: ${(result.model||'').toUpperCase()}`;
    els.vTh.textContent = `Batas keputusan: ${fmtPctNum(result.threshold||0.5,0)}%`;
    els.verdict.className = 'verdict ' + (result.band==='high'?'band-high':result.band==='ok'?'band-ok':'band-review');
    els.miniPct.textContent = fmtPctNum(p,0) + '%';
    els.miniLabel.textContent = result.risk_level || '';
  }

  function renderAll(){
    const res = lastResult;
    if(!res) return;
    const showOther = els.showOther.checked;
    const other = (showOther && otherResult && otherResult.model !== res.model) ? {name: otherResult.model.toUpperCase(), probability: otherResult.probability} : null;
    const contributions = (lastExplain && lastExplain.contributions) ? lastExplain.contributions : [];
    const state = {
      probability: res.probability,
      baseValue: res.base_value,
      threshold: res.threshold,
      contributions: contributions,
      compare: compare ? compare.probability : null,
      otherModel: other,
      reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      showFactors: true,
      mini: false
    };
    window.RiskRuler.render(els.ruler, state);
    window.RiskRuler.render(els.miniRuler, Object.assign({}, state, {mini:true, showFactors:false}));
    renderFactorTable(contributions, res);
  }

  function renderFactorTable(contributions, res){
    if(!contributions || !contributions.length){
      els.factorTbody.innerHTML = '<tr><td colspan="3" class="muted">Belum ada penjelasan.</td></tr>';
      return;
    }
    const rows = contributions.map(c => {
      const d = (c.delta||0)*100;
      const sign = d>0?'+':(d<0?'−':'');
      const cls = d>0?'delta-pos':(d<0?'delta-neg':'');
      const label = escapeHtml(c.label||c.feature||'');
      const display = escapeHtml(c.display||'—');
      const n = new Intl.NumberFormat('id-ID',{minimumFractionDigits:0,maximumFractionDigits:1}).format(Math.abs(d));
      return `<tr data-feature="${escapeHtml(c.feature||'')}"><td>${label}</td><td>${display}</td><td class="num ${cls}">${sign}${n}</td></tr>`;
    });
    // add result row
    if(res){
      rows.push(`<tr><td><strong>Hasil</strong></td><td></td><td class="num"><strong>${fmtPctNum(res.probability,0)}%</strong></td></tr>`);
    }
    els.factorTbody.innerHTML = rows.join('');
  }

  function renderLoadingExplanation(){
    if(!lastResult) return;
    // show stale? we blur by reducing opacity via note
    els.ruler.style.opacity = '0.45';
    setStatus('Penjelasan diperbarui.', null);
  }
  function clearLoadingExplanation(){
    els.ruler.style.opacity = '1';
  }

  async function fetchPredict(payload, signal){
    const body = Object.assign({}, payload);
    return await postJSON('/api/predict', body, signal);
  }
  async function fetchExplain(payload, signal){
    const body = Object.assign({}, payload);
    return await postJSON('/api/explain', body, signal);
  }

  async function run(why){
    if(!meta) return;
    syncDerived();
    const payload = getPayload();
    if(predictCtrl) predictCtrl.abort();
    if(explainCtrl) explainCtrl.abort();
    predictCtrl = new AbortController();
    const myPredict = predictCtrl;
    setStatus('', null);
    let slowTimer = setTimeout(()=>{
      if(booting) setStatus('Server sedang bangun. Biasanya butuh sekitar satu menit. Halaman akan mencoba lagi otomatis.', 'warn');
    }, 2500);
    try{
      const res = await fetchPredict(payload, myPredict.signal);
      clearTimeout(slowTimer);
      booting = false;
      lastResult = res;
      setVerdict(res);
      // render ruler immediately with no/old contributions placeholder
      if(!lastExplain || lastExplain.model !== res.model){
        // keep old but mark loading
      }
      // fetch other model if toggled
      if(els.showOther.checked){
        const otherName = (meta.available_models||[]).find(m=>m!==res.model);
        if(otherName){
          try { otherResult = await fetchPredict(Object.assign({}, payload, {model: otherName})); } catch(e){ otherResult = null; }
        }
      } else { otherResult = null; }

      // staged: show result now (with stale contributions dimmed)
      renderLoadingExplanation();
      renderAll();

      // explain
      explainCtrl = new AbortController();
      const myExplain = explainCtrl;
      try {
        const exp = await fetchExplain(payload, myExplain.signal);
        if(myExplain.signal.aborted) return;
        lastExplain = exp;
        clearLoadingExplanation();
        if(exp.additive_ok === false){
          // show prediction but hide waterfall detail
          lastExplain = { ...exp, contributions: [] };
          renderAll();
          setStatus('Penjelasan tidak bisa ditampilkan karena angkanya tidak konsisten. Hasil prediksi tetap berlaku.', 'warn');
          renderFactorTable([], res);
          els.factorTbody.innerHTML = '<tr><td colspan="3" class="muted">Penjelasan tidak bisa ditampilkan karena angkanya tidak konsisten. Hasil prediksi tetap berlaku.</td></tr>';
          return;
        }
        setStatus('', null);
        renderAll();
      } catch(err){
        if(err.name === 'AbortError') return;
        clearLoadingExplanation();
        // keep prediction
        lastExplain = null;
        renderAll();
        setStatus('Penjelasan gagal dimuat. Hasil prediksi tetap berlaku.', 'warn');
      }
    } catch(err){
      clearTimeout(slowTimer);
      if(err.name === 'AbortError') return;
      // server boot / network
      booting = true;
      setStatus('Server sedang bangun. Biasanya butuh sekitar satu menit. Halaman akan mencoba lagi otomatis.', 'warn');
      scheduleRetry();
      // show gentle error if it persists
      els.vSub.textContent = 'Menunggu server merespons…';
    }
  }

  let retryCount = 0;
  function scheduleRetry(){
    clearTimeout(bootTimer);
    const delay = Math.min(10000, 2000 + retryCount*1500);
    retryCount++;
    bootTimer = setTimeout(()=>{ run('retry'); }, delay);
  }

  function scheduleRun(){
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(()=>{ retryCount=0; run('input'); }, 300);
  }

  function bind(){
    form.addEventListener('input', (e)=>{ syncDerived(); scheduleRun(); });
    form.addEventListener('change', (e)=>{ syncDerived(); scheduleRun(); });
    form.addEventListener('submit', (e)=>{ e.preventDefault(); retryCount=0; run('submit'); });
    // enter on number triggers run
    qsa('input[type="number"]', form).forEach(inp=>{
      inp.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); retryCount=0; run('enter'); } });
    });
    els.btnCompare.addEventListener('click', ()=>{
      if(!lastResult) return;
      compare = { probability: lastResult.probability };
      els.compareStatus.textContent = 'Pembanding disimpan.';
      els.btnClearCompare.style.display = 'inline-flex';
      renderAll();
    });
    els.btnClearCompare.addEventListener('click', ()=>{
      compare = null;
      els.compareStatus.textContent = '';
      els.btnClearCompare.style.display = 'none';
      renderAll();
    });
    els.btnReset.addEventListener('click', ()=>{
      fillForm(examplePayload || (meta && meta.defaults) || {});
      els.compareStatus.textContent = '';
      compare = null;
      els.btnClearCompare.style.display = 'none';
      retryCount=0; run('reset');
    });
    els.model.addEventListener('change', ()=>{ retryCount=0; run('model'); });
    els.showOther.addEventListener('change', ()=>{ retryCount=0; run('other'); });
    window.addEventListener('resize', ()=>{ renderAll(); });
  }

  async function init(){
    populateStates();
    syncDerived();
    bind();
    setStatus('Memuat contoh…', null);
    try {
      meta = await getJSON('/api/meta');
    } catch(e) {
      booting = true;
      setStatus('Server sedang bangun. Biasanya butuh sekitar satu menit. Halaman akan mencoba lagi otomatis.', 'warn');
      // retry meta
      let tries = 0;
      while(tries < 20){
        await new Promise(r=>setTimeout(r, Math.min(8000, 2000+tries*1000)));
        try { meta = await getJSON('/api/meta'); break; } catch(err){ tries++; }
      }
      if(!meta){ setStatus('Prediksi gagal. Server tidak merespons. Periksa koneksi, lalu muat ulang halaman.', 'error'); return; }
    }
    // setup model select
    const models = meta.available_models && meta.available_models.length ? meta.available_models : ['fnn'];
    els.model.innerHTML = models.map(m=>`<option value="${m}">${m.toUpperCase()}</option>`).join('');
    // default model = best/first
    if(meta.metrics && meta.metrics.best_model && models.includes(meta.metrics.best_model)){
      // keep fnn default? spec says model active; use fnn as default like before but either ok
    }
    // but meta doesn't include metrics. use fnn default.
    examplePayload = (meta.example && meta.example.payload) ? meta.example.payload : (meta.defaults || {});
    if(meta.example && meta.example.note) els.exampleNote.textContent = meta.example.note;
    fillForm(examplePayload);
    // apply url prefill (e.g. from portfolio sector link)
    const params = new URLSearchParams(location.search);
    if(params.get('Sector')) { els.sector.value = params.get('Sector'); }
    if(params.get('State')) { els.state.value = params.get('State'); }
    syncDerived();
    await run('init');
  }

  init();
})();
