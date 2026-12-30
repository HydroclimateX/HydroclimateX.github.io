(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const APPLICATIONS = { wasp: 'WASP', lisflood: 'LISFLOOD' };
  const state = { csrf: '', period: '30d', start: '', end: '', app: 'wasp', countries: [] };

  async function api(path, options = {}) {
    const response = await fetch(path, { credentials: 'same-origin', ...options });
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try { message = (await response.json()).detail || message; } catch (_) {}
      if (response.status === 401) {
        if (path !== '/auth/login') { showLogin(); throw new Error('Authentication required'); }
        if (message === 'invalid credentials') message = 'Invalid email or password';
      }
      throw new Error(message);
    }
    return response.status === 204 ? null : response.json();
  }

  function showLogin() { byId('dashboardView').hidden = true; byId('authView').hidden = false; }
  function showDashboard() { byId('authView').hidden = true; byId('dashboardView').hidden = false; }
  function formatNumber(value) { return value == null ? 'Unavailable' : new Intl.NumberFormat('en').format(value); }
  function formatRate(value) { return value == null ? 'N/A' : new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:1}).format(value); }
  function periodQuery() {
    const params = new URLSearchParams({ period: state.period });
    if (state.period === 'custom') { params.set('start', state.start); params.set('end', state.end); }
    return params.toString();
  }

  function setSourceStatus(id, source, status, freshness) {
    const checked = freshness?.checked_at ? new Date(freshness.checked_at).toLocaleString('en-AU',{timeZone:'Asia/Hong_Kong'}) : 'unknown';
    const activity = freshness?.last_activity ? ` · last activity ${new Date(freshness.last_activity).toLocaleString('en-AU',{timeZone:'Asia/Hong_Kong'})}` : '';
    const element = byId(id); element.textContent = `${source}: ${status} · checked ${checked}${activity}`;
    element.classList.toggle('unavailable', status !== 'available');
  }

  // LISFLOOD has no downloads, so that metric and column are hidden for it.
  function applyApplication() {
    const label = APPLICATIONS[state.app];
    const noDownloads = state.app === 'lisflood';
    document.body.classList.toggle('no-downloads', noDownloads);
    if (noDownloads && byId('mapMetric').value === 'downloads') byId('mapMetric').value = 'successful_runs';
    byId('usageTitle').textContent = `Global ${label} Usage`;
    byId('usageMap').alt = `World map of ${label} usage by country`;
  }

  async function loadDashboard() {
    byId('dashboardError').textContent = '';
    applyApplication();
    try {
      const query = periodQuery();
      const [summary, usage, website] = await Promise.all([
        api(`/api/v1/summary?${query}&app=${state.app}`), api(`/api/v1/${state.app}/countries?${query}`), api('/api/v1/website/windows'),
      ]);
      byId('kpiVisitors').textContent = formatNumber(summary.kpis.visitors);
      byId('kpiPageviews').textContent = formatNumber(summary.kpis.pageviews);
      byId('kpiRuns').textContent = formatNumber(summary.kpis.successful_runs);
      byId('kpiSuccessRate').textContent = formatRate(summary.kpis.success_rate);
      byId('kpiCountries').textContent = formatNumber(summary.kpis.countries);
      byId('collectedSince').textContent = `Data collected since ${new Date(summary.collected_since).toLocaleString('en-AU',{timeZone:'Asia/Hong_Kong'})} · Reporting timezone: Asia/Hong_Kong`;
      setSourceStatus('websiteStatus','Website',summary.sources.website,summary.source_freshness?.website);
      setSourceStatus('appStatus',APPLICATIONS[state.app],summary.sources.app,summary.source_freshness?.app);
      state.countries = usage.countries;
      renderMap(); renderCountryTable(); renderWebsiteTable(website.metrics || []);
      byId('csvLink').href = `/api/v1/${state.app}/export.csv?${query}`;
    } catch (error) { if (error.message !== 'Authentication required') byId('dashboardError').textContent = error.message; }
  }

  function renderMap() {
    const metric = byId('mapMetric').value;
    byId('usageMap').src = `/api/v1/${state.app}/map.png?${periodQuery()}&metric=${encodeURIComponent(metric)}`;
  }

  function renderCountryTable() {
    const body = byId('countryRows'); body.replaceChildren();
    state.countries.forEach(row => {
      const tr = document.createElement('tr'); tr.dataset.country = row.country_code; tr.tabIndex = 0;
      [row.country,row.successful_runs,row.failed_runs,row.downloads,row.sessions,row.last_activity || '—'].forEach((value,index)=>{const td=document.createElement('td');if(index===3)td.className='col-downloads';td.textContent=value;tr.appendChild(td);});
      const choose=()=>selectCountry(row.country_code); tr.addEventListener('click',choose); tr.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();void choose();}}); body.appendChild(tr);
    });
  }

  async function selectCountry(code) {
    try {
      const row = await api(`/api/v1/${state.app}/countries/${encodeURIComponent(code)}?${periodQuery()}`);
      const panel=byId('countryDetail'); panel.replaceChildren();
      const eyebrow=document.createElement('p');eyebrow.className='eyebrow';eyebrow.textContent='Country detail';
      const title=document.createElement('h3');title.textContent=row.country;
      const list=document.createElement('dl');
      const detail=[['Successful runs',row.successful_runs],['Failed runs',row.failed_runs]];
      if(state.app!=='lisflood')detail.push(['Downloads',row.downloads]);
      detail.push(['Sessions',row.sessions],['Last activity',row.last_activity||'—']);
      detail.forEach(([label,value])=>{const dt=document.createElement('dt');dt.textContent=label;const dd=document.createElement('dd');dd.textContent=value;list.append(dt,dd);});
      panel.append(eyebrow,title,list);
    } catch(error){byId('dashboardError').textContent=error.message;}
  }

  function renderWebsiteTable(rows) {
    const body=byId('websiteRows');body.replaceChildren();rows.forEach(row=>{const tr=document.createElement('tr');[row.metric,row.days_30,row.months_12,row.all_time].forEach((value,index)=>{const td=document.createElement('td');td.textContent=index===0?value:formatNumber(value);tr.appendChild(td);});body.appendChild(tr);});
  }

  async function restoreSession() {
    try { const session=await api('/auth/session');state.csrf=session.csrf_token;byId('adminEmail').textContent=session.email;showDashboard();await loadDashboard(); }
    catch (_) { showLogin(); }
  }

  byId('loginForm').addEventListener('submit',async event=>{event.preventDefault();byId('loginError').textContent='';try{const session=await api('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:byId('email').value,password:byId('password').value})});state.csrf=session.csrf_token;byId('adminEmail').textContent=session.email;byId('password').value='';showDashboard();await loadDashboard();}catch(error){byId('loginError').textContent=error.message;}});
  byId('logoutButton').addEventListener('click',async()=>{try{await api('/auth/logout',{method:'POST',headers:{'X-CSRF-Token':state.csrf}});}finally{state.csrf='';showLogin();}});
  byId('periodSelect').addEventListener('change',event=>{state.period=event.target.value;byId('customDates').hidden=state.period!=='custom';if(state.period!=='custom')void loadDashboard();});
  byId('applyDates').addEventListener('click',()=>{state.start=byId('startDate').value;state.end=byId('endDate').value;if(state.start&&state.end)void loadDashboard();});
  byId('appSelect').addEventListener('change',event=>{state.app=event.target.value;void loadDashboard();});
  byId('mapMetric').addEventListener('change',renderMap);
  byId('previewReport').addEventListener('click',async()=>{const month=byId('reportMonth').value;if(!month)return;try{const report=await api(`/api/v1/reports/${month}`);byId('reportPreview').textContent=JSON.stringify(report,null,2);}catch(error){byId('reportPreview').textContent=error.message;}});
  byId('sendReport').addEventListener('click',async()=>{const month=byId('reportMonth').value;if(!month)return;try{const result=await api(`/api/v1/reports/${month}/send`,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify({force:true})});byId('reportPreview').textContent=JSON.stringify(result,null,2);}catch(error){byId('reportPreview').textContent=error.message;}});
  void restoreSession();
})();
