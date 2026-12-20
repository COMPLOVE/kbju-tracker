(function () {
  window.KBJU = window.KBJU || {};

  const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const monthNames = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

  function localKey(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  function dayFor(data, key) {
    return data.days[key] || { meals: [], aiVolumeScore: null };
  }
  function evaluation(data, key, goals) {
    return window.KBJU.Scoring.evaluate(key, dayFor(data, key), goals);
  }
  function color(data, key, goals) {
    const result = evaluation(data, key, goals);
    if (result.status === 'rest') return '#35404e';
    if (result.status !== 'complete') return '#293344';
    const ratio = Math.max(0, Math.min(1, result.score / result.max));
    const red = [230, 83, 78], amber = [244, 179, 70], green = [55, 205, 119];
    const from = ratio < .5 ? red : amber;
    const to = ratio < .5 ? amber : green;
    const t = ratio < .5 ? ratio * 2 : (ratio - .5) * 2;
    return 'rgb(' + from.map((value, index) => Math.round(value + (to[index] - value) * t)).join(',') + ')';
  }
  function holidayBadge(day) {
    if (!day.badge) return '';
    const labels = { 'ДР мамы': 'М', 'ДР папы': 'П', 'Мой ДР': '★', 'Новый год': '✦', 'Другое': '•' };
    return '<span class="calendar-badge" title="' + escapeHtml(day.badge) + '">' + (labels[day.badge] || '•') + '</span>';
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  function monthSummary(data, year, month, goals) {
    const count = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let date = 1; date <= count; date++) {
      const key = localKey(new Date(year, month, date, 12));
      const result = evaluation(data, key, goals);
      if (result.status === 'complete') days.push(result);
    }
    const average = key => days.length ? Math.round(days.reduce((sum, item) => sum + item.totals[key], 0) / days.length) : 0;
    return { completed: days.length, score: days.length ? Math.round(days.reduce((sum, item) => sum + item.score, 0) / days.length) : 0, kcal: average('kcal'), protein: average('protein') };
  }
  function renderMonth(data, year, month, goals) {
    const first = new Date(year, month, 1, 12);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    const summary = monthSummary(data, year, month, goals);
    let cells = weekdays.map(day => '<div class="calendar-weekday">' + day + '</div>').join('');
    for (let blank = 0; blank < offset; blank++) cells += '<div class="calendar-blank"></div>';
    for (let date = 1; date <= count; date++) {
      const key = localKey(new Date(year, month, date, 12));
      const day = dayFor(data, key);
      const result = evaluation(data, key, goals);
      const isHoliday = key.endsWith('-12-31');
      const score = result.status === 'complete' ? result.score + '/' + result.max : '';
      cells += '<button class="calendar-day ' + (result.status === 'incomplete' ? 'missing' : '') + (isHoliday ? ' holiday' : '') +
        '" data-calendar-date="' + key + '" style="--day-color:' + color(data, key, goals) + '" title="' + escapeHtml(key + (result.status === 'complete' ? ' · ' + result.score + '/' + result.max : result.status === 'rest' ? ' · День отдыха' : ' · Пропуск')) + '">' +
        '<span class="calendar-day-number">' + date + '</span>' + (isHoliday ? '<span class="calendar-holiday-icon">✦</span>' : holidayBadge(day)) +
        (score ? '<span class="calendar-day-score">' + score + '</span>' : '') + '</button>';
    }
    return '<section class="calendar-summary-grid">' +
      '<div class="card month-summary"><div class="section-title"><h2>Сводка за месяц</h2></div><div class="month-stats">' +
      '<div><strong>' + summary.completed + '</strong><span>завершённых дней</span></div><div><strong>' + summary.score + '</strong><span>средний балл</span></div>' +
      '<div><strong>' + summary.kcal + '</strong><span>средние ккал</span></div><div><strong>' + String(summary.protein).replace('.', ',') + ' г</strong><span>средний белок</span></div></div></div>' +
      '<div class="card month-calendar"><div class="calendar-grid">' + cells + '</div></div></section>';
  }
  function renderHeatmap(data, year, goals) {
    const start = new Date(year, 0, 1, 12);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    let cells = '';
    for (let week = 0; week < 53; week++) {
      for (let weekday = 0; weekday < 7; weekday++) {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + week * 7 + weekday, 12);
        const inYear = date.getFullYear() === year;
        const key = localKey(date);
        const day = inYear ? dayFor(data, key) : null;
        const result = inYear ? evaluation(data, key, goals) : null;
        const detail = inYear
          ? key + ' · ' + result.totals.kcal + ' ккал · ' + (result.status === 'complete' ? result.score + '/' + result.max : result.status === 'rest' ? 'день отдыха' : 'пропуск')
          : '';
        cells += '<button class="heat-cell' + (inYear ? '' : ' outside-year') + '" ' +
          (inYear ? 'data-calendar-date="' + key + '" style="--day-color:' + color(data, key, goals) + '" title="' + escapeHtml(detail) + '"' : 'disabled aria-hidden="true"') + '></button>';
      }
    }
    return '<section class="card heatmap-card"><div class="section-title"><h2>Годовая карта активности</h2><label class="heatmap-year"><span>Год</span><input id="heatmapYear" type="number" min="1900" max="2200" value="' + year + '"></label></div>' +
      '<div class="heatmap-scroll"><div class="heatmap-weekdays"><span>Пн</span><span>Ср</span><span>Пт</span></div><div class="heatmap-grid">' + cells + '</div></div>' +
      '<p class="heatmap-hint">Наведите на день для сводки или нажмите, чтобы открыть его.</p></section>';
  }

  window.KBJU.Calendar = { localKey, renderMonth, renderHeatmap, monthNames };
})();
