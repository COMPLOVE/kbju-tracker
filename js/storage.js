(function () {
  window.KBJU = window.KBJU || {};
  const KEY = 'kbju_tracker_data_v1';
  const DEFAULT_FOOD_RULES = 'Без грибов, фасоли, брокколи, сельдерея, сырого кабачка. Дрожжи прессованные. Строго в граммах.';
  const LEGACY_FOOD_RULES = 'Без грибов, фасоли, брокколи, цветной капусты, сельдерея, сырого кабачка, спагетти. Дрожжи прессованные. Строго в граммах.';

  function defaultData() {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      settings: {
        goals: {
          kcalMin: 1800, kcalMax: 2000, proteinMin: 70, proteinBarTarget: 80,
          fatMin: 50, fatMax: 60, carbsMax: 250, fiberMin: 20, antiSlumpKcal: 2500
        },
        streakFreezeEnabled: true,
        showAntiSlump: true,
        foodRules: DEFAULT_FOOD_RULES,
        geminiApiKey: '', geminiModel: 'gemini-2.5-flash', githubToken: '', githubGistId: ''
      },
      days: {}, weights: [], myFoods: [], quests: { mode: 'daily', active: null, streak: 0, history: [], days: {} },
      medals: [], recaps: { weeks: {}, months: {}, years: {} }
    };
  }

  function mergeDefaults(data) {
    const base = defaultData();
    if (!data || typeof data !== 'object') return base;
    const result = Object.assign({}, base, data);
    result.settings = Object.assign({}, base.settings, data.settings || {});
    result.settings.goals = Object.assign({}, base.settings.goals, (data.settings && data.settings.goals) || {});
    if (result.settings.foodRules === LEGACY_FOOD_RULES) result.settings.foodRules = DEFAULT_FOOD_RULES;
    delete result.settings.theme;
    result.days = data.days && typeof data.days === 'object' ? data.days : {};
    result.weights = Array.isArray(data.weights) ? data.weights : [];
    const savedFoods = Array.isArray(data.myFoods) || (data.myFoods && typeof data.myFoods === 'object')
      ? data.myFoods : data.customFoods;
    result.myFoods = Array.isArray(savedFoods) ? savedFoods
      : savedFoods && typeof savedFoods === 'object' ? Object.keys(savedFoods).map(id =>
        Object.assign({ id }, savedFoods[id] || {})) : [];
    delete result.customFoods;
    result.quests = Object.assign({}, base.quests, data.quests || {});
    result.medals = Array.isArray(data.medals) ? data.medals : [];
    result.recaps = Object.assign({}, base.recaps, data.recaps || {});
    result.version = 1;
    Object.keys(result.days).forEach(date => {
      const day = result.days[date];
      if (day && Array.isArray(day.meals)) day.meals = day.meals.map(normalizeMeal);
    });
    return result;
  }

  function normalizeMeal(meal) {
    if (!meal || typeof meal !== 'object' || Array.isArray(meal)) return meal;
    const mealType = window.KBJU.Parser
      ? window.KBJU.Parser.resolveMealType(meal)
      : (meal.meal_type || meal.slot || 'snack');
    return Object.assign({}, meal, { meal_type: mealType, slot: mealType });
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultData();
      return mergeDefaults(JSON.parse(raw));
    } catch (error) {
      console.error('Не удалось прочитать архив:', error);
      return defaultData();
    }
  }

  function save(data, preserveUpdatedAt) {
    if (!preserveUpdatedAt) data.updatedAt = new Date().toISOString();
    Object.keys(data.days || {}).forEach(date => {
      const day = data.days[date];
      if (day && Array.isArray(day.meals)) day.meals = day.meals.map(normalizeMeal);
    });
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function ensureDay(data, date) {
    if (!data.days[date]) {
      data.days[date] = {
        badge: null, satiety: null, draft: '', aiVolumeScore: null, aiVerdict: '', aiTips: [], meals: []
      };
    }
    const day = data.days[date];
    day.meals = Array.isArray(day.meals) ? day.meals : [];
    day.meals = day.meals.map(normalizeMeal);
    if (!Object.prototype.hasOwnProperty.call(day, 'aiVolumeScore')) day.aiVolumeScore = null;
    if (!Object.prototype.hasOwnProperty.call(day, 'draft')) day.draft = '';
    day.aiTips = Array.isArray(day.aiTips)
      ? day.aiTips.filter(tip => typeof tip === 'string')
      : [];
    return day;
  }

  function downloadArchive(data) {
    Object.keys(data.days || {}).forEach(date => {
      const day = data.days[date];
      if (day && Array.isArray(day.meals)) day.meals = day.meals.map(normalizeMeal);
    });
    const archive = JSON.parse(JSON.stringify(data));
    if (archive.settings) {
      archive.settings.githubToken = '';
      archive.settings.githubGistId = '';
      archive.settings.geminiApiKey = '';
    }
    const blob = new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kbju-tracker-archive-' + dateKeyLocal() + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function dateKeyLocal(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  window.KBJU.Storage = { KEY, load, save, ensureDay, downloadArchive, mergeDefaults, dateKeyLocal };
})();