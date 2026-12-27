/* Chart helpers (Chart.js) + portfolio renderers */
(function(){
  const ink = '#1B1F4B';
  const inkMuted = '#6B7088';
  const grid = '#E8EAF3';
  const font = { family: '"Poppins", system-ui, sans-serif', size: 12 };

  function baseOpts(){
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : {duration: 300},
      plugins: { legend: { display: false }, tooltip: { enabled: true, backgroundColor: '#262B31', titleFont: font, bodyFont: font } },
      scales: {
        x: { ticks: { color: inkMuted, font, maxTicksLimit: 6 }, grid: { color: grid, drawTicks: false }, border: { color: ink } },
        y: { ticks: { color: inkMuted, font, maxTicksLimit: 5 }, grid: { color: grid, drawTicks: false }, border: { color: ink } }
      }
    };
  }

  function renderYearChart(canvas, years){
    if(!canvas || !window.Chart) return null;
    const ctx = canvas.getContext('2d');
    const labels = years.map(y=>y.year);
    const values = years.map(y=> +(y.default_rate*100).toFixed(2));
    // recession band 2007-12 to 2009-06 approximated by year markers: 2008-2009
    const recessionPlugin = {
      id: 'recessionBand',
      beforeDraw(chart){
        const {ctx, chartArea, scales} = chart;
        if(!chartArea) return;
        const xScale = scales.x;
        // find indices for 2008 and 2009
        const i1 = labels.indexOf(2008);
        const i2 = labels.indexOf(2009);
        if(i1<0 || i2<0) return;
        const x1 = xScale.getPixelForValue(i1) - (xScale.getPixelForValue(1)-xScale.getPixelForValue(0))/2;
        const x2 = xScale.getPixelForValue(i2) + (xScale.getPixelForValue(1)-xScale.getPixelForValue(0))/2;
        ctx.save();
        ctx.fillStyle = 'rgba(38,43,49,0.06)';
        ctx.fillRect(x1, chartArea.top, x2-x1, chartArea.bottom-chartArea.top);
        ctx.fillStyle = 'rgba(38,43,49,0.65)';
        ctx.font = '12px "Poppins", system-ui, sans-serif';
        ctx.fillText('Resesi besar 2008–2009', x1+6, chartArea.top+14);
        ctx.restore();
      }
    };
    const opts = baseOpts();
    opts.scales.y.min = 0;
    opts.scales.y.ticks.callback = v => fmtInt.format(v) + '%';
    opts.scales.x.grid.display = false;
    opts.plugins.tooltip.callbacks = { label: (c)=>`Gagal bayar: ${fmt1.format(c.parsed.y)}%` };
    return new Chart(ctx, {
      type:'line',
      data:{ labels, datasets:[{ data: values, borderColor: ink, backgroundColor: 'transparent', borderWidth: 2, pointRadius: 0, pointHoverRadius: 3, tension: 0.2 }]},
      options: opts,
      plugins: [recessionPlugin]
    });
  }

  function renderPRChart(canvas, metrics){
    return renderCurveChart(canvas, metrics, 'pr');
  }
  function renderROCChart(canvas, metrics){
    return renderCurveChart(canvas, metrics, 'roc');
  }
  function renderCurveChart(canvas, metrics, kind){
    if(!canvas || !window.Chart) return null;
    const ctx = canvas.getContext('2d');
    // we may not have curve points stored; derive approximate from histograms if available
    const models = Object.keys(metrics.models||{}).filter(m=>['fnn','tabnet','xgboost','random_forest'].includes(m));
    const colors = { fnn: '#4F46E5', tabnet: '#F59E0B', xgboost: '#10B981', random_forest: '#8B5CF6' };
    const dash = { fnn: [], tabnet: [6,4], xgboost: [2,2], random_forest: [8,3] };
    const datasets = [];
    models.forEach((m,i)=>{
      const hist = metrics.models[m] && metrics.models[m].score_histogram;
      if(!hist) return;
      const pts = kind==='roc' ? rocFromHist(hist) : prFromHist(hist);
      datasets.push({
        label: m.toUpperCase(),
        data: pts,
        borderColor: colors[m]||ink,
        borderDash: dash[m]||[],
        borderWidth: 2,
        pointRadius: 0,
        tension: 0,
        fill: false,
        parsing: false
      });
    });
    if(!datasets.length){
      // fallback: show nothing meaningful
      datasets.push({label:'Tidak ada data', data:[{x:0,y:0},{x:1,y:1}], borderColor:ink, borderWidth:1, pointRadius:0});
    }
    const opts = baseOpts();
    opts.scales.x.min=0; opts.scales.x.max=1;
    opts.scales.y.min=0; opts.scales.y.max=1;
    opts.scales.x.title = {display:true, text: kind==='roc'?'False positive rate':'Recall', color:inkMuted, font:{family:font.family,size:12}};
    opts.scales.y.title = {display:true, text: kind==='roc'?'True positive rate':'Precision', color:inkMuted, font:{family:font.family,size:12}};
    opts.scales.x.ticks.callback = v=>fmt2.format(v);
    opts.scales.y.ticks.callback = v=>fmt2.format(v);
    opts.plugins.tooltip.callbacks = { label:(c)=>`${c.dataset.label}: (${fmt2.format(c.parsed.x)}, ${fmt2.format(c.parsed.y)})` };
    // direct labels plugin
    const labelPlugin = {
      id:'endLabels',
      afterDatasetsDraw(chart){
        const {ctx, chartArea} = chart;
        ctx.save(); ctx.font='12px "Poppins", sans-serif'; ctx.fillStyle=ink;
        chart.data.datasets.forEach((ds,i)=>{
          const meta = chart.getDatasetMeta(i);
          const last = meta.data[meta.data.length-1];
          if(!last) return;
          ctx.textAlign = 'left';
          ctx.fillText(ds.label, Math.min(last.x+4, chartArea.right-40), last.y-4);
        });
        ctx.restore();
      }
    };
    return new Chart(ctx, {type:'line', data:{datasets}, options:opts, plugins:[labelPlugin]});
  }

  function rocFromHist(hist){
    const pos = hist.pos || []; const neg = hist.neg || [];
    const nPos = pos.reduce((a,b)=>a+b,0) || 1;
    const nNeg = neg.reduce((a,b)=>a+b,0) || 1;
    const pts = [];
    let tp=0, fp=0;
    // iterate thresholds from high to low
    for(let i=pos.length-1;i>=0;i--){
      tp += pos[i]; fp += neg[i];
      pts.push({x: fp/nNeg, y: tp/nPos});
    }
    pts.push({x:1,y:1});
    pts.unshift({x:0,y:0});
    return pts;
  }
  function prFromHist(hist){
    const pos = hist.pos || []; const neg = hist.neg || [];
    const nPos = pos.reduce((a,b)=>a+b,0) || 1;
    const pts = [];
    let tp=0, fp=0;
    for(let i=pos.length-1;i>=0;i--){
      tp += pos[i]; fp += neg[i];
      const prec = (tp+fp)>0 ? tp/(tp+fp) : 1;
      const rec = tp/nPos;
      pts.push({x:rec, y:prec});
    }
    // sort by recall
    pts.sort((a,b)=>a.x-b.x);
    return pts;
  }

  // State tile map
  function renderTileMap(container, data, avg){
    if(!container) return;
    const {tiles, cols, rows} = data;
    const byState = {};
    (data.stateRates||[]).forEach(s=>{ byState[s.state]=s; });
    // build grid
    const pos = {};
    tiles.forEach(t=>{ pos[t.row+','+t.col]=t.state; });
    let html = '<div class="tile-map" style="grid-template-columns:repeat('+cols+',minmax(0,1fr));" role="img" aria-label="Peta ubin tingkat gagal bayar per negara bagian. Lihat tabel di bawah untuk nilai lengkap.">';
    for(let r=0;r<rows;r++){
      for(let c=0;c<cols;c++){
        const st = pos[r+','+c];
        if(!st){ html += '<div class="tile tile-empty" aria-hidden="true"></div>'; continue; }
        const info = byState[st];
        const rate = info ? info.default_rate : null;
        const n = info ? info.n : 0;
        const bg = rate==null ? 'rgba(38,43,49,0.04)' : divergeColor(rate, avg);
        const label = rate==null ? 'tidak ada data' : fmtPctNum(rate,0)+'%';
        html += `<div class="tile" style="background:${bg}" title="${st}: ${label} (n=${fmtInt.format(n)})"><span class="t-abbr">${st}</span><span class="t-val">${rate==null?'—':fmtPctNum(rate,0)+'%'}</span></div>`;
      }
    }
    html += '</div>';
    html += '<div class="map-legend"><span><span class="legend-swatch" style="background:#CFE3E1"></span>Di bawah rata-rata</span><span><span class="legend-swatch" style="background:#F2F4F3"></span>Sekitar rata-rata ('+fmtPctNum(avg,0)+'%)</span><span><span class="legend-swatch" style="background:#ECD3DC"></span>Di atas rata-rata</span></div>';
    container.innerHTML = html;
  }

  function divergeColor(rate, avg){
    const d = rate - avg;
    // scale: +/- 0.15 around avg maps to full
    const t = Math.max(-1, Math.min(1, d / 0.15));
    if (t >= 0){
      // neutral to stempel tint
      const a = 0.06 + t*0.38;
      return `color-mix(in srgb, #B0245A ${Math.round(a*100)}%, #FBFCFB)`;
    } else {
      const a = 0.06 + (-t)*0.38;
      return `color-mix(in srgb, #14706A ${Math.round(a*100)}%, #FBFCFB)`;
    }
  }

  window.DashCharts = { renderYearChart, renderPRChart, renderROCChart, renderTileMap, rocFromHist, prFromHist };
})();
