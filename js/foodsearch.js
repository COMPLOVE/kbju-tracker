(function () {
  window.KBJU = window.KBJU || {};

  const LEGACY_HISTORY_KEY = 'kbju_tracker_my_foods_v1';
  let scannerStream = null;
  let scannerFrame = 0;
  let scannerVideo = null;
  let scanning = false;
  let scannerGeneration = 0;

  function normalizeText(value) {
    return String(value || '').trim().toLocaleLowerCase('ru-RU');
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
    return foods.filter(food =>
      normalizeText(food.name).includes(term) ||
      normalizeText(food.brand).includes(term) ||
      String(food.barcode || '').includes(term)
    ).slice(0, 15);
  }

  async function remoteSearch(query) {
    const url = 'https://ru.openfoodfacts.org/cgi/search.pl?search_terms=' +
      encodeURIComponent(query) + '&search_simple=1&action=process&json=1&page_size=15';
    let response;
    try { response = await fetch(url); } catch (error) {
      throw new Error('Нет соединения с Open Food Facts. Локальная история продуктов доступна офлайн.');
    }
    if (!response.ok) throw new Error('Общая база продуктов временно недоступна (' + response.status + ').');
    let payload;
    try { payload = await response.json(); } catch (error) {
      throw new Error('Общая база продуктов вернула некорректный ответ.');
    }
    return (Array.isArray(payload.products) ? payload.products : [])
      .map(normalizeProduct).filter(product => product.name);
  }

  async function search(query, data) {
    const term = String(query || '').trim();
    const localTask = Promise.resolve().then(() => localSearch(term, data));
    if (!term) return { local: await localTask, remote: [], error: '' };
    const remoteTask = remoteSearch(term).then(products => ({ products, error: '' }))
      .catch(error => ({ products: [], error: error.message || 'Не удалось выполнить поиск в общей базе.' }));
    const results = await Promise.all([localTask, remoteTask]);
    return { local: results[0], remote: results[1].products, error: results[1].error };
  }

  async function findByBarcode(barcode, data) {
    const code = String(barcode || '').trim();
    if (!/^\d{6,20}$/.test(code)) throw new Error('Введите штрихкод из 6–20 цифр.');
    ensure(data);
    const local = data.myFoods.find(food => String(food.barcode || '') === code);
    if (local) return { product: local, notFound: false };
    let response;
    try {
      response = await fetch('https://world.openfoodfacts.org/api/v0/product/' + encodeURIComponent(code) + '.json');
    } catch (error) {
      throw new Error('Нет соединения с базой Open Food Facts. Можно ввести продукт вручную.');
    }
    if (!response.ok) throw new Error('Не удалось связаться с базой Open Food Facts (' + response.status + ').');
    let payload;
    try { payload = await response.json(); } catch (error) {
      throw new Error('База штрихкодов вернула некорректный ответ.');
    }
    if (!payload || payload.status !== 1 || !payload.product) return { product: null, notFound: true };
    const product = normalizeProduct(Object.assign({}, payload.product, { code }));
    if (!product.name) return { product: null, notFound: true };
    return { product, notFound: false };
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
