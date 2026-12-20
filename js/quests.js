(function () {
  window.KBJU = window.KBJU || {};

  const questPool = [
    { id: 'protein_70', title: 'Белковый удар', description: 'Набрать не меньше 70 г белка за день.', type: 'protein', target: 70 },
    { id: 'protein_80', title: 'Усиленный белок', description: 'Набрать не меньше 80 г белка за день.', type: 'protein', target: 80 },
    { id: 'calories', title: 'Снайпер калорий', description: 'Попасть в коридор 1800–2000 ккал.', type: 'calories' },
    { id: 'carbs_220', title: 'Дисциплина углеводов', description: 'Удержать углеводы на уровне 220 г или ниже.', type: 'carbs', target: 220 },
    { id: 'fiber_20', title: 'Настоящая клетчатка', description: 'Набрать не меньше 20 г клетчатки.', type: 'fiber', target: 20 },
    { id: 'breakfast_protein', title: 'Сытный завтрак', description: 'Набрать минимум 20 г белка за завтраком.', type: 'breakfast', target: 20 },
    { id: 'three_meals', title: 'Три кита', description: 'Добавить блюда на завтрак, обед и ужин.', type: 'meals', target: 3 },
    { id: 'volume', title: 'Хороший объём', description: 'Достичь плотности не выше 150 ккал/100 г при заполненном дне.', type: 'density', target: 150 },
    { id: 'score', title: 'Высокий балл', description: 'Набрать минимум 70/80 или 80/90 с оценкой Gemini.', type: 'score' },
    { id: 'gemini', title: 'Взгляд со стороны', description: 'Оценить день через Gemini API.', type: 'gemini', target: 1 }
  ];
  const medalDefinitions = [
    { id: 'first_step', name: 'Первый шаг', icon: '🌱', condition: '1 завершённый день' },
    { id: 'week_in_line', name: 'Неделя в строю', icon: '🔥', condition: '7 завершённых дней' },
    { id: 'steel_month', name: 'Стальной месяц', icon: '🛡️', condition: '30 завершённых дней' },
    { id: 'protein_titan', name: 'Белковый титан', icon: '💪', condition: '5 дней подряд с белком от цели' },
    { id: 'calorie_sniper', name: 'Снайпер калорий', icon: '🎯', condition: '3 дня подряд в коридоре калорий' },
    { id: 'fiber_guru', name: 'Клетчаточный гуру', icon: '🌿', condition: '5 дней с закрытой клетчаткой' },
    { id: 'perfect_balance', name: 'Идеальный баланс', icon: '✨', condition: 'День от 75/80 или 85/90' },
    { id: 'quest_master', name: 'Мастер квестов', icon: '🏆', condition: '5 выполненных квестов дня' },
    { id: 'analyst', name: 'Аналитик', icon: '📈', condition: '10 замеров веса' }
  ];
  function key(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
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
      quest_master: dailyHistory(data).length >= 5,
      analyst: (Array.isArray(data.weights) ? data.weights.length : 0) >= 10
    };
  }
  function numberText(value) {
    const rounded = Math.round((Number(value) || 0) * 10) / 10;
    return String(rounded).replace('.', ',');
  }
  function assess(quest, day, goals, date) {
    const meals = day && Array.isArray(day.meals) ? day.meals : [];
    const hasMeals = meals.length > 0;
    const score = window.KBJU.Scoring.evaluate(date, day || { meals: [] }, goals);
    const totals = score.totals;
    let current = 0, target = Number(quest.target) || 1, label = '', percent = 0, done = false, overLimit = false;
    if (quest.type === 'protein') {
      current = totals.protein;
      done = hasMeals && current >= target;
      percent = Math.min(100, current / target * 100);
      label = numberText(current) + ' / ' + target + ' г';
    } else if (quest.type === 'calories') {
      current = totals.kcal;
      target = 2000;
      done = hasMeals && current >= 1800 && current <= 2000;
      percent = Math.min(100, current / target * 100);
      overLimit = current > 2000;
      label = current + ' / 2000 ккал';
    } else if (quest.type === 'carbs') {
      current = totals.carbs;
      target = 220;
      done = hasMeals && current <= target;
      percent = Math.min(100, current / target * 100);
      overLimit = current > target;
      label = numberText(current) + ' / ' + target + ' г';
    } else if (quest.type === 'fiber') {
      current = totals.fiber;
      target = 20;
      done = hasMeals && current >= target;
      percent = Math.min(100, current / target * 100);
      label = numberText(current) + ' / ' + target + ' г';
    } else if (quest.type === 'breakfast') {
      current = meals.reduce((sum, meal) =>
        (meal.meal_type || meal.slot) === 'breakfast' ? sum + (Number(meal.protein) || 0) : sum, 0);
      target = 20;
      done = current >= target;
      percent = Math.min(100, current / target * 100);
      label = numberText(current) + ' / ' + target + ' г белка';
    } else if (quest.type === 'meals') {
      current = ['breakfast', 'lunch', 'dinner'].filter(slot =>
        meals.some(meal => (meal.meal_type || meal.slot) === slot)
      ).length;
      target = 3;
      done = current === target;
      percent = current / target * 100;
      label = current + ' / ' + target + ' приёма';
    } else if (quest.type === 'density') {
      current = score.density;
      target = 150;
      const filled = totals.kcal >= 1000 && totals.totalGrams > 0;
      done = filled && current <= target;
      percent = filled ? (done ? 100 : Math.min(100, target / current * 100)) : 0;
      overLimit = filled && current > target;
      label = filled ? current + ' / ≤' + target + ' ккал/100 г' : 'Заполните день до 1000 ккал';
    } else if (quest.type === 'score') {
      target = score.max === 90 ? 80 : 70;
      current = score.status === 'complete' ? score.score : 0;
      done = score.status === 'complete' && current >= target;
      percent = Math.min(100, current / target * 100);
      label = current + ' / ' + target + ' из ' + score.max + ' баллов';
    } else if (quest.type === 'gemini') {
      const evaluated = day && day.aiVolumeScore !== null && day.aiVolumeScore !== undefined && day.aiVolumeScore !== '';
      current = evaluated ? 1 : 0;
      target = 1;
      done = evaluated;
      percent = done ? 100 : 0;
      label = done ? 'Оценка Gemini есть · ' + day.aiVolumeScore + '/10' : 'Ожидает оценки Gemini';
    }
    return {
      progressValue: current, progressTarget: target, progressLabel: label,
      progressPercent: Math.max(0, Math.min(100, percent)), overLimit, completed: done
    };
  }
  function makeDailyQuest(template, date, rerolls) {
    return Object.assign({}, template, { date, rerolls: rerolls || 0, completed: false });
  }
  function dailyHistory(data) {
    return Object.keys(data.quests.days || {}).map(date => {
      const quest = data.quests.days[date];
      return quest && quest.completed ? {
        type: 'daily', id: quest.id, title: quest.title, date,
        completedAt: quest.completedAt || date
      } : null;
    }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  }
  function updateHistory(data) {
    const legacy = data.quests.history.filter(item => item && item.type !== 'daily');
    const history = legacy.concat(dailyHistory(data)).sort((a, b) =>
      String(a.date || a.completedAt || a.weekStart || '').localeCompare(String(b.date || b.completedAt || b.weekStart || ''))
    );
    if (JSON.stringify(history) === JSON.stringify(data.quests.history)) return false;
    data.quests.history = history;
    return true;
  }
  function updateStreak(data) {
    const completedDates = new Set(dailyHistory(data).map(item => item.date));
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    if (!completedDates.has(key(today))) today.setDate(today.getDate() - 1);
    let streakCount = 0;
    while (completedDates.has(key(today))) {
      streakCount++;
      today.setDate(today.getDate() - 1);
    }
    const streakValue = Number(data.quests.streak) || 0;
    if (streakValue === streakCount) return false;
    data.quests.streak = streakCount;
    return true;
  }
  function update(data, goals, selectedDate) {
    let changed = false;
    if (!data.quests || typeof data.quests !== 'object') {
      data.quests = { mode: 'daily', active: null, streak: 0, history: [], days: {} };
      changed = true;
    }
    if (data.quests.mode !== 'daily') {
      data.quests.mode = 'daily';
      data.quests.active = null;
      changed = true;
    } else if (data.quests.active && data.quests.active.weekStart && !data.quests.active.date) {
      data.quests.active = null;
      changed = true;
    }
    if (!Array.isArray(data.quests.history)) {
      data.quests.history = [];
      changed = true;
    }
    if (!data.quests.days || typeof data.quests.days !== 'object' || Array.isArray(data.quests.days)) {
      data.quests.days = {};
      changed = true;
    }
    if (!Number.isFinite(Number(data.quests.streak))) {
      data.quests.streak = 0;
      changed = true;
    }
    data.medals = Array.isArray(data.medals) ? data.medals : [];
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(selectedDate || ''))
      ? String(selectedDate) : window.KBJU.Scoring.dateKeyLocal();
    let quest = data.quests.days[date];
    if (!quest || !quest.id || !questPool.some(item => item.id === quest.id)) {
      quest = makeDailyQuest(questPool[Math.floor(Math.random() * questPool.length)], date, 0);
      data.quests.days[date] = quest;
      changed = true;
    }
    const progress = assess(quest, data.days && data.days[date], goals, date);
    const nextQuest = Object.assign({}, quest, progress, {
      rerolls: Math.max(0, Number(quest.rerolls) || 0)
    });
    if (progress.completed) nextQuest.completedAt = date;
    else delete nextQuest.completedAt;
    if (JSON.stringify(nextQuest) !== JSON.stringify(quest)) {
      data.quests.days[date] = nextQuest;
      changed = true;
    }
    if (updateHistory(data)) changed = true;
    if (updateStreak(data)) changed = true;
    const values = medalValues(data, goals);
    const unlocked = new Set(data.medals.map(item => typeof item === 'string' ? item : item && item.id));
    medalDefinitions.forEach(medal => {
      if (values[medal.id] && !unlocked.has(medal.id)) {
        data.medals.push({ id: medal.id, unlockedAt: window.KBJU.Scoring.dateKeyLocal() });
        changed = true;
      }
    });
    return changed;
  }
  function rerollDaily(data, goals, date) {
    update(data, goals, date);
    const active = data.quests.days[date];
    if (!active || active.completed || Number(active.rerolls) >= 1) return false;
    const candidates = questPool.filter(item => item.id !== active.id);
    const replacement = candidates[Math.floor(Math.random() * candidates.length)];
    data.quests.days[date] = makeDailyQuest(replacement, date, Number(active.rerolls || 0) + 1);
    update(data, goals, date);
    return true;
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function questCard(data, date, compact) {
    const active = data.quests.days[date];
    const wrapper = compact ? 'quest-widget' : 'quest-panel';
    if (!active) return '';
    const completed = Boolean(active.completed);
    const canReroll = !completed && Number(active.rerolls) < 1;
    return '<section class="card ' + wrapper + '"><div class="section-title"><h2>Квест дня</h2>' +
      (completed ? '<span class="quest-done">✓ Выполнено!</span>' : '') + '</div>' +
      '<p class="quest-title">' + escapeHtml(active.title) + '</p>' +
      '<p class="quest-description">' + escapeHtml(active.description) + '</p>' +
      '<div class="quest-progress-meta"><span>Прогресс</span><strong>' + escapeHtml(active.progressLabel || '') + '</strong></div>' +
      '<div class="quest-track ' + (active.overLimit ? 'over-limit' : '') + (completed ? ' completed' : '') + '"><i style="width:' +
      Math.max(0, Math.min(100, Number(active.progressPercent) || 0)) + '%"></i></div>' +
      (canReroll ? '<button class="btn quest-reroll" data-reroll-quest>Другой квест</button>' :
        (!completed && Number(active.rerolls) >= 1 ? '<small class="quest-reroll-used">Перевыбор на этот день уже использован</small>' : '')) +
      '<p class="quest-streak">🔥 Серия: <strong>' + (Number(data.quests.streak) || 0) + '</strong> дн.</p></section>';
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
  function renderWidget(data, date) {
    return questCard(data, date, true);
  }
  function renderRecap(data) {
    const history = dailyHistory(data);
    return '<section class="quest-history card"><div class="section-title"><h2>История квестов дня</h2><strong>🔥 Серия: ' +
      (Number(data.quests.streak) || 0) + ' дн.</strong></div>' +
      (history.length ? '<ul>' + history.slice().reverse().slice(0, 8).map(item =>
        '<li><span>' + escapeHtml(item.title) + '</span><small>' + escapeHtml(item.date) + '</small></li>'
      ).join('') + '</ul>' : '<p class="empty-slot">Выполненные квесты появятся здесь.</p>') + '</section>' +
      medalsHtml(data, false);
  }

  window.KBJU.Quests = { update, rerollDaily, renderWidget, renderRecap, medalDefinitions };
})();
