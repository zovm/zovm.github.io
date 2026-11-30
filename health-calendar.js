(() => {
  'use strict';

  const get = id => document.getElementById(id);
  const heading = get('health-month');
  const calendar = get('health-days');
  const summary = get('health-summary');
  const todayRecord = get('health-today-record');
  const previous = get('health-prev');
  const next = get('health-next');
  const recordURL = date => `record.html?kind=health&date=${date}`;
  const monthLabel = new Intl.DateTimeFormat('zh-CN', {year:'numeric', month:'long', timeZone:'UTC'});
  const dayLabel = new Intl.DateTimeFormat('zh-CN', {year:'numeric', month:'long', day:'numeric', weekday:'long', timeZone:'UTC'});

  let today = SyncModel.shanghaiDate();
  const requestedMonth = new URLSearchParams(location.search).get('month');
  let month = requestedMonth && SyncModel.dateOK(`${requestedMonth}-01`) && requestedMonth >= '0001-01'
    ? requestedMonth : today.slice(0, 7);
  let dateLinks = [];
  let recordedDates = new Set();
  let readState = 'loading';
  let readVersion = 0;
  let clockTimer;
  let lastRemoteCheck = Date.now();

  function calendarDate(date) {
    return new Date(`${date}T00:00:00Z`);
  }

  function adjustMonth(value, offset) {
    const date = calendarDate(`${value}-01`);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date;
  }

  function updateDayStates() {
    let count = 0;
    for (const link of dateLinks) {
      const date = link.dataset.date;
      const current = date === today;
      const recorded = recordedDates.has(date);
      if (recorded) count += 1;
      if (current) link.setAttribute('aria-current', 'date');
      else link.removeAttribute('aria-current');
      link.classList.toggle('has-record', recorded);
      const label = link.dataset.label;
      link.setAttribute('aria-label', recorded ? `${label}，查看健康记录` : `${label}，添加健康记录`);
    }
    if (readState === 'ready') summary.textContent = `本月 ${count} 天有记录`;
    else if (readState === 'error') summary.textContent = '暂时无法读取记录';
    todayRecord.href = recordURL(today);
  }

  function renderMonth() {
    const first = calendarDate(`${month}-01`);
    const afterLast = adjustMonth(month, 1);
    afterLast.setUTCDate(0);
    const dayCount = afterLast.getUTCDate();
    const leadingBlanks = (first.getUTCDay() + 6) % 7;
    const cellCount = Math.ceil((leadingBlanks + dayCount) / 7) * 7;
    const rows = document.createDocumentFragment();
    let row;

    dateLinks = [];
    heading.dateTime = month;
    heading.textContent = monthLabel.format(first);
    previous.disabled = month === '0001-01';
    next.disabled = month === '9999-12';

    for (let index = 0; index < cellCount; index += 1) {
      if (index % 7 === 0) {
        row = document.createElement('tr');
        rows.append(row);
      }
      const cell = document.createElement('td');
      row.append(cell);
      const day = index - leadingBlanks + 1;
      if (day < 1 || day > dayCount) continue;

      const date = `${month}-${String(day).padStart(2, '0')}`;
      const link = document.createElement('a');
      link.className = 'health-day';
      link.href = recordURL(date);
      link.dataset.date = date;
      link.dataset.label = dayLabel.format(calendarDate(date));
      const number = document.createElement('time');
      number.dateTime = date;
      number.textContent = String(day);
      link.append(number);
      dateLinks.push(link);
      cell.append(link);
    }

    calendar.replaceChildren(rows);
    updateDayStates();
  }

  function showMonth(value) {
    month = value;
    const url = new URL(location.href);
    if (month === today.slice(0, 7)) url.searchParams.delete('month');
    else url.searchParams.set('month', month);
    history.replaceState(history.state, '', url);
    renderMonth();
  }

  function updateClock() {
    clearTimeout(clockTimer);
    const now = new Date();
    const date = SyncModel.shanghaiDate(now);
    if (today !== date) {
      const followingCurrentMonth = month === today.slice(0, 7);
      today = date;
      const currentMonth = today.slice(0, 7);
      if (followingCurrentMonth && month !== currentMonth) showMonth(currentMonth);
      else updateDayStates();
    }
    const midnight = Date.parse(`${today}T00:00:00+08:00`) + 86400000;
    clockTimer = setTimeout(updateClock, Math.min(60000, Math.max(100, midnight - now.getTime() + 100)));
  }

  async function readRecords() {
    const version = ++readVersion;
    try {
      const rows = await Memories.list('health');
      if (version !== readVersion) return;
      recordedDates = new Set(rows.map(row => row.date));
      readState = 'ready';
    } catch {
      if (version !== readVersion) return;
      readState = 'error';
    }
    updateDayStates();
  }

  function resumeCalendar() {
    updateClock();
    readRecords();
    if (Date.now() - lastRemoteCheck >= 60000) {
      lastRemoteCheck = Date.now();
      Memories.refresh(true);
    }
  }

  previous.addEventListener('click', () => showMonth(adjustMonth(month, -1).toISOString().slice(0, 7)));
  next.addEventListener('click', () => showMonth(adjustMonth(month, 1).toISOString().slice(0, 7)));
  get('health-today').addEventListener('click', () => {
    const currentMonth = SyncModel.shanghaiDate().slice(0, 7);
    updateClock();
    showMonth(currentMonth);
    dateLinks.find(link => link.dataset.date === today)?.focus();
  });
  document.addEventListener('zengmin:content-changed', readRecords);
  window.addEventListener('storage', event => {
    if (event.key === 'zengmin:records-changed') readRecords();
  });
  window.addEventListener('focus', resumeCalendar);
  window.addEventListener('pageshow', resumeCalendar);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resumeCalendar();
  });

  renderMonth();
  updateClock();
  readRecords();
})();
