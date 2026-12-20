(function () {
  window.KBJU = window.KBJU || {};

  function round(value) { return Math.round(Number(value) || 0); }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function dateKeyLocal(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function totals(day) {
    const result = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, totalGrams: 0 };
    (day.meals || []).forEach(meal => {
      result.kcal += Number(meal.kcal) || 0;
      result.protein += Number(meal.protein) || 0;
      result.fat += Number(meal.fat) || 0;
      result.carbs += Number(meal.carbs) || 0;
      result.fiber += Number(meal.fiber) || 0;
      result.totalGrams += Number(meal.grams) || 0;
    });
    result.kcal = round(result.kcal);
    result.protein = Math.round(result.protein * 10) / 10;
    result.fat = Math.round(result.fat * 10) / 10;
    result.carbs = Math.round(result.carbs * 10) / 10;
    result.fiber = Math.round(result.fiber * 10) / 10;
    result.totalGrams = round(result.totalGrams);
    return result;
  }

  function evaluate(date, day, goals) {
    const g = goals;
    const t = totals(day);
    if (date.endsWith('-12-31')) {
      return { status: 'rest', statusText: 'Официальный день отдыха / читмил (31 декабря)', score: 0, max: 90, counts: false, totals: t, density: 0, densityLabel: 'Официальный отдых', criteria: [] };
    }
    if (!day.meals || day.meals.length === 0 || t.kcal < 1000) {
      return { status: 'incomplete', statusText: 'Незаконченный / пропуск', score: 0, max: 90, counts: false, totals: t, density: density(t), densityLabel: densityLabel(t), criteria: [] };
    }

    let kcalScore;
    if (t.kcal >= 1000 && t.kcal <= 1799) kcalScore = 10;
    else if (t.kcal >= g.kcalMin && t.kcal <= g.kcalMax) kcalScore = 25;
    else kcalScore = clamp(round(25 - (t.kcal - g.kcalMax) * 6 / 100), 0, 25);

    const proteinScore = t.protein >= g.proteinMin ? 25 :
      clamp(round(25 - (g.proteinMin - t.protein) * 7 / 5), 0, 25);
    const fatScore = t.fat >= g.fatMin && t.fat <= g.fatMax ? 15 :
      t.fat < g.fatMin ? clamp(round(15 - (g.fatMin - t.fat)), 0, 15)
        : clamp(round(15 - (t.fat - g.fatMax)), 0, 15);
    const fiberScore = t.fiber >= g.fiberMin ? 5 :
      clamp(round(5 - (g.fiberMin - t.fiber) / 3), 0, 5);
    const carbsScore = t.carbs <= g.carbsMax ? 10 :
      clamp(round(10 - (t.carbs - g.carbsMax) / 10), 0, 10);
    const base = kcalScore + proteinScore + fatScore + fiberScore + carbsScore;
    const volumeRaw = day.aiVolumeScore;
    const hasVolume = volumeRaw !== null && volumeRaw !== undefined && volumeRaw !== '';
    const volume = hasVolume ? clamp(round(volumeRaw), 0, 10) : null;
    const score = hasVolume ? base + volume : base;

    return {
      status: 'complete', statusText: 'Оценённый день', score, max: hasVolume ? 90 : 80,
      counts: true, totals: t, density: density(t), densityLabel: densityLabel(t),
      waitingVolume: !hasVolume,
      criteria: [
        { name: 'Калории', value: kcalScore, max: 25 },
        { name: 'Белок', value: proteinScore, max: 25 },
        { name: 'Жиры', value: fatScore, max: 15 },
        { name: 'Клетчатка', value: fiberScore, max: 5 },
        { name: 'Углеводы', value: carbsScore, max: 10 },
        { name: 'Объём и сытость', value: volume, max: 10, waiting: volume === null }
      ]
    };
  }

  function density(t) {
    if (!t.totalGrams) return 0;
    return round((t.kcal / t.totalGrams) * 100);
  }
  function densityLabel(t) {
    const d = density(t);
    if (!d) return 'Нет данных';
    if (d <= 110) return 'Супер-объёмно';
    if (d <= 160) return 'Нормальный баланс';
    if (d <= 210) return 'Плотновато';
    return 'Концентраты';
  }

  function formatDate(date, withWeekday) {
    const d = new Date(date + 'T12:00:00');
    if (isNaN(d.getTime())) return date;
    return d.toLocaleDateString('ru-RU', withWeekday
      ? { day: 'numeric', month: 'long', weekday: 'long' }
      : { day: 'numeric', month: 'long', year: 'numeric' });
  }

  window.KBJU.Scoring = { round, clamp, dateKeyLocal, totals, evaluate, density, densityLabel, formatDate };
})();