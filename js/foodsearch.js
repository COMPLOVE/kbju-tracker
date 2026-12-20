(function () {
  window.KBJU = window.KBJU || {};

  const LEGACY_HISTORY_KEY = 'kbju_tracker_my_foods_v1';
  const BUILTIN_FOODS = [
    ['Гречка, сухая', 343, 13.3, 3.4, 71.5, 10],
    ['Гречка, варёная', 110, 4.2, 1.1, 21.3, 2.7],
    ['Рис белый, сухой', 344, 6.7, 0.7, 78.9, 1.3],
    ['Рис белый, варёный', 130, 2.7, 0.3, 28.2, 0.4],
    ['Овсяные хлопья, сухие', 366, 12.3, 6.1, 59.5, 8],
    ['Куриное филе, сырое', 113, 23.6, 1.9, 0, 0, 'курица куриную грудку куриная грудка'],
    ['Куриное бедро без кожи, сырое', 185, 19.7, 11, 0, 0, 'курица'],
    ['Яйцо куриное', 157, 12.7, 11.5, 0.7, 0, 'яйца'],
    ['Яичный белок', 52, 11, 0.2, 0.7, 0],
    ['Творог 0%', 72, 16, 0, 1.3, 0, 'творожок обезжиренный'],
    ['Творог 5%', 121, 17.2, 5, 1.8, 0, 'творожок'],
    ['Творог 9%', 159, 16.7, 9, 2, 0, 'творожок'],
    ['Молоко 2,5%', 52, 2.8, 2.5, 4.7, 0],
    ['Кефир 2,5%', 53, 3, 2.5, 4, 0],
    ['Сметана 15%', 162, 2.6, 15, 3.6, 0],
    ['Сыр российский', 363, 24.1, 29.5, 0.3, 0],
    ['Картофель сырой', 77, 2, 0.1, 17, 2.2],
    ['Капуста белокочанная', 27, 1.8, 0.1, 4.7, 2.5],
    ['Морковь', 41, 0.9, 0.2, 9.6, 2.8],
    ['Свёкла', 43, 1.6, 0.2, 9.6, 2.8],
    ['Тыква', 26, 1, 0.1, 6.5, 0.5],
    ['Кабачок', 17, 1.2, 0.3, 3.1, 1],
    ['Кукуруза варёная', 96, 3.4, 1.5, 21, 2.4],
    ['Зелёный горошек', 81, 5.4, 0.4, 14.5, 5.1],
    ['Яблоко', 52, 0.3, 0.2, 13.8, 2.4],
    ['Банан', 89, 1.1, 0.3, 22.8, 2.6],
    ['Груша', 57, 0.4, 0.1, 15.2, 3.1],
    ['Хлеб цельнозерновой', 247, 13, 4.2, 41, 7],
    ['Батон нарезной', 265, 8.4, 3.2, 50.5, 2.7],
    ['Тофу', 76, 8.1, 4.8, 1.9, 0.3],
    ['Кетчуп', 112, 1.3, 0.2, 25.8, 1.2],
    ['Майонез лёгкий', 260, 1, 25, 6, 0],
    ['Макароны из твёрдых сортов, сухие', 371, 13, 1.5, 74, 3.2],
    ['Макароны варёные', 158, 5.8, 0.9, 30.9, 1.8],
    ['Помидор', 18, 0.9, 0.2, 3.9, 1.2],
    ['Огурец', 15, 0.7, 0.1, 3.6, 0.5],
    ['Лосось', 208, 20.4, 13.4, 0, 0],
    ['Тунец консервированный в собственном соку', 116, 25.5, 0.8, 0, 0],
    ['Говядина постная, сырая', 158, 21, 8, 0, 0],
    ['Свинина постная, сырая', 242, 27, 14, 0, 0],
    ['Филе индейки, сырое', 114, 23.7, 1.5, 0, 0],
    ['Йогурт натуральный 2%', 60, 4.3, 2, 6.2, 0],
    ['Пшено сухое', 378, 11, 4.2, 73, 8.5],
    ['Перловая крупа сухая', 352, 9.3, 1.1, 73.7, 7.8],
    ['Чечевица варёная', 116, 9, 0.4, 20.1, 7.9],
    ['Апельсин', 47, 0.9, 0.1, 11.8, 2.4],
    ['Творожный сыр', 342, 6, 34, 4, 0]
  ].map((row, index) => {
    const food = canonicalFood({
      id: 'builtin_ru_' + index,
      name: row[0],
      kcal100: row[1],
      protein100: row[2],
      fat100: row[3],
      carbs100: row[4],
      fiber100: row[5]
    });
    food.searchTerms = row[6] || '';
    return food;
  });
  let scannerStream = null;
  let scannerFrame = 0;
  let scannerVideo = null;
  let scanning = false;
  let scannerGeneration = 0;

  function normalizeText(value) {
    return String(value || '').trim().toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
  }

  function stableId(name, brand) {
    const text = normalizeText(name) + '|' + normalizeText(brand);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'food_' + (hash >>> 0).toString(36);
  }

  function timestamp(value) {
    const parsed = typeof value === 'number' ? value : Date.parse(value || '');
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function canonicalFood(product) {
    const source = product || {};
    const barcode = String(source.barcode || '').trim();
    const name = String(source.name || '').trim();
    const brand = String(source.brand || '').trim();
    return {
      id: String(source.id || (barcode ? 'barcode_' + barcode : stableId(name, brand))),
      barcode,
      name,
      brand,
      kcal100: Number(source.kcal100 !== undefined ? source.kcal100 : source.kcal) || 0,
      protein100: Number(source.protein100 !== undefined ? source.protein100 : source.protein) || 0,
      fat100: Number(source.fat100 !== undefined ? source.fat100 : source.fat) || 0,
      carbs100: Number(source.carbs100 !== undefined ? source.carbs100 : source.carbs) || 0,
      fiber100: Number(source.fiber100 !== undefined ? source.fiber100 : source.fiber) || 0,
      isFavorite: source.isFavorite === true,
      useCount: Math.max(0, Math.floor(Number(source.useCount) || 0)),
      lastUsedAt: timestamp(source.lastUsedAt !== undefined ? source.lastUsedAt : source.lastUsed)
    };
  }

  function matchingIndex(foods, product) {
    const barcode = String(product.barcode || '').trim();
    if (barcode) {
      const byBarcode = foods.findIndex(food => String(food.barcode || '') === barcode);
      if (byBarcode >= 0) return byBarcode;
    }
    const id = String(product.foodId || product.id || '');
    if (id) {
      const byId = foods.findIndex(food => String(food.id || '') === id);
      if (byId >= 0) return byId;
    }
    const name = normalizeText(product.name);
    const brand = normalizeText(product.brand);
    return foods.findIndex(food => normalizeText(food.name) === name && normalizeText(food.brand) === brand);
  }

  function mergeFood(foods, product) {
    const incoming = canonicalFood(product);
    if (!incoming.name) return;
    const index = matchingIndex(foods, incoming);
    if (index < 0) {
      foods.push(incoming);
      return;
    }
    const current = foods[index];
    foods[index] = Object.assign({}, current, incoming, {
      id: current.id || incoming.id,
      isFavorite: current.isFavorite || incoming.isFavorite,
      useCount: Math.max(current.useCount, incoming.useCount),
      lastUsedAt: Math.max(current.lastUsedAt, incoming.lastUsedAt)
    });
  }

  function ensure(data) {
    const hadMyFoods = Object.prototype.hasOwnProperty.call(data, 'myFoods');
    const hadCustomFoods = Object.prototype.hasOwnProperty.call(data, 'customFoods');
    const rawFoods = Array.isArray(data.myFoods) ? data.myFoods
      : Array.isArray(data.customFoods) ? data.customFoods
        : data.myFoods && typeof data.myFoods === 'object' ? Object.keys(data.myFoods).map(id =>
          Object.assign({ id }, data.myFoods[id] || {}))
          : data.customFoods && typeof data.customFoods === 'object' ? Object.keys(data.customFoods).map(id =>
            Object.assign({ id }, data.customFoods[id] || {})) : [];
    const previous = JSON.stringify(data.myFoods || []);
    const foods = [];
    rawFoods.forEach(food => mergeFood(foods, food));
    let legacyRaw;
    try { legacyRaw = localStorage.getItem(LEGACY_HISTORY_KEY); } catch (error) {
      throw new Error('Не удалось прочитать локальную историю продуктов.');
    }
    if (legacyRaw) {
      let legacyFoods;
      try { legacyFoods = JSON.parse(legacyRaw); } catch (error) {
        throw new Error('Старая локальная история продуктов повреждена и не была перенесена.');
      }
      if (!Array.isArray(legacyFoods)) throw new Error('Старая локальная история продуктов имеет неверный формат.');
      legacyFoods.forEach(food => mergeFood(foods, food));
    }
    data.myFoods = foods;
    if (Object.prototype.hasOwnProperty.call(data, 'customFoods')) delete data.customFoods;
    const changed = !hadMyFoods || hadCustomFoods || JSON.stringify(foods) !== previous || Boolean(legacyRaw);
    if (changed) {
      window.KBJU.Storage.save(data);
      if (legacyRaw) {
        try { localStorage.removeItem(LEGACY_HISTORY_KEY); } catch (error) {
          throw new Error('Продукты перенесены в архив, но старая локальная копия не удалена.');
        }
      }
    }
    return changed;
  }

  function numberFrom(nutrients, keys) {
    for (let i = 0; i < keys.length; i++) {
      const value = nutrients[keys[i]];
      if (value !== null && value !== undefined && value !== '') {
        const number = Number(value);
        if (Number.isFinite(number) && number >= 0) return number;
      }
    }
    return null;
  }

  function normalizeProduct(product) {
    const source = product || {};
    const nutrients = source.nutriments || {};
    let kcal = numberFrom(nutrients, ['energy-kcal_100g', 'energy-kcal_value', 'energy-kcal']);
    if (kcal === null) {
      const kj = numberFrom(nutrients, ['energy-kj_100g', 'energy-kj_value', 'energy-kj']);
      kcal = kj === null ? 0 : kj / 4.184;
    }
    const name = source.name || source.product_name_ru || source.product_name || source.product_name_en || '';
    return canonicalFood({
      barcode: String(source.barcode || source.code || source._id || '').trim(),
      name: String(name).trim(),
      brand: String(source.brand || source.brands || '').trim(),
      kcal100: kcal,
      protein100: numberFrom(nutrients, ['proteins_100g', 'proteins_value', 'proteins']) || 0,
      fat100: numberFrom(nutrients, ['fat_100g', 'fat_value', 'fat']) || 0,
      carbs100: numberFrom(nutrients, ['carbohydrates_100g', 'carbohydrates_value', 'carbohydrates']) || 0,
      fiber100: numberFrom(nutrients, ['fiber_100g', 'fiber_value', 'fiber']) || 0
    });
  }

  function list(data, filter) {
    ensure(data);
    const foods = data.myFoods;
    const sorted = foods.slice();
    if (filter === 'favorites') {
      return sorted.filter(food => food.isFavorite).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
    }
    if (filter === 'frequent') {
      return sorted.sort((a, b) => b.useCount - a.useCount || b.lastUsedAt - a.lastUsedAt).slice(0, 20);
    }
    return sorted.sort((a, b) => b.lastUsedAt - a.lastUsedAt).slice(0, filter === 'recent' ? 20 : 500);
  }

  function localSearch(query, data) {
    const term = normalizeText(query);
    ensure(data);
    const foods = data.myFoods.slice().sort((a, b) => b.lastUsedAt - a.lastUsedAt);
    if (!term) return foods.slice(0, 15);
    const matches = food => matchesQuery(term, [
      food.name, food.brand, food.barcode, food.searchTerms
    ].join(' '));
    const localMatches = foods.filter(matches);
    const localNames = new Set(localMatches.map(food => normalizeText(food.name)));
    const builtinMatches = BUILTIN_FOODS.filter(food =>
      matches(food) && !localNames.has(normalizeText(food.name))
    );
    return localMatches.concat(builtinMatches).slice(0, 30);
  }

  function searchTokens(value) {
    return normalizeText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean)
      .map(token => token.replace(/(иями|ями|ами|ого|его|ыми|ими|ый|ий|ая|яя|ое|ее|ые|ие|ую|юю|ом|ем|ам|ям|ах|ях|ов|ев|ей|а|я|ы|и|е|у|ю)$/u, ''))
      .filter(token => token.length > 1);
  }

  function matchesQuery(query, text) {
    const term = normalizeText(query);
    const normalizedText = normalizeText(text);
    if (!term) return false;
    if (normalizedText.includes(term)) return true;
    const queryWords = searchTokens(term);
    const textWords = searchTokens(normalizedText);
    return queryWords.length > 0 && queryWords.every(word =>
      textWords.some(candidate => candidate.startsWith(word) || word.startsWith(candidate))
    );
  }

  function dedupeProducts(products) {
    const unique = [];
    const identities = new Set();
    products.forEach(product => {
      const barcode = String(product.barcode || '').trim();
      const identity = barcode ? 'barcode:' + barcode : 'name:' + normalizeText(product.name);
      if (!product.name || identities.has(identity)) return;
      identities.add(identity);
      unique.push(product);
    });
    return unique;
  }

  async function remoteSearchHost(query, host) {
    const url = 'https://ru.openfoodfacts.org/cgi/search.pl?search_terms=' +
      encodeURIComponent(query) + '&search_simple=1&action=process&json=1&page_size=15';
    const requestUrl = url.replace('ru.openfoodfacts.org', host);
    let response;
    try { response = await fetch(requestUrl); } catch (error) {
      throw new Error('Нет соединения с ' + host + '.');
    }
    if (!response.ok) throw new Error(host + ' временно недоступен (' + response.status + ').');
    let payload;
    try { payload = await response.json(); } catch (error) {
      throw new Error(host + ' вернул некорректный ответ.');
    }
    return (Array.isArray(payload.products) ? payload.products : [])
      .map(normalizeProduct).filter(product => product.name);
  }

  async function remoteSearch(query) {
    let russianProducts = [];
    let russianError = null;
    try {
      russianProducts = await remoteSearchHost(query, 'ru.openfoodfacts.org');
    } catch (error) {
      russianError = error;
    }
    if (russianProducts.length >= 5) return { products: dedupeProducts(russianProducts), error: '' };
    try {
      const worldProducts = await remoteSearchHost(query, 'world.openfoodfacts.org');
      return {
        products: dedupeProducts(russianProducts.concat(worldProducts)),
        error: ''
      };
    } catch (error) {
      if (russianProducts.length) {
        return {
          products: dedupeProducts(russianProducts),
          error: 'Международная база не ответила; показаны результаты российской базы.'
        };
      }
      if (russianError) {
        throw new Error('Не удалось подключиться к базам Open Food Facts. Локальная история и мини-база доступны офлайн.');
      }
      throw new Error(error.message || 'Общая база продуктов временно недоступна.');
    }
  }

  async function search(query, data) {
    const term = String(query || '').trim();
    const localTask = Promise.resolve().then(() => localSearch(term, data));
    if (!term) return { local: await localTask, remote: [], error: '' };
    const remoteTask = remoteSearch(term).catch(error => ({
      products: [], error: error.message || 'Не удалось выполнить поиск в общей базе.'
    }));
    const results = await Promise.all([localTask, remoteTask]);
    const remoteProducts = dedupeProducts(results[1].products).filter(product =>
      !results[0].some(local => normalizeText(local.name) === normalizeText(product.name) ||
        (local.barcode && local.barcode === product.barcode))
    );
    return { local: results[0], remote: remoteProducts, error: results[1].error };
  }

  async function fetchBarcodeProduct(host, code) {
    let response;
    try {
      response = await fetch('https://' + host + '/api/v0/product/' + encodeURIComponent(code) + '.json');
    } catch (error) {
      throw new Error('Нет соединения с ' + host + '.');
    }
    if (!response.ok) throw new Error(host + ' временно недоступен (' + response.status + ').');
    let payload;
    try { payload = await response.json(); } catch (error) {
      throw new Error(host + ' вернул некорректный ответ.');
    }
    if (!payload || payload.status !== 1 || !payload.product) return null;
    const product = normalizeProduct(Object.assign({}, payload.product, { code }));
    return product.name ? product : null;
  }

  async function findByBarcode(barcode, data) {
    const code = String(barcode || '').trim();
    if (!/^\d{6,20}$/.test(code)) throw new Error('Введите штрихкод из 6–20 цифр.');
    ensure(data);
    const local = data.myFoods.find(food => String(food.barcode || '') === code);
    if (local) return { product: local, notFound: false };
    const errors = [];
    for (const host of ['ru.openfoodfacts.org', 'world.openfoodfacts.org']) {
      try {
        const product = await fetchBarcodeProduct(host, code);
        if (product) return { product, notFound: false };
      } catch (error) {
        errors.push(error.message);
      }
    }
    if (errors.length) throw new Error(errors.join(' ') + ' Можно ввести продукт вручную.');
    return { product: null, notFound: true };
  }

  function remember(product, data) {
    ensure(data);
    const foods = data.myFoods;
    const incoming = canonicalFood(product);
    const index = matchingIndex(foods, incoming);
    const existing = index >= 0 ? foods[index] : null;
    const record = Object.assign({}, existing || {}, incoming, {
      id: existing ? existing.id : incoming.id,
      isFavorite: existing ? existing.isFavorite : incoming.isFavorite,
      useCount: (existing ? existing.useCount : 0) + 1,
      lastUsedAt: Date.now()
    });
    if (existing) foods[index] = record;
    else foods.push(record);
    data.myFoods = foods;
    return record;
  }

  function foodFromMeal(meal) {
    const portion = Number(meal.grams) > 0 ? 100 / Number(meal.grams) : 0;
    return canonicalFood({
      id: meal.foodId,
      barcode: meal.barcode,
      name: meal.name,
      brand: meal.brand,
      kcal100: (Number(meal.kcal) || 0) * portion,
      protein100: (Number(meal.protein) || 0) * portion,
      fat100: (Number(meal.fat) || 0) * portion,
      carbs100: (Number(meal.carbs) || 0) * portion,
      fiber100: (Number(meal.fiber) || 0) * portion
    });
  }

  function isFavorite(data, product) {
    ensure(data);
    const foods = data.myFoods;
    const index = matchingIndex(foods, product);
    return index >= 0 && foods[index].isFavorite;
  }

  function toggleFavorite(product, data, fromMeal) {
    const incoming = fromMeal ? foodFromMeal(product) : canonicalFood(product);
    ensure(data);
    const foods = data.myFoods;
    const index = matchingIndex(foods, incoming);
    const existing = index >= 0 ? foods[index] : null;
    const isFavorite = existing ? !existing.isFavorite : true;
    const record = Object.assign({}, existing || {}, incoming, {
      id: existing ? existing.id : incoming.id,
      isFavorite,
      useCount: existing ? existing.useCount + (fromMeal && isFavorite ? 1 : 0) : (fromMeal ? 1 : incoming.useCount),
      lastUsedAt: Date.now()
    });
    if (existing) foods[index] = record;
    else foods.push(record);
    data.myFoods = foods;
    return record.isFavorite;
  }

  function cameraError(error) {
    if (error && error.name === 'NotAllowedError') return 'Нет доступа к камере. Разрешите её использование в настройках браузера.';
    if (error && error.name === 'NotFoundError') return 'Камера не найдена на этом устройстве.';
    if (error && (error.name === 'SecurityError' || error.name === 'NotSupportedError')) {
      return 'Сканер камеры работает на HTTPS или localhost. Введите штрихкод вручную.';
    }
    return 'Не удалось запустить камеру. Проверьте разрешение и попробуйте ввести штрихкод вручную.';
  }

  async function startScanner(video, onDetected, onError) {
    stopScanner();
    const generation = ++scannerGeneration;
    if (typeof window.BarcodeDetector !== 'function') {
      throw new Error('В этом браузере нет встроенного сканера. Введите штрихкод вручную.');
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Камера недоступна. Откройте приложение по HTTPS или введите штрихкод вручную.');
    }
    if (!window.isSecureContext) {
      throw new Error('Камера доступна только по HTTPS или на localhost. Введите штрихкод вручную.');
    }
    let detector;
    try { detector = new window.BarcodeDetector(); } catch (error) {
      throw new Error('Не удалось включить сканер. Введите штрихкод вручную.');
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, audio: false
      });
      if (generation !== scannerGeneration) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      scannerStream = stream;
      scannerVideo = video;
      video.srcObject = scannerStream;
      video.hidden = false;
      await video.play();
    } catch (error) {
      if (generation !== scannerGeneration) return;
      stopScanner();
      throw new Error(cameraError(error));
    }
    if (generation !== scannerGeneration) return;
    scanning = true;
    const scanFrame = async function () {
      if (!scanning || generation !== scannerGeneration) return;
      try {
        const codes = await detector.detect(video);
        if (!scanning || generation !== scannerGeneration) return;
        if (codes.length && codes[0].rawValue) {
          const value = String(codes[0].rawValue);
          stopScanner();
          onDetected(value);
          return;
        }
      } catch (error) {
        if (generation !== scannerGeneration) return;
        stopScanner();
        if (onError) onError(new Error('Не удалось прочитать штрихкод. Попробуйте ещё раз или введите его вручную.'));
        return;
      }
      if (scanning && generation === scannerGeneration) scannerFrame = requestAnimationFrame(scanFrame);
    };
    scannerFrame = requestAnimationFrame(scanFrame);
  }

  function stopScanner() {
    scannerGeneration++;
    scanning = false;
    if (scannerFrame) cancelAnimationFrame(scannerFrame);
    scannerFrame = 0;
    if (scannerStream) scannerStream.getTracks().forEach(track => track.stop());
    scannerStream = null;
    if (scannerVideo) {
      scannerVideo.srcObject = null;
      scannerVideo.hidden = true;
    }
    scannerVideo = null;
  }

  window.KBJU.FoodSearch = {
    ensure, list, search, findByBarcode, remember, isFavorite, toggleFavorite, startScanner, stopScanner
  };
})();
