/* Risk Ruler - SVG, no deps */
(function(){
  const NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs={}, children=[]){
    const n = document.createElementNS(NS, name);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
    for (const c of [].concat(children)) { if(c==null) continue; n.append(typeof c === 'string' ? document.createTextNode(c) : c); }
    return n;
  }
  function clamp(v,a,b){ return Math.max(a, Math.min(b,v)); }

  function renderRuler(container, state){
    const {
      probability=0, baseValue=0, threshold=0.5, contributions=[],
      compare=null, otherModel=null, width=900, reduced=false, showFactors=true, mini=false
    } = state || {};
    container.innerHTML = '';
    const W = Math.max(320, container.clientWidth || width);
    const padL = mini ? 16 : 24;
    const padR = mini ? 16 : 24;
    const axisY = mini ? 18 : 34;
    const plotW = W - padL - padR;
    const x = (p) => padL + clamp(p,0,1) * plotW;

    const rows = (contributions || []).filter(c => c.feature !== '__result__');
    const rowH = 30;
    const labelCol = mini ? 0 : Math.min(260, Math.max(150, W*0.32));
    const valCol = mini ? 0 : 64;
    const barLeft = padL + labelCol;
    const barRight = W - padR - valCol;
    const barW = Math.max(80, barRight - barLeft);
    const bx = (p) => barLeft + clamp(p,0,1) * barW;

    const factorsH = (!mini && showFactors) ? (rows.length * rowH + 44) : 0;
    const H = axisY + (mini ? 18 : 40) + factorsH + (mini?0:10);
    const svg = el('svg', {width: W, height: H, viewBox: `0 0 ${W} ${H}`, role:'img', 'aria-label': buildAria(probability, baseValue, contributions), tabindex:'0'});

    // defs
    const defs = el('defs');
    svg.appendChild(defs);

    // axis baseline
    svg.appendChild(el('line', {x1:padL, y1:axisY, x2:W-padR, y2:axisY, stroke:'var(--tinta-cetak)', 'stroke-width':'1.5'}));
    // ticks
    [0,0.25,0.5,0.75,1].forEach(t => {
      const tx = x(t);
      svg.appendChild(el('line', {x1:tx, y1:axisY-5, x2:tx, y2:axisY+5, stroke:'var(--tinta-cetak)', 'stroke-width':'1'}));
      svg.appendChild(el('text', {x:tx, y:axisY + (mini?14:18), 'text-anchor': t===0?'start':t===1?'end':'middle', 'font-size': mini?'10':'12', fill:'color-mix(in srgb, var(--tinta-cetak) 75%, transparent)', 'font-family':'var(--font-ui)'}, [`${Math.round(t*100)}%`]));
    });

    // threshold
    const thx = x(threshold);
    svg.appendChild(el('line', {x1:thx, y1:axisY-16, x2:thx, y2:axisY+16, stroke:'var(--tinta-cetak)', 'stroke-width':'1.5', 'stroke-dasharray':'4 3'}));
    if(!mini){
      svg.appendChild(el('text', {x:thx, y:axisY-20, 'text-anchor':'middle', 'font-size':'12', fill:'var(--tinta-cetak)', 'font-family':'var(--font-ui)'}, ['batas keputusan']));
      svg.appendChild(el('text', {x:thx, y:axisY+32, 'text-anchor':'middle', 'font-size':'12', fill:'color-mix(in srgb, var(--tinta-cetak) 75%, transparent)', 'font-family':'var(--font-ui)'}, [`${fmtPctNum(threshold,0)}%`]));
    }

    // base marker
    const bx0 = x(baseValue);
    svg.appendChild(el('line', {x1:bx0, y1:axisY-10, x2:bx0, y2:axisY+10, stroke:'var(--tinta-cetak)', 'stroke-width':'1.5'}));
    svg.appendChild(el('polygon', {points:`${bx0-5},${axisY-14} ${bx0+5},${axisY-14} ${bx0},${axisY-7}`, fill:'var(--tinta-cetak)'}));
    if(!mini){
      // avoid collision with threshold label
      const baseAnchor = Math.abs(bx0-thx) < 60 ? (bx0 < thx ? 'end' : 'start') : 'middle';
      const baseDx = baseAnchor==='end'?-6:baseAnchor==='start'?6:0;
      svg.appendChild(el('text', {x:bx0+baseDx, y:axisY-20, 'text-anchor':baseAnchor, 'font-size':'12', fill:'var(--tinta-cetak)', 'font-family':'var(--font-ui)'}, ['rata-rata']));
      svg.appendChild(el('text', {x:bx0, y:axisY+32, 'text-anchor':'middle', 'font-size':'12', fill:'color-mix(in srgb, var(--tinta-cetak) 75%, transparent)', 'font-family':'var(--font-ui)'}, [`${fmtPctNum(baseValue,0)}%`]));
    }

    // compare ghost
    if(compare != null && !isNaN(compare)){
      const cx = x(compare);
      svg.appendChild(el('line', {x1:cx, y1:axisY-12, x2:cx, y2:axisY+12, stroke:'var(--tinta-biro)', 'stroke-width':'1.5', 'stroke-dasharray':'3 3', opacity:'0.55'}));
      svg.appendChild(el('circle', {cx, cy:axisY, r:5, fill:'none', stroke:'var(--tinta-biro)', 'stroke-width':'1.5', opacity:'0.55'}));
      if(!mini){
        svg.appendChild(el('text', {x:cx, y:axisY-20, 'text-anchor':'middle', 'font-size':'11', fill:'var(--tinta-biro)', opacity:'0.8', 'font-family':'var(--font-ui)'}, ['pembanding']));
      }
    }

    // applicant marker
    const px = x(probability);
    svg.appendChild(el('line', {x1:px, y1:axisY-14, x2:px, y2:axisY+14, stroke:'var(--tinta-biro)', 'stroke-width':'1.5', opacity:'0.5'}));
    svg.appendChild(el('circle', {cx:px, cy:axisY, r: mini?5:7, fill:'var(--tinta-biro)', stroke:'var(--lembar)', 'stroke-width':'2'}));
    if(!mini){
      const pAnchor = Math.abs(px-thx) < 50 ? (px < thx ? 'end':'start') : (Math.abs(px-bx0)<50 ? (px>bx0?'start':'end'):'middle');
      const pDx = pAnchor==='end'?-6:pAnchor==='start'?6:0;
      svg.appendChild(el('text', {x:px+pDx, y:axisY-20, 'text-anchor':pAnchor, 'font-size':'12', fill:'var(--tinta-biro)', 'font-weight':'600', 'font-family':'var(--font-ui)'}, ['pemohon']));
    }

    // other model tick
    if(otherModel && typeof otherModel.probability === 'number' && !mini){
      const ox = x(otherModel.probability);
      svg.appendChild(el('circle', {cx:ox, cy:axisY, r:5, fill:'var(--lembar)', stroke:'var(--tinta-cetak)', 'stroke-width':'1.5'}));
      const anchor = ox < px ? 'end':'start';
      svg.appendChild(el('text', {x:ox + (anchor==='end'?-8:8), y:axisY-20, 'text-anchor':anchor, 'font-size':'11', fill:'var(--tinta-cetak)', 'font-family':'var(--font-ui)'}, [`${otherModel.name||'model lain'} ${fmtPctNum(otherModel.probability,0)}%`]));
    }

    // factors waterfall
    if(!mini && showFactors && rows.length){
      const topY = axisY + 54;
      // baseline vertical guide through bars area
      svg.appendChild(el('line', {x1:bx(baseValue), y1:topY-10, x2:bx(baseValue), y2:topY + rows.length*rowH + 6, stroke:'color-mix(in srgb, var(--tinta-cetak) 25%, transparent)', 'stroke-width':'1', 'stroke-dasharray':'3 3'}));

      let cursor = baseValue;
      rows.forEach((c, i) => {
        const yMid = topY + i*rowH + rowH/2;
        const start = cursor;
        const end = cursor + (c.delta || 0);
        const x1 = bx(start);
        const x2 = bx(end);
        const left = Math.min(x1,x2);
        const w = Math.max(2, Math.abs(x2-x1));
        const isPos = (c.delta||0) >= 0;
        const color = isPos ? 'var(--stempel)' : 'var(--teal)';

        // row hover/focus target
        const rowG = el('g', {tabindex:'0', 'data-feature': c.feature || '', role:'listitem', 'aria-label': `${c.label || c.feature}, ${c.display||''}, ${isPos?'menaikkan':'menurunkan'} ${fmtPoints(c.delta||0)} poin`});

        // label
        const label = truncate(c.label || c.feature || '', 34);
        rowG.appendChild(el('text', {x: padL, y: yMid+4, 'font-size':'13', fill:'var(--tinta-cetak)', 'font-family':'var(--font-ui)'}, [label]));
        // connector
        rowG.appendChild(el('line', {x1:bx(start), y1:yMid, x2:bx(end), y2:yMid, stroke:color, 'stroke-width':'2', opacity:'0.25'}));
        // bar
        rowG.appendChild(el('rect', {x:left, y:yMid-8, width:w, height:16, rx:2, ry:2, fill:color, opacity:'0.85'}));
        // value
        const valText = `${isPos?'+':'−'}${new Intl.NumberFormat('id-ID',{minimumFractionDigits:0,maximumFractionDigits:1}).format(Math.abs((c.delta||0)*100))}`;
        rowG.appendChild(el('text', {x: W-padR, y: yMid+4, 'text-anchor':'end', 'font-size':'13', fill:color, 'font-weight':'600', 'font-family':'var(--font-ui)'}, [valText]));

        svg.appendChild(rowG);
        cursor = end;
      });

      // result row
      const ry = topY + rows.length*rowH + 18;
      svg.appendChild(el('line', {x1:padL, y1:ry-12, x2:W-padR, y2:ry-12, stroke:'var(--garis)', 'stroke-width':'1'}));
      svg.appendChild(el('text', {x:padL, y:ry+4, 'font-size':'13', fill:'var(--tinta-cetak)', 'font-weight':'600', 'font-family':'var(--font-ui)'}, ['Hasil']));
      // faint cumulative line
      svg.appendChild(el('line', {x1:bx(baseValue), y1:ry, x2:bx(cursor), y2:ry, stroke:'color-mix(in srgb, var(--tinta-biro) 30%, transparent)', 'stroke-width':'2', 'stroke-dasharray':'2 3'}));
      svg.appendChild(el('polygon', {points:`${bx(cursor)-6},${ry-4} ${bx(cursor)-6},${ry+4} ${bx(cursor)+1},${ry}`, fill:'var(--tinta-biro)'}));
      svg.appendChild(el('text', {x:W-padR, y:ry+4, 'text-anchor':'end', 'font-size':'13', fill:'var(--tinta-biro)', 'font-weight':'700', 'font-family':'var(--font-ui)'}, [fmtPctNum(cursor,0)+'%']));

      // guide from applicant marker down
      svg.appendChild(el('line', {x1:px, y1:axisY+14, x2:px, y2:topY-14, stroke:'color-mix(in srgb, var(--tinta-biro) 25%, transparent)', 'stroke-width':'1'}));
    }

    container.appendChild(svg);
    // live region summary
    let live = container.parentElement.querySelector('.ruler-live');
    if(!live){ live = document.createElement('div'); live.className='visually-hidden ruler-live'; live.setAttribute('aria-live','polite'); container.parentElement.appendChild(live); }
    live.textContent = buildAria(probability, baseValue, contributions);
  }

  function truncate(s, n){ s=String(s||''); return s.length>n ? s.slice(0,n-1)+'…' : s; }
  function buildAria(prob, base, contributions){
    const pct = fmtPctNum(prob,0);
    const basePct = fmtPctNum(base,0);
    const diff = Math.round((prob-base)*100);
    const dir = diff>=0 ? `${diff} poin di atas` : `${Math.abs(diff)} poin di bawah`;
    let top = '';
    if(contributions && contributions.length){
      const t = contributions[0];
      const d = Math.round((t.delta||0)*100);
      const arah = d>=0 ? 'menaikkan' : 'menurunkan';
      top = ` Faktor terbesar: ${t.label||t.feature}, ${arah} ${Math.abs(d)} poin.`;
    }
    return `Peluang gagal bayar ${pct} persen, ${dir} rata-rata ${basePct} persen.${top}`;
  }

  window.RiskRuler = { render: renderRuler };
})();
