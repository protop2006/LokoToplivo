/* LokoToplivo v0.4 — shared test-data simulator. It never calls the ESP32 API. */
document.addEventListener('DOMContentLoaded', () => {
  const $ = (s, r=document) => r.querySelector(s);
  const $$ = (s, r=document) => [...r.querySelectorAll(s)];
  const STORAGE_KEY = 'loko-demo-store-v1';
  const MAX_RECORDS = 500;

  // Theme is shared between all pages.
  const savedTheme = localStorage.getItem('loko-theme') || 'light';
  document.documentElement.dataset.theme = savedTheme;
  const updateThemeButtons = () => $$('.theme-toggle').forEach(btn => {
    btn.setAttribute('aria-label', document.documentElement.dataset.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
    const icon = $('svg', btn);
    if (icon) icon.innerHTML = document.documentElement.dataset.theme === 'dark'
      ? '<path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z"/>'
      : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>';
  });
  updateThemeButtons();
  $$('.theme-toggle').forEach(btn => btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('loko-theme', next);
    updateThemeButtons();
  }));

  // Mobile drawer.
  const openMenu = () => { document.body.classList.add('menu-open'); $('.menu-toggle')?.setAttribute('aria-expanded','true'); };
  const closeMenu = () => { document.body.classList.remove('menu-open'); $('.menu-toggle')?.setAttribute('aria-expanded','false'); };
  $('.menu-toggle')?.addEventListener('click', openMenu);
  $('[data-close-menu]')?.addEventListener('click', closeMenu);
  $$('.sidebar .nav a').forEach(a => a.addEventListener('click', closeMenu));
  document.addEventListener('keydown', e => { if(e.key === 'Escape') { closeMenu(); closeDemoPanel(); } });

  // Safe local storage helpers. If storage is unavailable, keep a page-local fallback.
  let fallbackStore = { records: [], auto: false };
  const readStore = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (parsed && Array.isArray(parsed.records)) return { records: parsed.records.slice(-MAX_RECORDS), auto: !!parsed.auto };
    } catch (_) {}
    return fallbackStore;
  };
  const writeStore = store => {
    fallbackStore = { records: store.records.slice(-MAX_RECORDS), auto: !!store.auto };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(fallbackStore)); } catch (_) {}
  };
  const fmtTime = timestamp => new Date(timestamp).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit' });
  const fmtNum = (value, digits=1) => Number(value).toLocaleString('ru-RU', { minimumFractionDigits:digits, maximumFractionDigits:digits });
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const latest = records => records.length ? records[records.length - 1] : null;

  // A shared control panel is injected on every page; Alt + left-click on either logo opens it.
  const panel = document.createElement('section');
  panel.className = 'demo-global-panel';
  panel.hidden = true;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-label','Генератор демонстрационных измерений');
  panel.innerHTML = `
    <div class="demo-panel-head"><div><h2>Демонстрационный режим</h2><p class="demo-panel-caption">Проверка отображения данных на всём сайте</p></div><button type="button" class="demo-panel-close" aria-label="Закрыть">×</button></div>
    <div class="demo-panel-status"><span>Тестовых записей</span><strong data-demo-count>0</strong></div>
    <div class="demo-panel-status"><span>Режим симуляции</span><strong data-demo-auto>Остановлен</strong></div>
    <p class="demo-note">Выберите отдельное действие. Объём будет меняться постепенно: новое измерение появится на графике и в журнале событий. Все значения синтетические — они не отправляются на Arduino или ESP32.</p>
    <div class="demo-actions demo-actions-primary"><button class="button demo-drain" type="button" data-demo-drain>↓ Слить топливо</button><button class="button demo-refill" type="button" data-demo-refill>↑ Долить топливо</button></div>
    <div class="demo-actions demo-actions-secondary"><button class="button button-secondary" type="button" data-demo-add>Добавить измерение</button><button class="button button-secondary" type="button" data-demo-start>Автогенерация</button><button class="button button-secondary" type="button" data-demo-stop disabled>Остановить</button><button class="button button-secondary demo-danger" type="button" data-demo-clear>Очистить тестовые данные</button></div>
    <div class="demo-state" data-demo-state>Выберите «Слить топливо» или «Долить топливо».</div>`;
  document.body.appendChild(panel);
  const badge = document.createElement('div');
  badge.className = 'demo-global-badge';
  badge.hidden = true;
  document.body.appendChild(badge);
  const setDemoState = text => { $('[data-demo-state]', panel).textContent = text; };
  const mobileDemoToggle = document.createElement('button');
  mobileDemoToggle.type = 'button';
  mobileDemoToggle.className = 'demo-mobile-toggle';
  mobileDemoToggle.setAttribute('aria-label', 'Открыть панель тестирования');
  mobileDemoToggle.setAttribute('aria-controls', 'loko-demo-panel');
  mobileDemoToggle.setAttribute('aria-expanded', 'false');
  mobileDemoToggle.innerHTML = '<span class="demo-mobile-toggle-icon" aria-hidden="true">⚙</span><span>Тестирование</span>';
  // Fallback styles are injected after the page stylesheet so stale CSS caches cannot hide the touch control.
  const mobileDemoStyle = document.createElement('style');
  mobileDemoStyle.textContent = '@media (max-width:900px), (pointer:coarse) { .demo-mobile-toggle { display:inline-flex !important; } } @media (min-width:901px) and (hover:hover) and (pointer:fine) { .demo-mobile-toggle { display:none !important; } }';
  document.head.appendChild(mobileDemoStyle);
  document.body.appendChild(mobileDemoToggle);
  panel.id = 'loko-demo-panel';
  const openDemoPanel = () => {
    panel.hidden = false;
    mobileDemoToggle.setAttribute('aria-expanded', 'true');
    mobileDemoToggle.setAttribute('aria-label', 'Закрыть панель тестирования');
    refreshDemoPanel();
  };
  function closeDemoPanel() {
    if(panel) panel.hidden = true;
    mobileDemoToggle.setAttribute('aria-expanded', 'false');
    mobileDemoToggle.setAttribute('aria-label', 'Открыть панель тестирования');
  }
  mobileDemoToggle.addEventListener('click', () => panel.hidden ? openDemoPanel() : closeDemoPanel());
  $('.demo-panel-close', panel).addEventListener('click', closeDemoPanel);
  const logoTriggers = $$('.brand, .mobile-brand-trigger');
  logoTriggers.forEach(logo => logo.addEventListener('click', e => {
    if (e.button === 0 && e.altKey) { e.preventDefault(); e.stopPropagation(); panel.hidden ? openDemoPanel() : closeDemoPanel(); }
  }));

  function createRecord(forceEvent=false) {
    const store = readStore();
    const previous = latest(store.records);
    const old1 = previous ? previous.s1 : 142;
    const old2 = previous ? previous.s2 : 146;
    const s1 = Number(clamp(old1 + (Math.random() - .49) * 15, 35, 285).toFixed(1));
    const s2 = Number(clamp(old2 + (Math.random() - .51) * 17, 35, 285).toFixed(1));
    const difference = Math.abs(s1 - s2);
    const alarm = forceEvent || difference > 10 || Math.random() < .08;
    const events = ['Расхождение каналов','Повышенная погрешность измерения','Проверка предупреждения'];
    const event = alarm ? events[Math.floor(Math.random() * events.length)] : '';
    // This is intentionally a sample-only estimate for the prototype UI, not a calibrated locomotive-tank volume.
    const total = Number(clamp(((s1 + s2) / 2 / 302) * 9.21, 0, 9.21).toFixed(2));
    const record = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2,8)}`,
      timestamp: Date.now(), s1, s2, total, difference,
      event,
      uartErrors: alarm ? Math.floor(Math.random() * 3) + 1 : 0,
      invalidValues: alarm && Math.random() < .5 ? 1 : 0,
      packetLoss: alarm && Math.random() < .4 ? 1 : 0,
      source: 'DEMO'
    };
    store.records.push(record);
    store.records = store.records.slice(-MAX_RECORDS);
    writeStore(store);
    renderAll();
    setDemoState(`Добавлена тестовая запись ${fmtTime(record.timestamp)}. Страницы обновлены.`);
    return record;
  }

  let simulationTimer = null;
  let simulationKind = null;
  function stopSimulation(message='Сценарий остановлен. Уже добавленные измерения сохранены.') {
    if (simulationTimer) window.clearInterval(simulationTimer);
    simulationTimer = null;
    simulationKind = null;
    refreshDemoPanel();
    if (message) setDemoState(message);
  }
  function startFuelEvent(kind) {
    stopAuto(false);
    stopSimulation('');
    const store = readStore();
    const initial = Number(latest(store.records)?.total ?? 7.4);
    const target = kind === 'drain' ? Math.max(0.2, initial - Math.min(3.2, initial - 0.2)) : Math.min(9.21, initial + Math.min(3.2, 9.21 - initial));
    if (Math.abs(target - initial) < 0.01) {
      setDemoState(kind === 'drain' ? 'Слив невозможен: в тестовом резервуаре минимальный объём.' : 'Долив невозможен: тестовый резервуар почти полный.');
      return;
    }
    const steps = 8;
    let step = 0;
    const label = kind === 'drain' ? 'Слив топлива' : 'Долив топлива';
    const addStep = () => {
      step += 1;
      const progress = step / steps;
      const volume = Number((initial + (target - initial) * progress).toFixed(2));
      const level = volume / 9.21 * 302;
      const s1 = Number(clamp(level + (Math.random() - .5) * .8, 0, 302).toFixed(1));
      const s2 = Number(clamp(level + (Math.random() - .5) * .8, 0, 302).toFixed(1));
      const event = step === 1 ? `${label} начат` : step === steps ? `${label} завершён` : `${label} выполняется`;
      const record = { id:`${kind}-${Date.now()}-${step}`, timestamp:Date.now(), s1, s2, total:volume, difference:Number(Math.abs(s1-s2).toFixed(1)), event, eventType:kind, uartErrors:0, invalidValues:0, packetLoss:0, source:'DEMO-EVENT' };
      const current = readStore(); current.records.push(record); current.records=current.records.slice(-MAX_RECORDS); current.auto=false; writeStore(current); renderAll();
      setDemoState(`${event}. Объём: ${fmtNum(volume,2)} л (${step} из ${steps}).`);
      if (step >= steps) stopSimulation(`${label} завершён. На графике и в истории сохранены все ${steps} измерений.`);
    };
    simulationKind = kind;
    addStep();
    if (step < steps) simulationTimer = window.setInterval(addStep, 1600);
    refreshDemoPanel();
  }

  function makeChart(records, height=220) {
    if (!records.length) return '';
    const rows = records.slice(-80);
    const width = 900, padL = 62, padR = 22, padT = 24, padB = 48;
    const vals = rows.map(r => Number(r.total)||0);
    let min = Math.max(0, Math.floor((Math.min(...vals)-.25)*2)/2);
    let max = Math.min(10, Math.ceil((Math.max(...vals)+.25)*2)/2);
    if (max <= min) { min=Math.max(0,min-.5); max=Math.min(10,max+1); }
    const x = i => padL + (rows.length === 1 ? (width-padL-padR)/2 : i*(width-padL-padR)/(rows.length-1));
    const y = v => padT + (max-v)*(height-padT-padB)/(max-min);
    const points = rows.map((r,i)=>`${x(i).toFixed(1)},${y(Number(r.total)||0).toFixed(1)}`).join(' ');
    const grids = [0,1,2,3,4].map(i=>{const yy=padT+i*(height-padT-padB)/4;const val=max-i*(max-min)/4;return `<line class="chart-grid" x1="${padL}" y1="${yy}" x2="${width-padR}" y2="${yy}"/><text class="chart-y-label" x="${padL-10}" y="${yy+4}" text-anchor="end">${fmtNum(val,1)}</text>`;}).join('');
    const markers = rows.map((r,i)=>(r.eventType==='drain'||r.eventType==='refill') && /начат|завершён/.test(r.event||'')?`<line class="event-marker ${r.eventType==='drain'?'event-drain':'event-refill'}" x1="${x(i)}" y1="${padT}" x2="${x(i)}" y2="${height-padB}"/><circle class="event-point ${r.eventType==='drain'?'event-drain':'event-refill'}" cx="${x(i)}" cy="${y(Number(r.total)||0)}" r="4"><title>${fmtTime(r.timestamp)} — ${r.event||''} — ${fmtNum(r.total,2)} л</title></circle>`:'').join('');
    const ticks=[0,Math.floor((rows.length-1)/2),rows.length-1].filter((v,i,a)=>a.indexOf(v)===i);
    const xLabels=ticks.map(i=>`<text class="chart-x-label" x="${x(i)}" y="${height-25}" text-anchor="${i===0?'start':i===rows.length-1?'end':'middle'}">${new Date(rows[i].timestamp).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</text>`).join('');
    const dots=rows.map((r,i)=>`<circle class="chart-data-point" cx="${x(i)}" cy="${y(Number(r.total)||0)}" r="2.5"><title>${fmtTime(r.timestamp)} · ${fmtNum(r.total,2)} л</title></circle>`).join('');
    return `<div class="chart-legend"><span><i class="legend-volume"></i>Уровень топлива (расчётный объём), л</span><span><i class="legend-drain"></i>Слив</span><span><i class="legend-refill"></i>Долив</span></div><svg class="live-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="График объёма топлива в литрах по времени"><text class="chart-axis-title" x="${padL}" y="13">Объём, л</text>${grids}${markers}<polyline class="series-volume" points="${points}"/>${dots}${xLabels}<text class="chart-axis-title" x="${width-padR}" y="${height-5}" text-anchor="end">Время измерения</text></svg>`;
  }

  function renderHome(records) {
    const row = latest(records);
    const r1 = $('[data-demo-reading="1"]'), r2 = $('[data-demo-reading="2"]'), total = $('[data-demo-total]');
    if (!row) return;
    if (r1) r1.innerHTML = `${fmtNum(row.s1)} <span>мм</span><span class="demo-badge">ТЕСТ</span>`;
    if (r2) r2.innerHTML = `${fmtNum(row.s2)} <span>мм</span><span class="demo-badge">ТЕСТ</span>`;
    if (total) total.innerHTML = `${fmtNum(row.total,2)} <span>л</span><span class="demo-badge">ТЕСТ</span>`;
    $$('.sensor-card .status').forEach(el=>{el.textContent='Тестовые данные';el.className='status '+(row.event?'warn':'good');});
    const resultStatus=$('.result-bottom .status'); if(resultStatus){resultStatus.textContent=row.event?'Есть тестовое предупреждение':'Данные получены (ТЕСТ)';resultStatus.className='status '+(row.event?'warn':'good');}
    const updated=$('.updated'); if(updated){const strong=$('strong',updated),span=$('span',updated);if(strong)strong.textContent=fmtTime(row.timestamp);if(span)span.textContent='Последняя тестовая запись';}
    $$('.system-row .system-state').forEach(el=>{el.textContent='ТЕСТ · активно';el.style.color='#9a702e';});
    const notice=$('.system-panel .notice p'); if(notice)notice.textContent=row.event?`Тестовое предупреждение: ${row.event}.`:'Демонстрационные измерения поступают в интерфейс. Реальные датчики не подключены.';
    const chart=$('[data-home-chart]'); if(chart) chart.innerHTML=makeChart(records.slice(-36),190) || chart.innerHTML;
  }

  function renderHistory(records) {
    const tbody=$('.table-wrap tbody'); if(!tbody) return;
    if(!records.length){tbody.innerHTML='<tr><td colspan="5" class="table-empty"><span>◷</span><b>История пока пуста</b><small>Добавьте тестовые измерения через Alt + клик по логотипу.</small></td></tr>';} 
    else tbody.innerHTML=records.slice(-100).reverse().map(row=>`<tr><td>${fmtTime(row.timestamp)}</td><td>${fmtNum(row.s1)} мм</td><td>${fmtNum(row.s2)} мм</td><td>${fmtNum(row.total,2)} л</td><td><span class="status ${row.event?'warn':'good'}">${row.event||'Норма'}</span><span class="demo-badge">ТЕСТ</span></td></tr>`).join('');
    const status=$('.page-panel .section-head .status'); if(status){status.textContent=records.length?`Тестовых записей: ${records.length}`:'Нет записей';status.className='status '+(records.length?'warn':'wait');}
  }

  function renderDiagnostics(records) {
    if(!$('.diag-grid')) return;
    const row=latest(records); if(!row) return;
    $$('.diag-card').forEach(card=>{const status=$('.status',card);if(status){status.textContent='Тест';status.className='status good';}const p=$('p',card);const heading=$('h2',card)?.textContent||'';if(p){if(heading.includes('Arduino'))p.textContent=`Последний тестовый пакет: ${fmtTime(row.timestamp)}`;else if(heading.includes('№1'))p.textContent=`Последнее тестовое измерение: ${fmtNum(row.s1)} мм`;else p.textContent=`Последнее тестовое измерение: ${fmtNum(row.s2)} мм`;}});
    const values=[String(row.uartErrors),String(row.invalidValues),String(row.packetLoss),fmtTime(row.timestamp)];
    $$('.detail-row b').forEach((el,i)=>{if(values[i]!==undefined)el.innerHTML=`${values[i]} <span class="demo-status-inline">ТЕСТ</span>`;});
    const notice=$('.page-panel .notice p');if(notice)notice.textContent='Отображаются синтетические диагностические показатели. Проверка не связана с физическим контроллером.';
  }

  function getFilteredReportRows(records) {
    const start=$('#reportStart')?.value, end=$('#reportEnd')?.value;
    const from=start?new Date(`${start}T00:00:00`).getTime():-Infinity;
    const to=end?new Date(`${end}T23:59:59.999`).getTime():Infinity;
    return records.filter(r=>r.timestamp>=from && r.timestamp<=to);
  }
  let reportRows=[];
  let generatedReportRows=null;
  let generatedReportPeriod=null;
  function renderReports(records, useRange=true) {
    if(!$('.reports-output')) return;
    const rows=useRange?getFilteredReportRows(records):records;
    reportRows=rows;
    const periodLabel=$('[data-report-period]');if(periodLabel){const a=$('#reportStart')?.value,b=$('#reportEnd')?.value;periodLabel.textContent=a||b?`Период: ${a||'без начала'} — ${b||'без окончания'}`:'Все измерения';}
    const status=$('[data-report-count]');if(status){status.textContent=rows.length?`Тестовых записей: ${rows.length}`:'Нет записей';status.className='status '+(rows.length?'warn':'wait');}
    const chart=$('[data-report-chart]');
    if(chart) chart.innerHTML=rows.length?makeChart(rows,205):'<div class="empty-state"><span class="empty-symbol">▤</span><b>Нет данных за выбранный период</b><small>Добавьте измерения или измените период отчёта.</small></div>';
    const first=rows[0], last=latest(rows);
    const avgLevel=rows.length?rows.reduce((a,r)=>a+(r.s1+r.s2)/2,0)/rows.length:0;
    const avgVol=rows.length?rows.reduce((a,r)=>a+r.total,0)/rows.length:0;
    const change=rows.length>1?last.total-first.total:0;
    const levelKpi=$('[data-report-level]'),volumeKpi=$('[data-report-volume]');
    if(levelKpi)levelKpi.textContent=rows.length?`${fmtNum(avgLevel)} мм`:'— мм';
    if(volumeKpi)volumeKpi.textContent=rows.length?`${fmtNum(avgVol,2)} л`:'— л';
    const ls=$('[data-report-level-status]'),vs=$('[data-report-volume-status]');
    [ls,vs].forEach(el=>{if(el){el.textContent=rows.length?'Расчёт по тестовым данным':'Нет данных';el.className='status '+(rows.length?'warn':'wait');}});
    const summary=$('[data-report-summary]');
    if(summary)summary.innerHTML=rows.length?`<span>Записей<b>${rows.length}</b></span><span>Средний объём (условно)<b>${fmtNum(avgVol,2)} л</b></span><span>Изменение за период<b>${change>0?'+':''}${fmtNum(change,2)} л</b></span><span>События слива<b>${rows.filter(r=>r.eventType==='drain' && /начат/.test(r.event||'')).length}</b></span><span>События долива<b>${rows.filter(r=>r.eventType==='refill' && /начат/.test(r.event||'')).length}</b></span><span>Последняя запись<b>${fmtTime(last.timestamp)}</b></span><span class="demo-status-inline">ТОЛЬКО ТЕСТ</span>`:'<span>Нет записей за выбранный период.</span>';
  }

  function renderAll() {
    const records=readStore().records;
    renderHome(records);
    renderHistory(records);
    renderDiagnostics(records);
    renderReports(records, true);
    const settingsCount=$('[data-settings-demo-count]');
    if(settingsCount)settingsCount.textContent=records.length?`${records.length} тестовых записей`:'Нет тестовых данных';
    badge.hidden=!records.length;
    if(records.length)badge.textContent=`ТЕСТ · ${records.length} ${records.length===1?'запись':'записей'}`;
    refreshDemoPanel();
  }
  function refreshDemoPanel() {
    const store=readStore();
    $('[data-demo-count]',panel).textContent=String(store.records.length);
    $('[data-demo-auto]',panel).textContent=simulationKind==='drain'?'Идёт слив':simulationKind==='refill'?'Идёт долив':store.auto?'Автогенерация':'Остановлен';
    $('[data-demo-add]',panel).disabled=!!simulationKind;
    $('[data-demo-start]',panel).disabled=store.auto || !!simulationKind;
    $('[data-demo-drain]',panel).disabled=!!simulationKind || store.auto;
    $('[data-demo-refill]',panel).disabled=!!simulationKind || store.auto;
    $('[data-demo-stop]',panel).disabled=!store.auto && !simulationKind;
  }

  let demoTimer=null;
  function stopAuto(updateMessage=true) {
    if(demoTimer) window.clearInterval(demoTimer);
    demoTimer=null;
    const store=readStore();store.auto=false;writeStore(store);
    refreshDemoPanel();
    if(updateMessage)setDemoState('Автогенерация остановлена. Тестовые записи сохранены.');
  }
  function startAuto() {
    const store=readStore();if(store.auto&&demoTimer)return;
    store.auto=true;writeStore(store);
    if(demoTimer)window.clearInterval(demoTimer);
    createRecord(false);
    demoTimer=window.setInterval(()=>createRecord(false),2500);
    refreshDemoPanel();setDemoState('Автогенерация работает: новая тестовая запись каждые 2,5 секунды.');
  }
  $('[data-demo-add]',panel).addEventListener('click',()=>createRecord(true));
  $('[data-demo-drain]',panel).addEventListener('click',()=>startFuelEvent('drain'));
  $('[data-demo-refill]',panel).addEventListener('click',()=>startFuelEvent('refill'));
  $('[data-demo-start]',panel).addEventListener('click',startAuto);
  $('[data-demo-stop]',panel).addEventListener('click',()=>{stopAuto(false);stopSimulation('Сценарий остановлен. Уже добавленные измерения сохранены.');});
  $('[data-demo-clear]',panel).addEventListener('click',()=>{
    stopAuto(false);stopSimulation('');writeStore({records:[],auto:false});renderAll();setDemoState('Все демонстрационные записи удалены. Интерфейс вернулся в исходное состояние.');
  });

  // Reports controls are active for demo rows; they remain clearly labelled as test data.
  const startInput=$('#reportStart'),endInput=$('#reportEnd');
  if(startInput&&endInput){
    const now=new Date(), seven=new Date(now.getTime()-7*86400000);
    const toISO=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    startInput.value=toISO(seven);endInput.value=toISO(now);
    $('#makeReport')?.addEventListener('click',()=>{
      const actionStatus=$('[data-report-action]');
      if(startInput.value&&endInput.value&&startInput.value>endInput.value){
        generatedReportRows=null;generatedReportPeriod=null;
        const msg='Ошибка: дата начала позже даты окончания.';setDemoState(msg);
        if(actionStatus){actionStatus.textContent=msg;actionStatus.className='status warn report-action-status';}
        return;
      }
      renderReports(readStore().records,true);
      generatedReportRows=reportRows.slice();
      generatedReportPeriod={start:startInput.value,end:endInput.value};
      const count=generatedReportRows.length;
      const msg=count?`Отчёт сформирован · записей: ${count} · сливов: ${generatedReportRows.filter(r=>r.eventType==='drain').length} · доливов: ${generatedReportRows.filter(r=>r.eventType==='refill').length}`:'Отчёт сформирован · за выбранный период записей нет';
      setDemoState(msg);
      if(actionStatus){actionStatus.textContent=msg+(count?' · теперь можно скачать PDF':'');actionStatus.className='status '+(count?'good':'wait')+' report-action-status';}
      const pdfButton=$('#exportPdf');if(pdfButton)pdfButton.disabled=!count;
    });
    const pdfButton=$('#exportPdf');
    if(pdfButton)pdfButton.disabled=true;
    $('#exportPdf')?.addEventListener('click', async ()=>{
      const actionStatus=$('[data-report-action]');
      if(!generatedReportRows || !generatedReportPeriod || generatedReportPeriod.start!==startInput.value || generatedReportPeriod.end!==endInput.value){
        if(actionStatus){actionStatus.textContent='Сначала сформируйте отчёт для выбранного периода.';actionStatus.className='status warn report-action-status';}
        return;
      }
      const rows=generatedReportRows.slice();
      if(!rows.length){if(actionStatus)actionStatus.textContent='В сформированном отчёте нет записей — PDF не создан.';return;}
      if(!window.html2canvas || !window.jspdf?.jsPDF){if(actionStatus)actionStatus.textContent='Не загрузились модули PDF. Проверьте подключение к интернету и повторите.';return;}
      if(actionStatus)actionStatus.textContent='Подготовка PDF…';
      const from=startInput.value?new Date(`${startInput.value}T00:00:00`):new Date(rows[0].timestamp);
      const to=endInput.value?new Date(`${endInput.value}T23:59:59`):new Date(rows[rows.length-1].timestamp);
      const fmtDate=d=>d.toLocaleDateString('ru-RU');
      const events=rows.filter(r=>r.eventType==='drain'||r.eventType==='refill');
      const temp=document.createElement('div');
      temp.style.cssText='position:fixed;left:-12000px;top:0;width:1100px;padding:44px;background:#fff;color:#17243b;font:16px Arial,sans-serif;z-index:-1';
      const chart=makeChart(rows,300);
      const tableRows=rows.map(r=>`<tr><td>${fmtTime(r.timestamp)}</td><td>${fmtNum(r.s1)} мм</td><td>${fmtNum(r.s2)} мм</td><td>${fmtNum(r.total,2)} л</td><td>${r.event||'—'}</td></tr>`).join('');
      temp.innerHTML=`<div style="border-bottom:3px solid #176f75;padding-bottom:20px;margin-bottom:24px"><div style="font-size:13px;letter-spacing:2px;color:#176f75;font-weight:bold">ЛОКОТОПЛИВО · МОНИТОРИНГ ТОПЛИВА</div><h1 style="font-size:32px;margin:12px 0">Отчёт по уровню топлива</h1><div style="font-size:16px;color:#64748b">Период: ${fmtDate(from)} — ${fmtDate(to)}</div><div style="font-size:13px;color:#94651c;margin-top:10px">Демонстрационные синтетические данные · не являются показаниями реального оборудования</div></div><div style="display:flex;gap:36px;margin:20px 0 26px"><div><small>Измерений</small><h2>${rows.length}</h2></div><div><small>Средний объём</small><h2>${fmtNum(rows.reduce((a,r)=>a+r.total,0)/rows.length,2)} л</h2></div><div><small>Сливов</small><h2>${events.filter(r=>r.eventType==='drain' && /начат/.test(r.event||'')).length}</h2></div><div><small>Доливов</small><h2>${events.filter(r=>r.eventType==='refill' && /начат/.test(r.event||'')).length}</h2></div><div><small>Изменение объёма</small><h2>${rows.length>1?(rows.at(-1).total-rows[0].total>0?'+':'')+fmtNum(rows.at(-1).total-rows[0].total,2):'0,00'} л</h2></div></div><h2 style="font-size:21px;margin:20px 0 6px">Динамика объёма топлива</h2><div>${chart}</div><h2 style="font-size:21px;margin:28px 0 12px">Журнал измерений и событий</h2><table style="border-collapse:collapse;width:100%;font-size:12px"><thead><tr style="background:#edf3f6"><th style="padding:9px;text-align:left">Дата и время</th><th style="padding:9px;text-align:left">Датчик 1</th><th style="padding:9px;text-align:left">Датчик 2</th><th style="padding:9px;text-align:left">Объём</th><th style="padding:9px;text-align:left">Событие</th></tr></thead><tbody>${tableRows}</tbody></table><p style="margin-top:24px;color:#64748b;font-size:11px">Сформировано интерфейсом «ЛокоТопливо». Расчёт объёма в демонстрационном режиме условный.</p>`;
      document.body.appendChild(temp);
      try{
        const canvas=await window.html2canvas(temp,{scale:1.5,backgroundColor:'#ffffff',useCORS:true});
        const {jsPDF}=window.jspdf;const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
        const pageW=210,pageH=297,margin=10,usableW=pageW-margin*2,usableH=pageH-margin*2;
        const pxPerMm=canvas.width/usableW;const sliceHeight=Math.floor(usableH*pxPerMm);
        let offset=0,page=0;
        while(offset<canvas.height){const h=Math.min(sliceHeight,canvas.height-offset);const slice=document.createElement('canvas');slice.width=canvas.width;slice.height=h;slice.getContext('2d').drawImage(canvas,0,offset,canvas.width,h,0,0,canvas.width,h);if(page>0)pdf.addPage();const img=slice.toDataURL('image/jpeg',0.92);pdf.addImage(img,'JPEG',margin,margin,usableW,h/pxPerMm);offset+=h;page++;}
        pdf.save(`LokoToplivo_report_${startInput.value||'start'}_${endInput.value||'end'}.pdf`);
        if(actionStatus){actionStatus.textContent=`PDF скачан · ${rows.length} измерений`;actionStatus.className='status good report-action-status';}
      }catch(err){console.error(err);if(actionStatus){actionStatus.textContent='Не удалось сформировать PDF. Повторите попытку.';actionStatus.className='status warn report-action-status';}}
      finally{temp.remove();}
    });
    $('#exportReport')?.addEventListener('click',()=>{
      const rows=getFilteredReportRows(readStore().records);
      if(!rows.length){setDemoState('Нет записей за выбранный период для экспорта.');return;}
      // Excel (Russian locale): semicolon separates columns, comma separates decimals.
      const csvNumber = (value, digits=1) => Number(value).toLocaleString('ru-RU', {minimumFractionDigits:digits, maximumFractionDigits:digits, useGrouping:false});
      const csvDate = timestamp => {
        const d = new Date(timestamp);
        const pad = n => String(n).padStart(2, '0');
        return `${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      };
      const lines=[['Дата и время','Датчик 1, мм','Датчик 2, мм','Объём, л','Разница, мм','Тип события','Событие','Источник'],...rows.map(r=>[csvDate(r.timestamp),csvNumber(r.s1,1),csvNumber(r.s2,1),csvNumber(r.total,2),csvNumber(r.difference,1),r.eventType==='drain'?'Слив':r.eventType==='refill'?'Долив':'',r.event||'Норма','ТЕСТ'])];
      const escapeCsv = value => `"${String(value??'').replaceAll('"','""')}"`;
      const csv='\ufeff'+lines.map(line=>line.map(escapeCsv).join(';')).join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
      const a=document.createElement('a');a.href=url;a.download='lokotoplivo-report.csv';document.body.appendChild(a);a.click();a.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      setDemoState('CSV-отчёт с тестовыми данными сформирован.');
    });
    const invalidateGeneratedReport=()=>{
      generatedReportRows=null;generatedReportPeriod=null;
      if(pdfButton)pdfButton.disabled=true;
      const status=$('[data-report-action]');
      if(status){status.textContent='Период изменён · сформируйте отчёт заново';status.className='status wait report-action-status';}
      renderReports(readStore().records,true);
    };
    startInput.addEventListener('change',invalidateGeneratedReport);
    endInput.addEventListener('change',invalidateGeneratedReport);
  }

  // Brief non-blocking loading state. Never blocks the UI or external-data connection.
  $$('.sensor-card,.diag-card,.page-panel').forEach(el=>el.classList.add('is-loading'));
  window.setTimeout(()=>$$('.is-loading').forEach(el=>el.classList.remove('is-loading')),450);

  window.addEventListener('storage',e=>{if(e.key===STORAGE_KEY)renderAll();});
  renderAll();
  if(readStore().auto){demoTimer=window.setInterval(()=>createRecord(false),2500);setDemoState('Автогенерация продолжается после перехода между страницами.');}

  // Public helpers for later ESP32 integration (demo data remains separate from real API data).
  window.LokoUI={
    showLoader(el){if(el)el.innerHTML='<span class="loader" aria-label="Загрузка"></span>';},
    hideLoader(el,html){if(el)el.innerHTML=html;},
    openDemoPanel,
    addDemoRecord:()=>createRecord(true),
    getDemoRecords:()=>readStore().records
  };
});
