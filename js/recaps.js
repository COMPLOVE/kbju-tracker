(function () {
  window.KBJU = window.KBJU || {};

  const axes = [
    { key: 'Калории', label: 'Калории' }, { key: 'Белок', label: 'Белок' },
    { key: 'Жиры', label: 'Жиры' }, { key: 'Углеводы', label: 'Углеводы' },
    { key: 'Клетчатка', label: 'Клетчатка' }, { key: 'Объём и сытость', label: 'Объём' }
  ];
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function key(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  function atNoon(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12); }
  function dateRange(period, anchor) {
    const date = atNoon(anchor);
    if (period === 'month') {
      return { start: new Date(date.getFullYear(), date.getMonth(), 1, 12), end: new Date(date.getFullYear(), date.getMonth() + 1, 0, 12) };
    }
    if (period === 'year') {
      return { start: new Date(date.getFullYear(), 0, 1, 12), end: new Date(date.getFullYear(), 11, 31, 12) };
    }
    const start = new Date(date);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start); end.setDate(end.getDate() + 6);
    return { start, end };
  }
  function periodTitle(period, anchor) {
    const range = dateRange(period, anchor);
    if (period === 'month') return range.start.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    if (period === 'year') return String(range.start.getFullYear());
    return window.KBJU.Scoring.formatDate(key(range.start), false) + ' — ' + window.KBJU.Scoring.formatDate(key(range.end), false);
  }
  function periodDays(data, period, anchor, goals) {
    const range = dateRange(period, anchor);
    const rows = [];
    Object.keys(data.days || {}).sort().forEach(date => {
      const current = new Date(date + 'T12:00:00');
      if (current < range.start || current > range.end) return;
      const day = data.days[date];
      const score = window.KBJU.Scoring.evaluate(date, day, goals);
      if (score.status === 'complete') rows.push({ date, day, score, totals: score.totals });
    });
    return rows;
  }
  function mean(rows, field) {
    return rows.length ? rows.reduce((sum, row) => sum + Number(row.totals[field] || 0), 0) / rows.length : null;
  }
  function rankedMeals(data, period, anchor) {
    const range = dateRange(period, anchor), counts = {};
    Object.keys(data.days || {}).forEach(date => {
      const current = new Date(date + 'T12:00:00');
      if (current < range.start || current > range.end) return;
      (data.days[date].meals || []).forEach(meal => {
        const name = String(meal.name || '').trim();
        if (!name) return;
        const normalized = name.toLocaleLowerCase('ru-RU');
        if (!counts[normalized]) counts[normalized] = { name, count: 0 };
        counts[normalized].count++;
      });
    });
    return Object.keys(counts).map(item => counts[item]).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru')).slice(0, 5);
  }
  function rankedTags(data, period, anchor) {
    const range = dateRange(period, anchor), counts = {};
    Object.keys(data.days || {}).forEach(date => {
      const current = new Date(date + 'T12:00:00');
      if (current < range.start || current > range.end) return;
      (data.days[date].meals || []).forEach(meal => (meal.tags || []).forEach(tag => {
        const name = String(tag).trim();
        if (!name) return;
        const normalized = name.toLocaleLowerCase('ru-RU');
        if (!counts[normalized]) counts[normalized] = { name, count: 0 };
        counts[normalized].count++;
      }));
    });
    return Object.keys(counts).map(item => counts[item]).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru')).slice(0, 5);
  }
  function radarValues(rows) {
    return axes.map(axis => {
      const values = rows.map(row => {
        const criterion = row.score.criteria.find(item => item.name === axis.key);
        return criterion && !criterion.waiting && criterion.max
          ? Number(criterion.value) / Number(criterion.max) : null;
      }).filter(value => value !== null);
      return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    });
  }
  function radarSvg(values) {
    const cx = 180, cy = 145, radius = 92, count = axes.length;
    function point(index, scale) {
      const angle = -Math.PI / 2 + index * 2 * Math.PI / count;
      return [cx + Math.cos(angle) * radius * scale, cy + Math.sin(angle) * radius * scale];
    }
    const grid = [.25, .5, .75, 1].map(scale =>
      '<polygon points="' + axes.map((_, index) => point(index, scale).join(',')).join(' ') + '" class="radar-grid"/>'
    ).join('');
    const spokes = axes.map((_, index) => {
      const end = point(index, 1);
      return '<line x1="' + cx + '" y1="' + cy + '" x2="' + end[0] + '" y2="' + end[1] + '" class="radar-spoke"/>';
    }).join('');
    const valid = values.map((value, index) => value === null ? null : point(index, Math.max(0, Math.min(1, value))));
    const present = valid.filter(Boolean);
    let shape = '';
    if (present.length === count) {
      shape = '<polygon points="' + valid.map(item => item.join(',')).join(' ') + '" class="radar-area"/>';
    } else if (present.length > 1) {
      shape = '<polyline points="' + present.map(item => item.join(',')).join(' ') + '" class="radar-partial"/>';
    }
    const dots = valid.map(item => item ? '<circle cx="' + item[0] + '" cy="' + item[1] + '" r="3.5" class="radar-dot"/>' : '').join('');
    const labels = axes.map((axis, index) => {
      const pos = point(index, 1.22);
      const label = values[index] === null ? axis.label + ' · нет данных' : axis.label + ' · ' + Math.round(values[index] * 100) + '%';
      const anchor = pos[0] < cx - 10 ? 'end' : pos[0] > cx + 10 ? 'start' : 'middle';
      return '<text x="' + pos[0] + '" y="' + (pos[1] + 4) + '" text-anchor="' + anchor + '" class="radar-label">' + esc(label) + '</text>';
    }).join('');
    return '<svg class="radar-svg" viewBox="0 0 360 290" role="img" aria-label="Радар-диаграмма баланса">' +
      grid + spokes + shape + dots + labels + '</svg>';
  }
  function render(data, period, anchor) {
    const rows = periodDays(data, period, anchor, data.settings.goals);
    const avgScore = rows.length ? rows.reduce((sum, row) => sum + row.score.score, 0) / rows.length : null;
    const avgMax = rows.length ? rows.reduce((sum, row) => sum + row.score.max, 0) / rows.length : null;
    const withVolume = rows.filter(row => row.score.max === 90).length;
    const withoutVolume = rows.length - withVolume;
    const best = rows.length ? rows.reduce((winner, row) => row.score.score / row.score.max > winner.score.score / winner.score.max ? row : winner) : null;
    const density = rows.length ? rows.reduce((sum, row) => sum + row.score.density, 0) / rows.length : null;
    const average = field => mean(rows, field);
    const goals = data.settings.goals;
    const percent = predicate => rows.length ? Math.round(rows.filter(predicate).length / rows.length * 100) : null;
    const proteinDays = percent(row => row.totals.protein >= goals.proteinMin);
    const fiberDays = percent(row => row.totals.fiber >= goals.fiberMin);
    const calorieDays = percent(row => row.totals.kcal >= goals.kcalMin && row.totals.kcal <= goals.kcalMax);
    const topMeals = rankedMeals(data, period, anchor);
    const topTags = rankedTags(data, period, anchor);
    const values = radarValues(rows);
    const denominatorNote = rows.length
      ? withVolume + ' дн. с оценкой объёма (/90), ' + withoutVolume + ' дн. без неё (/80)'
      : 'Нет завершённых дней за период';
    const bestHtml = best
      ? '<button class="best-day-link" data-recap-date="' + esc(best.date) + '">' + esc(window.KBJU.Scoring.formatDate(best.date, false)) + ' · ' + best.score.score + '/' + best.score.max + '</button>'
      : '<span>Нет завершённых дней</span>';
    const list = (items, chip) => items.length
      ? '<div class="' + (chip ? 'recap-chips' : 'recap-top-list') + '">' + items.map(item =>
        chip ? '<span class="recap-chip">' + esc(item.name) + ' <b>×' + item.count + '</b></span>'
          : '<div><span>' + esc(item.name) + '</span><b>' + item.count + '</b></div>'
      ).join('') + '</div>'
      : '<p class="empty-slot">Пока нет данных</p>';
    return '<section class="recaps-page">' +
      '<div class="recap-toolbar card"><div class="recap-period-switch">' +
      ['week', 'month', 'year'].map(item => '<button class="btn recap-period ' + (period === item ? 'active' : '') + '" data-recap-period="' + item + '">' +
        (item === 'week' ? 'Неделя' : item === 'month' ? 'Месяц' : 'Год') + '</button>').join('') +
      '</div><div class="recap-period-nav"><button class="icon-btn" id="recapPrev" aria-label="Предыдущий период">‹</button><strong>' +
      esc(periodTitle(period, anchor)) + '</strong><button class="icon-btn" id="recapNext" aria-label="Следующий период">›</button></div>' +
      '<button class="btn" id="copyRecap">Скопировать рекап для чата</button></div>' +
      '<div class="recap-hero-grid"><article class="card recap-hero hero-completed"><span>Завершённых дней</span><strong>' + rows.length + '</strong><small>в выбранном периоде</small></article>' +
      '<article class="card recap-hero hero-score"><span>Средний балл</span><strong>' + (avgScore === null ? '—' : avgScore.toFixed(1).replace('.', ',') + ' / ' + avgMax.toFixed(1).replace('.', ',')) + '</strong><small>' + esc(denominatorNote) + '</small></article>' +
      '<article class="card recap-hero hero-best"><span>Лучший день</span>' + bestHtml + '<small>по доле набранных баллов</small></article></div>' +
      '<div class="recap-content-grid"><section class="card recap-macros"><h2>Средние показатели</h2><div class="recap-macro-grid">' +
      macro('Калории', average('kcal'), 'ккал', 0) + macro('Белок', average('protein'), 'г', 1) +
      macro('Жиры', average('fat'), 'г', 1) + macro('Углеводы', average('carbs'), 'г', 1) +
      macro('Клетчатка', average('fiber'), 'г', 1) + macro('Плотность', density, 'ккал / 100 г', 0) +
      '</div></section><section class="card recap-goals"><h2>Дни с закрытыми целями</h2>' +
      goalBar('Белок', proteinDays) + goalBar('Клетчатка', fiberDays) + goalBar('Калории', calorieDays) +
      '<p class="muted-caption">Доли считаются среди завершённых дней.</p></section></div>' +
      '<div class="recap-content-grid"><section class="card"><h2>Любимые блюда / продукты</h2>' + list(topMeals, false) + '</section>' +
      '<section class="card"><h2>Частые хештеги</h2>' + list(topTags, true) + '</section></div>' +
      '<section class="card recap-radar-card"><div><h2>Радар баланса</h2><p class="muted-caption">Средняя доля баллов по критериям. Объём без оценки не считается нулём.</p></div>' +
      radarSvg(values) + '</section></section>';
  }
  function macro(label, value, unit, decimals) {
    return '<div class="recap-macro"><span>' + esc(label) + '</span><strong>' +
      (value === null ? '—' : Number(value).toFixed(decimals).replace('.', ',')) + '</strong><small>' + esc(unit) + '</small></div>';
  }
  function goalBar(label, value) {
    return '<div class="recap-goal"><div><span>' + esc(label) + '</span><strong>' + (value === null ? 'нет данных' : value + '%') + '</strong></div>' +
      '<div class="recap-goal-track"><i style="width:' + (value === null ? 0 : value) + '%"></i></div></div>';
  }
  function copyText(data, period, anchor) {
    const rows = periodDays(data, period, anchor, data.settings.goals);
    const title = periodTitle(period, anchor);
    if (!rows.length) return 'Рекап: ' + title + '\nЗавершённых дней: 0.';
    const avgScore = rows.reduce((sum, row) => sum + row.score.score, 0) / rows.length;
    const avgMax = rows.reduce((sum, row) => sum + row.score.max, 0) / rows.length;
    const best = rows.reduce((winner, row) => row.score.score / row.score.max > winner.score.score / winner.score.max ? row : winner);
    return [
      'Рекап за ' + title,
      'Завершённых дней: ' + rows.length,
      'Средний балл: ' + avgScore.toFixed(1) + ' / ' + avgMax.toFixed(1) + ' (с учётом дней /80 и /90)',
      'Лучший день: ' + best.date + ' — ' + best.score.score + '/' + best.score.max,
      'Средние ккал / белок / жиры / углеводы / клетчатка: ' +
        ['kcal', 'protein', 'fat', 'carbs', 'fiber'].map(field => mean(rows, field).toFixed(1)).join(' / '),
      'Средняя плотность: ' + (rows.reduce((sum, row) => sum + row.score.density, 0) / rows.length).toFixed(0) + ' ккал / 100 г'
    ].join('\n');
  }
  window.KBJU.Recaps = { render, copyText, dateRange, periodTitle };
})();
