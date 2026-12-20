(function () {
  window.KBJU = window.KBJU || {};

  const HISTORY_KEY = 'kbju_tracker_my_foods_v1';
  let scannerStream = null;
  let scannerFrame = 0;
  let scannerVideo = null;
  let scanning = false;

  function readHistory() {
    let raw;
    try { raw = localStorage.getItem(HISTORY_KEY); } catch (error) {
      throw new Error('Не удалось прочитать локальную историю продуктов.');
    }
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      throw new Error('Локальная история продуктов повреждена. Очистите данные сайта или попробуйте позже.');
    }
  }

  function normalizeText(value) {
    return String(value || '').trim().toLocaleLowerCase('ru-RU');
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
    return {
      barcode: String(source.barcode || source.code || source._id || '').trim(),
      name: String(name).trim(),
      brand: String(source.brand || source.brands || '').trim(),
      kcal: kcal,
      protein: numberFrom(nutrients, ['proteins_100g', 'proteins_value', 'proteins']) || 0,
      fat: numberFrom(nutrients, ['fat_100g', 'fat_value', 'fat']) || 0,
      carbs: numberFrom(nutrients, ['carbohydrates_100g', 'carbohydrates_value', 'carbohydrates']) || 0,
      fiber: numberFrom(nutrients, ['fiber_100g', 'fiber_value', 'fiber']) || 0
    };
  }

  function localSearch(query) {
    const term = normalizeText(query);
    const foods = readHistory().slice().reverse();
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

  async function search(query) {
    const term = String(query || '').trim();
    const localTask = Promise.resolve().then(() => localSearch(term));
    if (!term) return { local: await localTask, remote: [], error: '' };
    const remoteTask = remoteSearch(term).then(products => ({ products, error: '' }))
      .catch(error => ({ products: [], error: error.message || 'Не удалось выполнить поиск в общей базе.' }));
    const results = await Promise.all([localTask, remoteTask]);
    return { local: results[0], remote: results[1].products, error: results[1].error };
  }

  async function findByBarcode(barcode) {
    const code = String(barcode || '').trim();
    if (!/^\d{6,20}$/.test(code)) throw new Error('Введите штрихкод из 6–20 цифр.');
    const local = readHistory().find(food => String(food.barcode || '') === code);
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

  function remember(product) {
    const normalized = {
      barcode: String(product.barcode || '').trim(),
      name: String(product.name || '').trim(),
      brand: String(product.brand || '').trim(),
      kcal: Number(product.kcal) || 0,
      protein: Number(product.protein) || 0,
      fat: Number(product.fat) || 0,
      carbs: Number(product.carbs) || 0,
      fiber: Number(product.fiber) || 0,
      lastUsed: Date.now()
    };
    const foods = readHistory();
    const index = foods.findIndex(food =>
      (normalized.barcode && String(food.barcode || '') === normalized.barcode) ||
      (!normalized.barcode && normalizeText(food.name) === normalizeText(normalized.name) &&
        normalizeText(food.brand) === normalizeText(normalized.brand))
    );
    if (index >= 0) foods.splice(index, 1);
    foods.push(normalized);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(foods.slice(-500))); } catch (error) {
      throw new Error('Продукт добавлен в дневник, но не удалось сохранить его в локальную историю.');
    }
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
    try {
      scannerStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }, audio: false
      });
      scannerVideo = video;
      video.srcObject = scannerStream;
      video.hidden = false;
      await video.play();
    } catch (error) {
      stopScanner();
      throw new Error(cameraError(error));
    }
    scanning = true;
    const scanFrame = async function () {
      if (!scanning) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length && codes[0].rawValue) {
          const value = String(codes[0].rawValue);
          stopScanner();
          onDetected(value);
          return;
        }
      } catch (error) {
        stopScanner();
        if (onError) onError(new Error('Не удалось прочитать штрихкод. Попробуйте ещё раз или введите его вручную.'));
        return;
      }
      if (scanning) scannerFrame = requestAnimationFrame(scanFrame);
    };
    scannerFrame = requestAnimationFrame(scanFrame);
  }

  function stopScanner() {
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

  window.KBJU.FoodSearch = { search, findByBarcode, remember, getHistory: readHistory, startScanner, stopScanner };
})();
