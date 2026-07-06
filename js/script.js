const STORAGE_KEY = 'study-sessions';

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function todayStr() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 10);
}
function fmtDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

// Formata horas decimais para horas e minutos
function formatHours(hours) {
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;

  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;

  return `${h}h ${m}min`;
}

async function loadSessions() {
  const res = localStorage.getItem(STORAGE_KEY);
  return res ? JSON.parse(res) : [];
}

async function saveSessions(sessions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function computeStats(sessions) {
  const totalHours = sessions.reduce((s, x) => s + x.hours, 0);

  const byDate = {};
  sessions.forEach(s => {
    byDate[s.date] = (byDate[s.date] || 0) + s.hours;
  });
  const daysStudied = Object.keys(byDate).length;

  // current streak (consecutive days ending today or yesterday)
  let streak = 0;
  let cursor = new Date();
  const hasToday = byDate[todayStr()] > 0;
  if (!hasToday) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const off = cursor.getTimezoneOffset();
    const local = new Date(cursor.getTime() - off * 60000);
    const iso = local.toISOString().slice(0, 10);
    if (byDate[iso] > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  // this week (last 7 days including today)
  let weekTotal = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const off = d.getTimezoneOffset();
    const local = new Date(d.getTime() - off * 60000);
    const iso = local.toISOString().slice(0, 10);
    weekTotal += byDate[iso] || 0;
  }

  // top subject
  const bySubject = {};
  sessions.forEach(s => {
    const key = s.subject && s.subject.trim() ? s.subject.trim() : 'Sem matéria';
    bySubject[key] = (bySubject[key] || 0) + s.hours;
  });
  let topSubject = '—';
  let topVal = 0;
  Object.entries(bySubject).forEach(([k, v]) => {
    if (v > topVal) { topVal = v; topSubject = k; }
  });

  const avgPerDay = daysStudied > 0 ? totalHours / daysStudied : 0;

  return { totalHours, daysStudied, streak, weekTotal, topSubject, topVal, avgPerDay, byDate };
}

function levelForHours(h) {
  if (!h || h <= 0) return 0;   // Sem estudo
  if (h < 2) return 1;          // 0,1 a 1,99h
  if (h < 4) return 2;          // 2 a 3,99h
  if (h < 6) return 3;          // 4 a 5,99h
  return 4;                     // 6h ou mais
}

function renderHeatmap(byDate) {
  const el = document.getElementById('heatmap');
  el.innerHTML = '';
  const days = 91; // 13 weeks
  const today = new Date();
  const cells = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    const off = d.getTimezoneOffset();
    const local = new Date(d.getTime() - off * 60000);
    const iso = local.toISOString().slice(0, 10);
    cells.push({ iso, hours: byDate[iso] || 0 });
  }
  // pad to full weeks starting Sunday
  const firstDow = new Date(cells[0].iso + 'T00:00:00').getDay();
  for (let i = 0; i < firstDow; i++) {
    cells.unshift({ iso: null, hours: 0 });
  }
  cells.forEach(c => {
    const div = document.createElement('div');
    div.className = 'cell';
    if (c.iso) {
      div.dataset.level = levelForHours(c.hours);
      div.title = `${fmtDate(c.iso)} — ${formatHours(c.hours)}`;
    } else {
      div.style.visibility = 'hidden';
    }
    el.appendChild(div);
  });
}

function renderStats(stats) {
  const row = document.getElementById('statsRow');
  row.innerHTML = `
    <div class="stat">
      <div class="stat-value">${formatHours(stats.weekTotal)}</div>
      <div class="stat-label">Últimos 7 dias</div>
    </div>
    <div class="stat">
      <div class="stat-value">${stats.streak}</div>
      <div class="stat-label">Sequência atual</div>
    </div>
    <div class="stat">
      <div class="stat-value">${formatHours(stats.avgPerDay)}</div>
      <div class="stat-label">Média / dia ativo</div>
    </div>
    <div class="stat">
      <div class="stat-value" style="font-size:15px; line-height:1.3;">${stats.topSubject}</div>
      <div class="stat-label">Matéria destaque</div>
    </div>
  `;
}

function renderHero(stats) {
  document.getElementById('heroTotal').innerHTML = `${formatHours(stats.totalHours)}<span>horas registradas</span>`;
  const sub = document.getElementById('heroSub');

  if (stats.totalHours === 0) {
    sub.innerHTML = 'Comece registrando sua primeira sessão de estudo.';
  } else {
    sub.innerHTML = `
      <span class="hero-highlight">${stats.daysStudied}</span> dia(s) de estudo registrados ·
      sequência de <span class="hero-highlight">${stats.streak}</span> dia(s)
    `;
  }
}

function renderList(sessions) {
  const list = document.getElementById('sessionsList');
  if (sessions.length === 0) {
    list.innerHTML = '<div class="empty">Nenhuma sessão registrada ainda.</div>';
    return;
  }
  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  list.innerHTML = sorted.map(s => `
    <div class="session" data-id="${s.id}">
      <div class="session-left">
        <div class="session-subject">${s.subject && s.subject.trim() ? s.subject : 'Sem matéria'}</div>
        <div class="session-date">${fmtDate(s.date)}</div>
      </div>
      <div class="session-right">
        <div class="session-hours">${formatHours(s.hours)}</div>
        <button class="del-btn" data-id="${s.id}" title="Remover">✕</button>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.id;
      let sessions = await loadSessions();
      sessions = sessions.filter(s => s.id !== id);
      await saveSessions(sessions);
      await renderAll();
    });
  });
}

async function renderAll() {
  const sessions = await loadSessions();
  const stats = computeStats(sessions);
  renderHero(stats);
  renderStats(stats);
  renderHeatmap(stats.byDate);
  renderList(sessions);
}

document.getElementById('fDate').value = todayStr();

document.getElementById('saveBtn').addEventListener('click', async () => {
  const dateEl = document.getElementById('fDate');
  const hoursEl = document.getElementById('fHours');
  const minutesEl = document.getElementById('fMinutes');
  const subjectEl = document.getElementById('fSubject');

  const date = dateEl.value || todayStr();

  // Converte horas e minutos para horas decimais
  const hoursValue = parseInt(hoursEl.value) || 0;
  const minutesValue = parseInt(minutesEl.value) || 0;

  // Garante que os minutos estejam entre 0 e 59
  if (minutesValue < 0 || minutesValue > 59) {
    alert("Os minutos devem estar entre 0 e 59.");
    minutesEl.focus();
    return;
  }

  const hours = hoursValue + (minutesValue / 60);
  const subject = subjectEl.value;

  if (hoursValue === 0 && minutesValue === 0) {
    hoursEl.style.borderColor = 'var(--danger)';
    minutesEl.style.borderColor = 'var(--danger)';
    hoursEl.focus();
    return;
  }
  hoursEl.style.borderColor = '';

  const sessions = await loadSessions();
  sessions.push({
    id: uid(),
    date,
    hours,
    subject,
    createdAt: Date.now()
  });
  await saveSessions(sessions);

  hoursEl.style.borderColor = '';
  minutesEl.style.borderColor = '';
  subjectEl.value = '';
  dateEl.value = todayStr();

  await renderAll();
});

renderAll();