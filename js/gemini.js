(function () {
  window.KBJU = window.KBJU || {};
  const API = 'https://generativelanguage.googleapis.com/v1beta/models/';

  function modelName(value) {
    return String(value || 'gemini-2.5-flash').trim().replace(/^models\//, '');
  }
  function endpoint(model, key) {
    return API + encodeURIComponent(modelName(model)) + ':generateContent?key=' + encodeURIComponent(key);
  }
  function friendlyError(status, body) {
    const message = body && body.error && body.error.message;
    if (message) return message;
    if (status === 400 || status === 401 || status === 403) return 'Ключ Gemini неверный или у него нет доступа к выбранной модели. Проверьте ключ и настройки API.';
    if (status === 404) return 'Модель Gemini не найдена. Проверьте название модели.';
    if (status === 429) return 'Превышен лимит запросов Gemini. Попробуйте позже.';
    if (status >= 500) return 'Сервис Gemini временно недоступен. Попробуйте позже.';
    return 'Gemini вернул ошибку (' + status + ').';
  }
  async function readResponse(response) {
    try { return await response.json(); } catch (_) { return null; }
  }
  async function listModels(key) {
    if (!key) throw new Error('Сначала укажите API-ключ Gemini в настройках.');
    let response;
    try {
      response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(key));
    } catch (error) {
      throw new Error('Нет соединения с Gemini. Дневник продолжает работать офлайн.');
    }
    const payload = await readResponse(response);
    if (!response.ok) throw new Error(friendlyError(response.status, payload));
    const models = payload && Array.isArray(payload.models) ? payload.models : [];
    return models.filter(model =>
      model && typeof model.name === 'string' &&
      Array.isArray(model.supportedGenerationMethods) &&
      model.supportedGenerationMethods.includes('generateContent')
    ).map(model => ({
      name: modelName(model.name),
      displayName: String(model.displayName || model.name)
    })).filter(model => model.name);
  }
  async function generate(key, model, text) {
    if (!key) throw new Error('Сначала укажите API-ключ Gemini в настройках.');
    let response;
    try {
      response = await fetch(endpoint(model, key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
        })
      });
    } catch (error) {
      throw new Error('Нет соединения с Gemini. Дневник продолжает работать офлайн.');
    }
    const payload = await readResponse(response);
    if (!response.ok) throw new Error(friendlyError(response.status, payload));
    const output = payload && payload.candidates && payload.candidates[0] &&
      payload.candidates[0].content && payload.candidates[0].content.parts
      ? payload.candidates[0].content.parts.map(part => part.text || '').join('\n').trim() : '';
    if (!output) throw new Error('Gemini вернул пустой ответ. Попробуйте ещё раз.');
    return output;
  }
  async function check(key, model) {
    const output = await generate(key, model, 'Верни строго JSON без пояснений: {"ok":true}');
    let parsed;
    try { parsed = JSON.parse(window.KBJU.Parser.stripMarkdownJson(output)); } catch (_) {
      throw new Error('Ответ получен, но тестовый JSON не удалось прочитать.');
    }
    if (parsed.ok !== true) throw new Error('Ключ отвечает, но тестовый ответ Gemini имеет неожиданный формат.');
    return true;
  }
  async function evaluateDay(key, model, date, day, foodRules) {
    const meals = (day.meals || []).map(meal => ({
      meal_type: meal.meal_type || meal.slot || 'snack',
      name: String(meal.name || ''),
      grams: Number(meal.grams) || 0,
      kcal: Number(meal.kcal) || 0,
      protein: Number(meal.protein) || 0,
      fat: Number(meal.fat) || 0,
      carbs: Number(meal.carbs) || 0,
      fiber: Number(meal.fiber) || 0,
      emoji: meal.emoji || null
    }));
    if (!meals.length) throw new Error('В выбранном дне пока нет блюд для оценки.');
    const prompt = [
      'Ты — спокойный и честный помощник дневника питания. Оцени объём, вероятную сытость и общий баланс только по приведённым данным.',
      'Правила питания пользователя: ' + String(foodRules || 'не указаны'),
      'Оценка сытости пользователем по шкале 1–5: ' + (day.satiety == null ? 'не указана' : day.satiety),
      'Дата: ' + date,
      'Блюда (граммы и показатели указаны за всю порцию): ' + JSON.stringify(meals),
      'Не выдумывай отсутствующие блюда или точность и не придирайся к мелким отклонениям примерно на 10 ккал.',
      'Верни ровно 3 конкретных, практичных совета: что добавить, заменить или скорректировать для улучшения белка, клетчатки, углеводов или сытости. Учитывай правила питания выше как строгие ограничения и не предлагай нелюбимые или запрещённые продукты, в частности грибы, фасоль, брокколи, сельдерей и сырой кабачок. Для клетчатки выбирай реальные источники: белокочанная капуста, морковь, свёкла, тыква, кукуруза, овсянка, гречка, цельнозерновой хлеб, сибирская клетчатка или отруби; не предлагай огурцы и помидоры как источник клетчатки.',
      'Для блюд, которым сложно подобрать очевидный пищевой эмодзи по названию, можешь дополнительно вернуть необязательное поле mealEmojis — массив объектов {"name":"точное название блюда из списка","emoji":"один подходящий эмодзи"} или объект соответствий "название блюда": "эмодзи". Добавляй соответствия только для блюд из списка и не меняй уже заданный эмодзи блюда.',
      'Верни строго JSON без Markdown и дополнительного текста по схеме: {"aiVolumeScore": число от 0 до 10, "aiVerdict": "короткий честный разбор объёма, сытости и баланса дня на русском языке в 2–3 предложениях", "aiTips": ["конкретный совет 1", "конкретный совет 2", "конкретный совет 3"], "mealEmojis": [{"name":"точное название блюда","emoji":"🍽️"}]}. Поле mealEmojis необязательное.'
    ].join('\n\n');
    const output = await generate(key, model, prompt);
    let result;
    try { result = JSON.parse(window.KBJU.Parser.stripMarkdownJson(output)); } catch (_) {
      throw new Error('Ответ Gemini не является корректным JSON. Повторите оценку.');
    }
    const score = Number(result.aiVolumeScore);
    if (!Number.isFinite(score) || score < 0 || score > 10 || !Number.isFinite(Math.round(score))) {
      throw new Error('В ответе Gemini нет корректной оценки объёма от 0 до 10.');
    }
    if (typeof result.aiVerdict !== 'string' || !result.aiVerdict.trim()) {
      throw new Error('В ответе Gemini отсутствует текст разбора дня.');
    }
    if (!Array.isArray(result.aiTips) || result.aiTips.length !== 3 ||
      result.aiTips.some(tip => typeof tip !== 'string' || !tip.trim())) {
      throw new Error('В ответе Gemini должно быть ровно три непустых совета в поле aiTips.');
    }
    let mealEmojiEntries = [];
    if (Array.isArray(result.mealEmojis)) {
      mealEmojiEntries = result.mealEmojis.map(item => ({
        name: item && typeof item.name === 'string' ? item.name.trim() : '',
        emoji: item && typeof item.emoji === 'string' ? item.emoji.trim() : ''
      }));
    } else if (result.mealEmojis && typeof result.mealEmojis === 'object') {
      mealEmojiEntries = Object.keys(result.mealEmojis).map(name => ({
        name: name.trim(),
        emoji: typeof result.mealEmojis[name] === 'string' ? result.mealEmojis[name].trim() : ''
      }));
    }
    return {
      aiVolumeScore: Math.round(score),
      aiVerdict: result.aiVerdict.trim(),
      aiTips: result.aiTips.map(tip => tip.trim()),
      mealEmojis: mealEmojiEntries.filter(item => item.name && item.emoji)
    };
  }

  window.KBJU.Gemini = { check, evaluateDay, listModels, modelName };
})();
