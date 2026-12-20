(function () {
  window.KBJU = window.KBJU || {};

  function stripMarkdownJson(text) {
    let value = String(text || '').trim();
    const match = value.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match) value = match[1].trim();
    return value;
  }

  const allowedMealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];

  function resolveMealType(meal) {
    if (allowedMealTypes.includes(meal.meal_type)) return meal.meal_type;
    if (allowedMealTypes.includes(meal.slot)) return meal.slot;
    const note = typeof meal.note === 'string' ? meal.note.trim().toLowerCase() : '';
    if (note.startsWith('завтрак')) return 'breakfast';
    if (note.startsWith('обед')) return 'lunch';
    if (note.startsWith('ужин')) return 'dinner';
    if (note.startsWith('перекус')) return 'snack';
    return 'snack';
  }

  function parse(text) {
    const clean = stripMarkdownJson(text);
    if (!clean) throw new Error('Вставьте JSON из чата Gemini.');
    let obj;
    try { obj = JSON.parse(clean); } catch (error) {
      throw new Error('JSON сломан: проверьте кавычки, запятые и скобки.');
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Ожидается JSON-объект.');

    let mode = obj.mode === 'day' || obj.mode === 'meal' ? obj.mode : null;
    if (!mode) mode = (obj.aiVolumeScore !== undefined || obj.aiVerdict !== undefined) ? 'day' : 'meal';

    if (!obj.date || !/^\d{4}-\d{2}-\d{2}$/.test(obj.date)) throw new Error('Укажите дату в формате YYYY-MM-DD.');
    if (!Array.isArray(obj.meals)) throw new Error('Поле meals должно быть массивом блюд.');

    const meals = obj.meals.map((meal, index) => {
      const label = 'Блюдо #' + (index + 1);
      if (!meal || typeof meal !== 'object') throw new Error(label + ': неверный формат.');
      if (meal.name === undefined || String(meal.name).trim() === '') throw new Error(label + ': укажите название блюда.');
      if (meal.grams === undefined || meal.grams === null || Number(meal.grams) <= 0 || !isFinite(Number(meal.grams))) {
        throw new Error(label + ': граммы обязательны и должны быть больше 0.');
      }
      ['kcal', 'protein', 'fat', 'carbs', 'fiber'].forEach(key => {
        if (meal[key] === undefined || meal[key] === null || Number(meal[key]) < 0 || !isFinite(Number(meal[key]))) {
          throw new Error(label + ': не заполнено числовое поле «' + key + '».');
        }
      });
      const mealType = resolveMealType(meal);
      const tags = Array.isArray(meal.tags) ? meal.tags : [];
      return {
        ...meal,
        id: String(meal.id || ('import_' + Date.now() + '_' + index)),
        meal_type: mealType, slot: mealType,
        name: String(meal.name).trim(), grams: Number(meal.grams),
        kcal: Number(meal.kcal), protein: Number(meal.protein), fat: Number(meal.fat),
        carbs: Number(meal.carbs), fiber: Number(meal.fiber),
        tags: tags.map(tag => String(tag).trim()).filter(Boolean)
      };
    });

    let volume = obj.aiVolumeScore;
    if (volume !== null && volume !== undefined && volume !== '') {
      volume = Number(volume);
      if (!isFinite(volume)) throw new Error('aiVolumeScore должен быть целым числом от 0 до 10.');
      volume = Math.max(0, Math.min(10, Math.round(volume)));
    } else volume = null;

    return {
      mode, date: obj.date, aiVolumeScore: volume,
      aiVerdict: obj.aiVerdict === undefined ? '' : String(obj.aiVerdict),
      meals
    };
  }

  window.KBJU.Parser = { stripMarkdownJson, parse, resolveMealType };
})();