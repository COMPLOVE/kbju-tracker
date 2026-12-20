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
  async function generateParts(key, model, parts) {
    if (!key) throw new Error('Сначала укажите API-ключ Gemini в настройках.');
    let response;
    try {
      response = await fetch(endpoint(model, key), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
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
  async function generate(key, model, text) {
    return generateParts(key, model, [{ text }]);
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
  function parsePhotoResult(output) {
    let result;
    try { result = JSON.parse(window.KBJU.Parser.stripMarkdownJson(output)); } catch (_) {
      throw new Error('Gemini вернул некорректный JSON по фотографии. Попробуйте ещё раз.');
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new Error('Ответ Gemini по фотографии имеет неверный формат.');
    }
    if (result.status === 'need_clarification') {
      const questions = Array.isArray(result.questions)
        ? result.questions.filter(question => typeof question === 'string').map(question => question.trim()).filter(Boolean)
        : [];
      if (typeof result.detectedSummary !== 'string' || !result.detectedSummary.trim() ||
        questions.length < 1 || questions.length > 3) {
        throw new Error('Gemini запросил уточнение, но вернул неполное описание или неверный список вопросов.');
      }
      return {
        status: 'need_clarification',
        detectedSummary: result.detectedSummary.trim(),
        questions
      };
    }
    if (result.status !== 'ready' || !Array.isArray(result.meals) || !result.meals.length) {
      throw new Error('В ответе Gemini ожидался статус ready и хотя бы одно блюдо.');
    }
    const allowedMealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];
    const meals = result.meals.map((meal, index) => {
      const label = 'Блюдо #' + (index + 1);
      if (!meal || typeof meal !== 'object' || Array.isArray(meal)) {
        throw new Error(label + ': неверный формат в ответе Gemini.');
      }
      if (typeof meal.name !== 'string' || !meal.name.trim()) {
        throw new Error(label + ': не указано название.');
      }
      if (!allowedMealTypes.includes(meal.meal_type)) {
        throw new Error(label + ': указан неизвестный приём пищи.');
      }
      const grams = Number(meal.grams);
      if (!Number.isFinite(grams) || grams <= 0) {
        throw new Error(label + ': граммы должны быть больше 0.');
      }
      const normalized = { meal_type: meal.meal_type, name: meal.name.trim(), grams };
      ['kcal', 'protein', 'fat', 'carbs', 'fiber'].forEach(key => {
        const value = Number(meal[key]);
        if (meal[key] === undefined || meal[key] === null || !Number.isFinite(value) || value < 0) {
          throw new Error(label + ': поле «' + key + '» должно быть числом не меньше 0.');
        }
        normalized[key] = value;
      });
      normalized.emoji = typeof meal.emoji === 'string' && meal.emoji.trim()
        ? meal.emoji.trim() : '🍽️';
      return normalized;
    });
    return { status: 'ready', meals };
  }
  async function analyzeMealPhoto(key, model, photoBase64, hint, foodRules, clarification) {
    const rules = 'Правила питания пользователя: ' + String(foodRules || 'не указаны');
    let prompt;
    let parts;
    if (clarification) {
      prompt = [
        'Ты анализируешь еду с фотографии, но на этом шаге изображение повторно не передаётся.',
        'Используй только это описание увиденного: ' + String(clarification.detectedSummary || ''),
        'Исходная подсказка пользователя: ' + String(hint || 'нет'),
        'Вопросы, заданные пользователю: ' + JSON.stringify(clarification.questions || []),
        'Ответы пользователя на вопросы: ' + JSON.stringify(clarification.answers || []),
        rules,
        'Если после ответов ещё остаётся критичная неопределённость, верни need_clarification с кратким обновлённым описанием и 1–3 вопросами. Иначе рассчитай порции и нутриенты для всего блюда или нескольких блюд.',
        'КБЖУ и клетчатка должны соответствовать всей порции в граммах, а не 100 г. Не выдумывай точный вес, если его нельзя прочитать или вывести из ответов.',
        'Верни строго JSON без Markdown: {"status":"ready","meals":[{"meal_type":"breakfast","name":"название","grams":число больше 0,"kcal":число,"protein":число,"fat":число,"carbs":число,"fiber":число,"emoji":"🍽️"}]} (meal_type — одно из breakfast, lunch, dinner, snack) или {"status":"need_clarification","detectedSummary":"краткое описание","questions":["вопрос"]}.'
      ].join('\n\n');
      parts = [{ text: prompt }];
    } else {
      const image = String(photoBase64 || '').replace(/^data:image\/[^;]+;base64,/i, '');
      if (!image || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
        throw new Error('Не удалось подготовить фотографию для Gemini. Выберите фото ещё раз.');
      }
      prompt = [
        'Ты — внимательный помощник дневника питания. Определи еду на фотографии и рассчитай КБЖУ каждой порции.',
        'Если видны кухонные весы, прочитай цифры на дисплее. Учитывай тару, если пользователь указал её в подсказке; если неясно, включён ли вес тарелки, задай уточняющий вопрос, не вычитай тару наугад.',
        'Если есть критичная неопределённость, влияющая на расчёт (жарили ли на масле и сколько его, состав блюда или соуса, пустой вес тарелки, жирность творога/молока), сначала верни need_clarification с кратким detectedSummary и от 1 до 3 коротких вопросов. Не задавай вопросы о мелочах, не влияющих заметно на оценку.',
        'Подсказка пользователя: ' + String(hint || 'нет'),
        rules,
        'Если всё достаточно понятно, верни status ready. Для каждого блюда укажи тип приёма пищи breakfast, lunch, dinner или snack; если время приёма нельзя определить, используй snack. grams — масса съеденной порции, все КБЖУ и клетчатка — для этой массы, не на 100 г. Если на фото несколько отдельных продуктов, перечисли их отдельными блюдами.',
        'Не представляй оценку как абсолютно точное измерение. Если вес нельзя прочитать и нельзя разумно оценить, задай вопрос.',
        'Верни строго JSON без Markdown и дополнительного текста по одной из схем: {"status":"need_clarification","detectedSummary":"Вижу на весах 340 г: гречка и куриное филе","questions":["Вес уже без тарелки?","Курица жарилась с маслом?"]} или {"status":"ready","meals":[{"meal_type":"breakfast","name":"название","grams":число больше 0,"kcal":число,"protein":число,"fat":число,"carbs":число,"fiber":число,"emoji":"🍽️"}]} (meal_type — одно из breakfast, lunch, dinner, snack).'
      ].join('\n\n');
      parts = [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: image } }];
    }
    const output = await generateParts(key, model, parts);
    return parsePhotoResult(output);
  }
  async function estimateFoodNutrition(key, model, name, brand) {
    const productName = String(name || '').trim();
    if (!productName) throw new Error('Сначала укажите название продукта.');
    const prompt = [
      'Оцени пищевую ценность продукта на 100 г по его названию. Если это конкретный бренд, используй известные данные только если уверен; иначе дай разумную среднюю оценку для такого типа продукта. Не выдавай оценку за данные с этикетки.',
      'Название продукта: ' + productName,
      'Бренд: ' + (String(brand || '').trim() || 'не указан'),
      'Верни строго JSON без Markdown и пояснений с числовыми неотрицательными значениями: {"kcal100": число, "protein100": число, "fat100": число, "carbs100": число, "fiber100": число}. Значения относятся к 100 г продукта.'
    ].join('\n\n');
    const output = await generate(key, model, prompt);
    let result;
    try { result = JSON.parse(window.KBJU.Parser.stripMarkdownJson(output)); } catch (_) {
      throw new Error('Gemini вернул некорректный JSON с пищевой ценностью.');
    }
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new Error('Ответ Gemini по продукту имеет неверный формат.');
    }
    const nutrition = {};
    ['kcal100', 'protein100', 'fat100', 'carbs100', 'fiber100'].forEach(field => {
      const value = Number(result[field]);
      if (result[field] === undefined || result[field] === null || !Number.isFinite(value) || value < 0) {
        throw new Error('Gemini не вернул корректное значение «' + field + '» на 100 г.');
      }
      nutrition[field] = Math.round(value * 10) / 10;
    });
    if (nutrition.protein100 > 100 || nutrition.fat100 > 100 ||
      nutrition.carbs100 > 100 || nutrition.fiber100 > 100 || nutrition.kcal100 > 1000) {
      throw new Error('Оценка Gemini выглядит неправдоподобно. Проверьте название продукта.');
    }
    return nutrition;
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

  window.KBJU.Gemini = { check, evaluateDay, analyzeMealPhoto, estimateFoodNutrition, listModels, modelName };
})();
