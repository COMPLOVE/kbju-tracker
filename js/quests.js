(function () {
  window.KBJU = window.KBJU || {};

  const questPool = [
    { id: 'protein_week', title: 'Закрыть белок (>= 70 г) в 4 днях недели', metric: 'protein', target: 4 },
    { id: 'carbs_week', title: 'Держать углеводы <= 250 г в 5 днях недели', metric: 'carbs', target: 5 },
    { id: 'fiber_week', title: 'Набрать клетчатку >= 20 г в 3 днях недели', metric: 'fiber', target: 3 },
    { id: 'calories_week', title: 'Уложиться в калории (1800–2000) в 3 днях недели', metric: 'calories', target: 3 },
    { id: 'five_days', title: 'Заполнить 5 дней без пропусков', metric: 'complete', target: 5 }
  ];
  const medalDefinitions = [
    { id: 'first_step', name: 'Первый шаг', icon: '🌱', condition: '1 завершённый день' },
    { id: 'week_in_line', name: 'Неделя в строю', icon: '🔥', condition: '7 завершённых дней' },
    { id: 'steel_month', name: 'Стальной месяц', icon: '🛡️', condition: '30 завершённых дней' },
    { id: 'protein_titan', name: 'Белковый титан', icon: '💪', condition: '5 дней подряд с белком от цели' },
    { id: 'calorie_sniper', name: 'Снайпер калорий', icon: '🎯', condition: '3 дня подряд в коридоре калорий' },
    { id: 'fiber_guru', name: 'Клетчаточный гуру', icon: '🌿', condition: '5 дней с закрытой клетчаткой' },
    { id: 'perfect_balance', name: 'Идеальный баланс', icon: '✨', condition: 'День от 75/80 или 85/90' },
    { id: 'quest_master', name: 'Мастер квестов', icon: '🏆', condition: '3 выполненных недельных квеста' },
    { id: 'analyst', name: 'Аналитик', icon: '📈', condition: '10 замеров веса' }
  ];
  function key(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  function weekStart(date) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start;
  }
  function dayRecords(data, goals) {
    return Object.keys(data.days || {}).sort().map(date => {
      const day = data.days[date];
      return { date, day, score: window.KBJU.Scoring.evaluate(date, day, goals) };
    }).filter(row => row.score.status === 'complete');
  }
  function diffDays(one, two) {
    return Math.round((new Date(two + 'T12:00:00') - new Date(one + 'T12:00:00')) / 86400000);
  }
  function streak(records, predicate) {
    let best = 0, current = 0, previous = '';
    records.forEach(row => {
      if (predicate(row) && (!previous || diffDays(previous, row.date) === 1)) current++;
      else current = predicate(row) ? 1 : 0;
      previous = row.date;
      best = Math.max(best, current);
    });
    return best;
  }
  function medalValues(data, goals) {
    const records = dayRecords(data, goals);
    return {
      first_step: records.length >= 1,
      week_in_line: records.length >= 7,
      steel_month: records.length >= 30,
      protein_titan: streak(records, row => row.score.totals.protein >= goals.proteinMin) >= 5,
      calorie_sniper: streak(records, row => row.score.totals.kcal >= goals.kcalMin && row.score.totals.kcal <= goals.kcalMax) >= 3,
      fiber_guru: records.filter(row => row.score.totals.fiber >= goals.fiberMin).length >= 5,
      perfect_balance: records.some(row => row.score.max === 90 ? row.score.score >= 85 : row.score.score >= 75),
      quest_master: (data.quests.history || []).filter(item => item && item.completedAt).length >= 3,
      analyst: (Array.isArray(data.weights) ? data.weights.length : 0) >= 10
    };
  }
  function progressFor(active, data, goals, start, today) {
    let count = 0;
    for (let cursor = new Date(start); cursor <= today; cursor.setDate(cursor.getDate() + 1)) {
      const date = key(cursor), day = data.days[date];
      if (!day) continue;
      const score = window.KBJU.Scoring.evaluate(date, day, goals);
      if (score.status !== 'complete') continue;
      const totals = score.totals;
      if (active.metric === 'complete') count++;
      if (active.metric === 'protein' && totals.protein >= goals.proteinMin) count++;
      if (active.metric === 'carbs' && totals.carbs <= goals.carbsMax) count++;
      if (active.metric === 'fiber' && totals.fiber >= goals.fiberMin) count++;
      if (active.metric === 'calories' && totals.kcal >= goals.kcalMin && totals.kcal <= goals.kcalMax) count++;
    }
    return count;
  }
  function update(data, goals) {
    let changed = false;
    data.quests = Object.assign({ mode: 'weekly', active: null, streak: 0, history: [] }, data.quests || {});
    data.quests.mode = data.quests.mode || 'weekly';
    data.quests.history = Array.isArray(data.quests.history) ? data.quests.history : [];
    data.medals = Array.isArray(data.medals) ? data.medals : [];
    const today = new Date(); today.setHours(12, 0, 0, 0);
    const start = weekStart(today), currentWeek = key(start);
    let active = data.quests.active;
    if (active && active.weekStart !== currentWeek) {
      if (!active.completed) data.quests.streak = 0;
      data.quests.active = null;
      active = null;
      changed = true;
    }
    if (active && !active.completed) {
      const progress = progressFor(active, data, goals, start, today);
      if (active.progress !== progress) { active.progress = progress; changed = true; }
      if (progress >= active.target) {
        active.completed = true;
        active.completedAt = key(today);
        data.quests.streak = (Number(data.quests.streak) || 0) + 1;
        data.quests.history.push({ id: active.id, title: active.title, weekStart: currentWeek, completedAt: active.completedAt });
        changed = true;
      }
    }
    const values = medalValues(data, goals);
    const unlocked = new Set(data.medals.map(item => typeof item === 'string' ? item : item && item.id));
    medalDefinitions.forEach(medal => {
      if (values[medal.id] && !unlocked.has(medal.id)) {
        data.medals.push({ id: medal.id, unlockedAt: key(today) });
        changed = true;
      }
    });
    return changed;
  }
  function takeWeekly(data, goals) {
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const start = weekStart(now), currentWeek = key(start);
    const candidate = questPool[Math.floor(Math.random() * questPool.length)];
    data.quests = Object.assign({ mode: 'weekly', streak: 0, history: [] }, data.quests || {});
    data.quests.mode = 'weekly';
    data.quests.active = Object.assign({}, candidate, {
      weekStart: currentWeek, progress: 0, completed: false
    });
    update(data, goals);
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function questCard(data, compact) {
    const active = data.quests.active;
    const wrapper = compact ? 'quest-widget' : 'quest-panel';
    if (!active) return '<section class="card ' + wrapper + '"><div class="section-title"><h2>Квест недели</h2></div>' +
      '<p class="muted-caption">Выберите небольшую цель на текущую неделю.</p><button class="btn primary" data-start-quest>Взять квест на неделю</button>' +
      (compact ? '' : '<p class="quest-streak">Серия выполненных квестов: <strong>' + (Number(data.quests.streak) || 0) + '</strong></p>') + '</section>';
    const progress = Math.min(Number(active.progress) || 0, Number(active.target) || 1);
    const pct = Math.round(progress / active.target * 100);
    return '<section class="card ' + wrapper + '"><div class="section-title"><h2>' + (compact ? 'Квест недели' : 'Недельный мини-квест') + '</h2>' +
      (active.completed ? '<span class="quest-done">Выполнено!</span>' : '') + '</div><p class="quest-title">' + escapeHtml(active.title) + '</p>' +
      '<div class="quest-progress-meta"><span>Прогресс</span><strong>' + progress + ' / ' + active.target + '</strong></div>' +
      '<div class="quest-track"><i style="width:' + pct + '%"></i></div>' +
      (compact ? '' : '<p class="quest-streak">Серия выполненных квестов: <strong>' + (Number(data.quests.streak) || 0) + '</strong></p>') + '</section>';
  }
  function medalsHtml(data, compact) {
    const unlocked = new Set((data.medals || []).map(item => typeof item === 'string' ? item : item && item.id));
    return '<section class="card medal-vitrine ' + (compact ? 'compact' : '') + '"><div class="section-title"><h2>Медальки</h2></div>' +
      '<div class="medal-grid">' + medalDefinitions.map(medal => {
        const isUnlocked = unlocked.has(medal.id);
        return '<article class="medal ' + (isUnlocked ? 'unlocked' : 'locked') + '" title="' + escapeHtml(medal.condition) + '">' +
          '<span class="medal-icon">' + medal.icon + '</span><strong>' + escapeHtml(medal.name) + '</strong>' +
          '<small>' + (isUnlocked ? 'Получена' : escapeHtml(medal.condition)) + '</small></article>';
      }).join('') + '</div></section>';
  }
  function renderWidget(data) {
    return questCard(data, true);
  }
  function renderRecap(data) {
    return '<div class="quest-recap-grid">' + questCard(data, false) +
      '<section class="quest-history card"><div class="section-title"><h2>История квестов</h2><strong>Серия: ' + (Number(data.quests.streak) || 0) + '</strong></div>' +
      (data.quests.history.length ? '<ul>' + data.quests.history.slice().reverse().slice(0, 8).map(item =>
        '<li><span>' + escapeHtml(item.title || 'Недельный квест') + '</span><small>' + escapeHtml(item.completedAt || '') + '</small></li>'
      ).join('') + '</ul>' : '<p class="empty-slot">Выполненные квесты появятся здесь.</p>') + '</section>' +
      '</div>' +
      medalsHtml(data, false);
  }

  window.KBJU.Quests = { update, takeWeekly, renderWidget, renderRecap, medalDefinitions };
})();
