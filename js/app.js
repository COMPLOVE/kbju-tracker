(function () {
  window.KBJU = window.KBJU || {};
  const Storage = window.KBJU.Storage;
  var data = Storage.load();
  window.KBJU.selectedDate = Storage.dateKeyLocal();
  var tab = 'day';
  var calendarDate = new Date();
  var heatmapYear = calendarDate.getFullYear();
  var simulationItems = [];
  var recapPeriod = 'week';
  var recapAnchor = new Date();
  var weightEditingId = null;
  var foodStoreWarning = '';
  var photoRecognition = null;
  var syncStatus = localStorage.getItem('kbju_tracker_sync_status') || 'Синхронизация ещё не выполнялась.';
  var geminiStatus = localStorage.getItem('kbju_gemini_status') || '';
  const slots = [
    { id: 'breakfast', name: 'Завтрак' }, { id: 'lunch', name: 'Обед' },
    { id: 'dinner', name: 'Ужин' }, { id: 'snack', name: 'Перекус' }
  ];

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function num(value) { return String(Math.round((Number(value) || 0) * 10) / 10).replace('.', ','); }
  function pct(value, target) { return target ? Math.round((Number(value) || 0) / target * 100) : 0; }
  function todayKey() { return Storage.dateKeyLocal(); }

  function getMealEmoji(mealOrName) {
    const meal = mealOrName && typeof mealOrName === 'object' ? mealOrName : null;
    if (meal && typeof meal.emoji === 'string' && meal.emoji.trim()) return meal.emoji.trim();
    const name = String(meal ? meal.name || '' : mealOrName || '').toLocaleLowerCase('ru-RU');
    if (/куриц|индейк/.test(name)) return '🍗';
    if (/протеин|изолят/.test(name)) return '🥤';
    if (/яйц|омлет|белок/.test(name)) return '🥚';
    if (/творог|сыр|йогурт|коктейл/.test(name)) return /сыр/.test(name) ? '🧀' : '🥛';
    if (/гречк|рис|овсян|каш/.test(name)) return '🥣';
    if (/хлеб|батон|булоч|тост/.test(name)) return '🍞';
    if (/блин/.test(name)) return '🥞';
    if (/рыб|лосос|тунц/.test(name)) return '🐟';
    if (/мяс|говяд|котлет/.test(name)) return '🥩';
    if (/картоф/.test(name)) return '🥔';
    if (/макарон|паст/.test(name)) return '🍝';
    if (/ябло/.test(name)) return '🍎';
    if (/банан/.test(name)) return '🍌';
    if (/груш/.test(name)) return '🍐';
    if (/ягод|черник|малин|клубник|голубик/.test(name)) return '🫐';
    if (/огур/.test(name)) return '🥒';
    if (/помид|томат/.test(name)) return '🍅';
    if (/морков|тыкв/.test(name)) return /тыкв/.test(name) ? '🎃' : '🥕';
    if (/салат|капуст|кабач/.test(name)) return '🥗';
    if (/орех|семеч/.test(name)) return '🥜';
    if (/чай|кофе/.test(name)) return '☕';
    if (/шоколад/.test(name)) return '🍫';
    if (/торт|печен|конфет/.test(name)) return '🍰';
    if (/кукуруз/.test(name)) return '🌽';
    if (/горош/.test(name)) return '🫛';
    if (/тофу/.test(name)) return '🧊';
    if (/соус|кетчуп|майонез/.test(name)) return '🥫';
    return '🍽️';
  }

  function render() {
    try {
      window.KBJU.FoodSearch.ensure(data);
      foodStoreWarning = '';
    } catch (error) {
      console.error('Не удалось подготовить «Мои продукты»:', error);
      if (foodStoreWarning !== error.message) {
        foodStoreWarning = error.message;
        setTimeout(() => showToast(error.message || 'Не удалось подготовить «Мои продукты».'), 0);
      }
    }
    if (window.KBJU.Quests.update(data, data.settings.goals, window.KBJU.selectedDate)) Storage.save(data);
    const day = Storage.ensureDay(data, window.KBJU.selectedDate);
    document.getElementById('app').innerHTML = `
      <header class="topbar">
        <div class="brand"><span class="brand-mark">К</span><strong>КБЖУ-Трекер</strong></div>
        <nav class="desktop-nav" aria-label="Основная навигация">
          ${navButton('day', 'День')}${navButton('calendar', 'Календарь')}${navButton('recaps', 'Рекапы')}
          ${navButton('weight', 'Вес')}${navButton('settings', 'Настройки')}
        </nav>
        <div class="header-tools">
          ${data.settings.githubToken ? '<button class="icon-btn quick-sync" id="quickSync" title="Синхронизировать с GitHub Gist">↻</button>' : ''}
          <div class="date-switcher">
            <button class="icon-btn" id="prevDate" title="Предыдущий день">‹</button>
            <input id="datePicker" type="date" value="${esc(window.KBJU.selectedDate)}" aria-label="Дата">
            <button class="icon-btn" id="nextDate" title="Следующий день">›</button>
            <button class="today-btn" id="todayDate">Сегодня</button>
          </div>
        </div>
      </header>
      <main>${tab === 'day' ? renderDay(day) : tab === 'calendar' ? renderCalendar() :
        tab === 'recaps' ? renderRecaps() : tab === 'weight' ? window.KBJU.Weight.render(data, weightEditingId) :
          tab === 'settings' ? renderSettingsContent() : renderPlaceholder(tab)}</main>
      <nav class="bottom-nav" aria-label="Основная навигация">
        ${navButton('day', 'День', '⌂')}${navButton('calendar', 'Календарь', '▦')}
        ${navButton('recaps', 'Рекапы', '◎')}${navButton('weight', 'Вес', '⚖')}
        ${navButton('settings', 'Настройки', '⚙')}
      </nav>`;
    bindCommon();
    if (tab === 'day') bindDay();
    if (tab === 'calendar') bindCalendar();
    if (tab === 'recaps') bindRecaps();
    if (tab === 'weight') bindWeight();
    if (tab === 'settings') bindSettings();
  }

  function navButton(id, name, icon) {
    return `<button class="nav-btn ${tab === id ? 'active' : ''}" data-tab="${id}">${icon ? `<span>${icon}</span>` : ''}<b>${name}</b></button>`;
  }

  function renderSettingsContent() {
    const g = data.settings.goals;
    return `<section class="settings-grid">
      <div class="card goals-card"><h2>Цели и пороги</h2>
        <form id="goalsForm" class="goals-form">
          ${goalField('kcalMin', 'Калории: минимум', g.kcalMin)}
          ${goalField('kcalMax', 'Калории: максимум', g.kcalMax)}
          ${goalField('proteinMin', 'Белок: 25 баллов от', g.proteinMin)}
          ${goalField('proteinBarTarget', 'Полоска белка: цель', g.proteinBarTarget)}
          ${goalField('fatMin', 'Жиры: минимум коридора', g.fatMin)}
          ${goalField('fatMax', 'Жиры: максимум коридора', g.fatMax)}
          ${goalField('carbsMax', 'Углеводы: потолок', g.carbsMax)}
          ${goalField('fiberMin', 'Клетчатка: минимум', g.fiberMin)}
          ${goalField('antiSlumpKcal', 'Порог анти-спада ккал', g.antiSlumpKcal)}
          <div class="modal-actions wide-field"><button class="btn primary" type="submit">Сохранить цели</button></div>
        </form>
      </div>
      <div class="card"><h2>Поведение дневника</h2><label class="toggle-row"><span>Показывать блок Анти-срыв (от ${g.antiSlumpKcal} ккал)</span><input id="antiSlumpToggle" type="checkbox" ${data.settings.showAntiSlump !== false ? 'checked' : ''}></label></div>
      <div class="card"><h2>Резервная копия</h2><div class="backup-actions"><button class="btn" id="downloadArchive">Скачать копию архива (.json)</button><button class="btn" id="importArchive">Импортировать архив (.json)</button><input id="archiveFile" type="file" accept=".json,application/json" hidden></div></div>
      <div class="card"><h2>Правила питания</h2><textarea id="foodRules" rows="5">${esc(data.settings.foodRules || '')}</textarea></div>
      ${renderSyncSettings()}
      ${renderGeminiSettings()}
    </section>`;
  }
  function goalField(key, label, value) { return `<label><span>${label}</span><input type="number" name="${key}" min="0" step="0.1" value="${value}"></label>`; }

  function renderSyncSettings() {
    return `<div class="card sync-card"><h2>Синхронизация GitHub Gist</h2>
      <p class="sync-warning">Токен хранится только локально на этом устройстве. Не передавайте его другим людям.</p>
      <label class="sync-label"><span>Токен GitHub</span><div class="token-row"><input id="githubToken" type="password" autocomplete="off" value="${esc(data.settings.githubToken || '')}" placeholder="ghp_…"><button class="btn" type="button" id="toggleToken">Показать</button></div></label>
      <label class="sync-label"><span>Gist ID (необязательно)</span><input id="githubGistId" value="${esc(data.settings.githubGistId || '')}" placeholder="Создастся при первой отправке"></label>
      <div class="sync-actions"><button class="btn" id="saveSync">Сохранить токен</button><button class="btn" id="pushSync">Отправить в облако (Push)</button><button class="btn" id="pullSync">Загрузить из облака (Pull)</button><button class="btn primary" id="smartSync">Умная синхронизация</button></div>
      <p id="syncStatus" class="sync-status">${esc(syncStatus)}</p>
    </div>`;
  }

  function renderGeminiSettings() {
    return `<div class="card gemini-settings-card"><h2>Gemini API (оценка объёма и разбор дня)</h2>
      <p class="sync-warning">Ключ хранится только локально на этом устройстве и не включается в экспорт или облачную копию.</p>
      <label class="sync-label"><span>API-ключ Gemini</span><div class="token-row"><input id="geminiApiKey" type="password" autocomplete="off" value="${esc(data.settings.geminiApiKey || '')}" placeholder="Вставьте API-ключ"><button class="btn" type="button" id="toggleGeminiKey">Показать</button></div></label>
      <label class="sync-label"><span>Модель</span><div class="model-picker-row">
        <input id="geminiModel" value="${esc(data.settings.geminiModel || 'gemini-2.5-flash')}" placeholder="gemini-2.5-flash">
        <button class="btn" type="button" id="loadGeminiModels">Загрузить список доступных моделей</button>
      </div>
      <select id="geminiModelSelect" aria-label="Доступные модели Gemini" hidden></select>
      </label>
      <p id="geminiModelStatus" class="sync-status" aria-live="polite"></p>
      <div class="sync-actions"><button class="btn" id="saveGemini">Сохранить настройки Gemini</button><button class="btn primary" id="checkGemini">Проверить ключ</button></div>
      <p id="geminiSettingsStatus" class="sync-status">${esc(geminiStatus)}</p>
    </div>`;
  }

  function bindSettings() {
    document.getElementById('antiSlumpToggle').addEventListener('change', event => {
      data.settings.showAntiSlump = event.target.checked; Storage.save(data);
    });
    document.getElementById('goalsForm').addEventListener('submit', event => {
      event.preventDefault();
      const fd = new FormData(event.currentTarget);
      Object.keys(data.settings.goals).forEach(key => { data.settings.goals[key] = Number(fd.get(key)); });
      Storage.save(data); showToast('Цели сохранены');
    });
    document.getElementById('foodRules').addEventListener('input', event => { data.settings.foodRules = event.target.value; Storage.save(data); });
    bindSyncSettings();
    bindGeminiSettings();
    document.getElementById('downloadArchive').addEventListener('click', () => Storage.downloadArchive(data));
    document.getElementById('importArchive').addEventListener('click', () => document.getElementById('archiveFile').click());
    document.getElementById('archiveFile').addEventListener('change', event => {
      const file = event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = Storage.mergeDefaults(JSON.parse(String(reader.result)));
          parsed.settings.githubToken = data.settings.githubToken || '';
          parsed.settings.githubGistId = data.settings.githubGistId || '';
          parsed.settings.geminiApiKey = data.settings.geminiApiKey || '';
          openConfirm('Заменить текущий архив содержимым выбранного файла?', 'Отмена', 'Импортировать', () => {
            data = parsed; Storage.save(data); closeModal(); render(); showToast('Архив импортирован');
          });
        } catch (_) { showToast('Не удалось прочитать JSON-архив'); }
      };
      reader.readAsText(file);
    });
  }

  function bindSyncSettings() {
    document.getElementById('toggleToken').addEventListener('click', event => {
      const input = document.getElementById('githubToken');
      input.type = input.type === 'password' ? 'text' : 'password';
      event.currentTarget.textContent = input.type === 'password' ? 'Показать' : 'Скрыть';
    });
    document.getElementById('saveSync').addEventListener('click', () => {
      storeSyncCredentials();
      render();
      showToast('Параметры синхронизации сохранены локально');
    });
    document.getElementById('pushSync').addEventListener('click', async () => {
      storeSyncCredentials(); await pushCloud();
    });
    document.getElementById('pullSync').addEventListener('click', async () => {
      storeSyncCredentials(); await pullCloud();
    });
    document.getElementById('smartSync').addEventListener('click', async () => {
      storeSyncCredentials(); await smartSync();
    });
  }

  function bindGeminiSettings() {
    document.getElementById('toggleGeminiKey').addEventListener('click', event => {
      const input = document.getElementById('geminiApiKey');
      input.type = input.type === 'password' ? 'text' : 'password';
      event.currentTarget.textContent = input.type === 'password' ? 'Показать' : 'Скрыть';
    });
    document.getElementById('saveGemini').addEventListener('click', () => {
      storeGeminiSettings();
      setGeminiStatus('Настройки Gemini сохранены на этом устройстве.');
      showToast('Настройки Gemini сохранены');
    });
    document.getElementById('loadGeminiModels').addEventListener('click', loadGeminiModels);
    document.getElementById('geminiModelSelect').addEventListener('change', event => {
      const input = document.getElementById('geminiModel');
      input.value = event.target.value;
      document.getElementById('geminiModelStatus').textContent =
        'Выбрана модель ' + event.target.value + '. Нажмите «Сохранить настройки Gemini», чтобы сохранить её.';
    });
    document.getElementById('checkGemini').addEventListener('click', async () => {
      storeGeminiSettings();
      setGeminiStatus('Проверяем ключ…');
      try {
        await window.KBJU.Gemini.check(data.settings.geminiApiKey, data.settings.geminiModel);
        setGeminiStatus('Ключ работает: Gemini ответил на тестовый запрос.');
      } catch (error) {
        setGeminiStatus(error.message);
      }
    });
  }

  async function loadGeminiModels() {
    const key = document.getElementById('geminiApiKey').value.trim();
    const button = document.getElementById('loadGeminiModels');
    const select = document.getElementById('geminiModelSelect');
    const status = document.getElementById('geminiModelStatus');
    if (!key) {
      status.textContent = 'Сначала укажите API-ключ Gemini.';
      return;
    }
    button.disabled = true;
    status.textContent = 'Загружаем список моделей…';
    try {
      const models = await window.KBJU.Gemini.listModels(key);
      select.replaceChildren();
      if (!models.length) {
        select.hidden = true;
        status.textContent = 'Не найдено моделей с поддержкой generateContent.';
        return;
      }
      const currentModel = document.getElementById('geminiModel').value.trim();
      models.forEach(model => {
        const option = document.createElement('option');
        option.value = model.name;
        option.textContent = model.displayName + ' (' + model.name + ')';
        select.appendChild(option);
      });
      if (models.some(model => model.name === currentModel)) select.value = currentModel;
      select.hidden = false;
      status.textContent = 'Загружено моделей: ' + models.length + '. Выберите модель и сохраните настройки.';
    } catch (error) {
      select.hidden = true;
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  }

  function storeGeminiSettings() {
    data.settings.geminiApiKey = document.getElementById('geminiApiKey').value.trim();
    data.settings.geminiModel = document.getElementById('geminiModel').value.trim() || 'gemini-2.5-flash';
    Storage.save(data, true);
  }

  function setGeminiStatus(message) {
    geminiStatus = message;
    try { localStorage.setItem('kbju_gemini_status', message); } catch (_) {}
    const node = document.getElementById('geminiSettingsStatus') || document.getElementById('geminiDayStatus');
    if (node) node.textContent = message;
  }

  function storeSyncCredentials() {
    data.settings.githubToken = document.getElementById('githubToken').value.trim();
    data.settings.githubGistId = document.getElementById('githubGistId').value.trim();
    Storage.save(data, true);
  }

  function setSyncStatus(message) {
    syncStatus = message;
    try { localStorage.setItem('kbju_tracker_sync_status', message); } catch (_) {}
    const node = document.getElementById('syncStatus');
    if (node) node.textContent = message;
  }

  function readableTimestamp(value) {
    const stamp = window.KBJU.Sync.timestamp(value);
    return stamp ? new Date(stamp).toLocaleString('ru-RU') : 'дата не указана';
  }

  async function pushCloud() {
    setSyncStatus('Отправка архива…');
    try {
      const result = await window.KBJU.Sync.push(data.settings.githubToken, data.settings.githubGistId, data);
      data.settings.githubGistId = result.gistId;
      Storage.save(data, true);
      const field = document.getElementById('githubGistId');
      if (field) field.value = result.gistId;
      setSyncStatus('Отправлено: ' + new Date().toLocaleString('ru-RU') + ' · Gist ' + result.gistId);
      if (tab === 'settings') render();
      showToast('Архив отправлен в GitHub Gist');
    } catch (error) {
      setSyncStatus(error.message);
    }
  }

  async function pullCloud() {
    setSyncStatus('Загрузка архива…');
    try {
      const result = await window.KBJU.Sync.pull(data.settings.githubToken, data.settings.githubGistId);
      applyRemoteData(result.data);
      setSyncStatus('Загружено: ' + new Date().toLocaleString('ru-RU'));
      showToast('Архив загружен из Gist');
    } catch (error) {
      setSyncStatus(error.message);
    }
  }

  async function smartSync() {
    if (!data.settings.githubToken) { setSyncStatus('Введите GitHub Token перед синхронизацией.'); return; }
    if (!data.settings.githubGistId) { await pushCloud(); return; }
    setSyncStatus('Сравнение локального архива и Gist…');
    try {
      const remote = await window.KBJU.Sync.pull(data.settings.githubToken, data.settings.githubGistId);
      const localTime = window.KBJU.Sync.timestamp(data.updatedAt);
      const remoteTime = window.KBJU.Sync.timestamp(remote.data.updatedAt);
      if (localTime === remoteTime) {
        setSyncStatus('Локальный архив и Gist уже синхронизированы.');
        return;
      }
      const days = window.KBJU.Sync.relativeDays(data.updatedAt, remote.data.updatedAt);
      const localNewer = localTime > remoteTime;
      const message = localNewer
        ? 'Локальная версия новее (' + readableTimestamp(data.updatedAt) + '), Gist обновлялся ' + readableTimestamp(remote.data.updatedAt) + '. Разница — ' + days + ' дн. Отправить локальные данные и заменить более старую облачную копию?'
        : 'Облачная версия новее (' + readableTimestamp(remote.data.updatedAt) + '), локальная обновлялась ' + readableTimestamp(data.updatedAt) + '. Разница — ' + days + ' дн. Загрузить облачные данные и заменить более старую локальную копию?';
      openConfirm(message, 'Отмена', localNewer ? 'Отправить локальную' : 'Загрузить облачную', async () => {
        closeModal();
        if (localNewer) await pushCloud();
        else {
          applyRemoteData(remote.data);
          setSyncStatus('Умная синхронизация завершена: загружена версия из облака.');
          showToast('Локальный архив обновлён из Gist');
        }
      });
    } catch (error) {
      setSyncStatus(error.message);
    }
  }

  function applyRemoteData(remoteData) {
    const token = data.settings.githubToken;
    const gistId = data.settings.githubGistId;
    const geminiKey = data.settings.geminiApiKey;
    data = Storage.mergeDefaults(remoteData);
    data.settings.githubToken = token;
    data.settings.githubGistId = gistId;
    data.settings.geminiApiKey = geminiKey;
    Storage.save(data, true);
    render();
  }

  function showToast(message) {
    let toast = document.getElementById('toast');
    if (!toast) { toast = document.createElement('div'); toast.id = 'toast'; toast.className = 'toast'; document.body.appendChild(toast); }
    toast.textContent = message; toast.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function renderDay(day) {
    const evaluation = window.KBJU.Scoring.evaluate(window.KBJU.selectedDate, day, data.settings.goals);
    return `<div class="day-layout">
      <section class="left-column">
        <div class="action-row">
          <button class="btn primary" id="openJson">Вставить из чата</button>
          <button class="btn" id="openFoodSearch">+ Добавить из базы / Сканер</button>
          <button class="btn" id="addManual">+ Руками</button>
          <button class="btn" id="openPhotoRecognition">📸 По фото</button>
          <button class="btn" id="openSimulator">Симулятор</button>
        </div>
        ${slots.map(slot => renderSlot(slot, day)).join('')}
        <div class="card draft-card">
          <div class="section-title"><h2>Черновик дня</h2></div>
          <textarea id="draft" rows="5" placeholder="Заметки и то, что нужно обсудить с Gemini…">${esc(day.draft || '')}</textarea>
          <button class="btn" id="copyDraft">Скопировать черновик для Gemini</button>
        </div>
      </section>
      <aside class="right-column">
        ${renderScoreCard(day, evaluation)}
        ${renderNutrients(day)}
        ${renderAdvisor(day)}
        ${renderAntiSlump(day, evaluation)}
        ${window.KBJU.Quests.renderWidget(data, window.KBJU.selectedDate)}
        ${renderDensity(evaluation)}
        ${renderSatiety(day)}
        ${renderBadge(day)}
        ${day.aiVerdict ? `<div class="card verdict"><h3>Разбор от Gemini</h3><p>${esc(day.aiVerdict)}</p>
          ${Array.isArray(day.aiTips) && day.aiTips.some(tip => typeof tip === 'string' && tip.trim())
            ? `<div class="verdict-tips"><h4>Как сделать лучше</h4><ul>${day.aiTips.filter(tip => typeof tip === 'string' && tip.trim()).map(tip => `<li>${esc(tip)}</li>`).join('')}</ul></div>`
            : ''}
        </div>` : ''}
      </aside>
    </div>`;
  }

  function renderSlot(slot, day) {
    const meals = day.meals.filter(meal => meal.slot === slot.id);
    const sum = meals.reduce((a, m) => ({
      kcal: a.kcal + (Number(m.kcal) || 0), protein: a.protein + (Number(m.protein) || 0),
      fat: a.fat + (Number(m.fat) || 0), carbs: a.carbs + (Number(m.carbs) || 0),
      grams: a.grams + (Number(m.grams) || 0)
    }), { kcal: 0, protein: 0, fat: 0, carbs: 0, grams: 0 });
    return `<section class="card meal-slot">
      <div class="slot-head"><h2>${slot.name}</h2><div class="slot-sum"><strong>${Math.round(sum.kcal)} ккал</strong><span>${sum.grams} г · Б ${num(sum.protein)} · Ж ${num(sum.fat)} · У ${num(sum.carbs)}</span></div></div>
      ${meals.length ? meals.map(meal => {
        const favorite = isFoodFavorite(meal);
        return `<article class="meal-item">
          <div class="meal-main"><div class="meal-name-row"><span class="meal-emoji" aria-hidden="true">${esc(getMealEmoji(meal))}</span><strong>${esc(meal.name)}</strong><button class="food-star ${favorite ? 'active' : ''}" type="button" data-meal-favorite="${esc(meal.id)}" aria-label="${favorite ? 'Убрать из избранного' : 'Добавить в избранное'}" title="Избранное">${favorite ? '★' : '☆'}</button></div><div class="meal-meta">${meal.grams} г · ${Math.round(meal.kcal)} ккал · Б ${num(meal.protein)} · Ж ${num(meal.fat)} · У ${num(meal.carbs)} · Кл ${num(meal.fiber)}</div>
          <div class="tags">${(meal.tags || []).map(tag => `<span>${esc(tag)}</span>`).join('')}</div></div>
          <div class="meal-actions"><button class="text-btn" data-edit="${esc(meal.id)}">Изменить</button><button class="text-btn danger" data-delete="${esc(meal.id)}">Удалить</button></div>
        </article>`;
      }).join('') : `<p class="empty-slot">Пока ничего не добавлено</p>`}
    </section>`;
  }

  function isFoodFavorite(product) {
    try { return window.KBJU.FoodSearch.isFavorite(data, product); } catch (error) {
      console.error('Не удалось проверить избранное:', error);
      return false;
    }
  }

  function renderScoreCard(day, evaluation) {
    const isRest = evaluation.status === 'rest';
    const ring = isRest ? 0 : evaluation.score;
    return `<div class="card score-card ${evaluation.waitingVolume ? 'waiting' : ''}">
      <div class="score-top"><div><span class="eyebrow">Итог дня</span><h2>${window.KBJU.selectedDate === todayKey() ? 'Сегодня' : window.KBJU.Scoring.formatDate(window.KBJU.selectedDate, true)}</h2></div>
      ${isRest ? `<div class="rest-badge">ЧИТМИЛ</div>` : ''}
      </div>
      ${isRest ? `<div class="rest-status">${esc(evaluation.statusText)}</div>` : `
        <div class="big-score"><strong>${ring}</strong><span>/ ${evaluation.max}</span></div>
        ${evaluation.waitingVolume ? `<p class="wait-note">ждёт оценки объёма (Gemini)</p>` : ''}
      `}
      ${evaluation.status === 'incomplete' ? `<p class="wait-note">${esc(evaluation.statusText)}</p>` : ''}
      ${evaluation.criteria.length ? `<div class="criteria">${evaluation.criteria.map(c => `<div class="criterion"><span>${esc(c.name)}</span><strong>${c.waiting ? '—' : c.value} / ${c.max}</strong></div>`).join('')}</div>` : ''}
      <button class="btn gemini-evaluate" id="evaluateGemini">Оценить объём через Gemini</button>
      <p class="gemini-inline-status" id="geminiDayStatus">${esc(geminiStatus)}</p>
    </div>`;
  }

  function barMarkup(label, value, target, extra) {
    extra = extra || {};
    const total = extra.maxPercent ? Math.max(extra.maxPercent, pct(value, target)) : pct(value, target);
    const visual = extra.visualMax ? Math.min(total, extra.visualMax) : total;
    return `<div class="nutrient">
      <div class="nutrient-label"><span>${label}</span><strong>${extra.text || num(value) + ' г'} · ${total}%</strong></div>
      <div class="bar ${extra.className || ''}"><div class="fill" style="width:${visual}%"></div>${extra.mark ? extra.mark : ''}${extra.corridor ? extra.corridor : ''}</div>
      ${extra.caption ? `<div class="bar-caption">${extra.caption}</div>` : ''}
    </div>`;
  }

  function renderNutrients(day) {
    const t = window.KBJU.Scoring.totals(day), g = data.settings.goals;
    const kcalPct = g.kcalMax ? pct(t.kcal, g.kcalMax) : 0;
    const proteinMark = g.proteinMin / g.proteinBarTarget * 100;
    return `<div class="card nutrients">
      ${barMarkup('Калории', t.kcal, g.kcalMax, {
        text: t.kcal + ' ккал',
        visualMax: 100, maxPercent: kcalPct,
        corridor: `<span class="corridor" style="left:${g.kcalMin/g.kcalMax*100}%;width:${(g.kcalMax-g.kcalMin)/g.kcalMax*100}%"></span>`
      })}
      ${barMarkup('Белок', t.protein, g.proteinBarTarget, {
        visualMax: 100, mark: `<span class="protein-mark" style="left:${proteinMark}%"><i>70 г — макс. балл</i></span>`
      })}
      ${barMarkup('Жиры', t.fat, g.fatMax, { visualMax: 100, text: num(t.fat) + ' г', caption: 'Коридор 50–60 г' })}
      ${barMarkup('Углеводы', t.carbs, g.carbsMax, { visualMax: 100, text: num(t.carbs) + ' г', caption: 'Потолок ' + g.carbsMax + ' г', className: t.carbs > g.carbsMax ? 'warning' : '' })}
      ${barMarkup('Клетчатка', t.fiber, g.fiberMin, { visualMax: 100, text: num(t.fiber) + ' г', caption: 'Минимум ' + g.fiberMin + ' г' })}
    </div>`;
  }

  function safeSuggestions(items) {
    const rules = String(data.settings.foodRules || '').toLocaleLowerCase('ru-RU');
    const exclusions = rules.split(/[.;\n]+/).flatMap(section => {
      const marker = section.indexOf('без ');
      return marker < 0 ? [] : section.slice(marker + 4).split(',').map(value => value.trim()).filter(Boolean);
    });
    return items.filter(item => !exclusions.some(exclusion => {
      if (item.allowCookedZucchini && exclusion.includes('кабач')) return !exclusion.includes('сыр');
      if (item.relatedKeys && item.relatedKeys.some(key => exclusion.includes(key))) {
        if (item.ignoreRelatedWhen && item.ignoreRelatedWhen.some(key => exclusion.includes(key))) return false;
        return true;
      }
      return item.keys.some(key => exclusion.includes(key));
    })).map(item => item.name);
  }

  function renderAdvisor(day) {
    const t = window.KBJU.Scoring.totals(day), g = data.settings.goals;
    const kcalText = t.kcal < g.kcalMin ? 'ещё ' + num(g.kcalMin - t.kcal) + ' ккал до нижней границы' :
      t.kcal <= g.kcalMax ? 'вы в целевом коридоре' : 'выше верхней границы на ' + num(t.kcal - g.kcalMax) + ' ккал';
    const proteinShort = Math.max(0, g.proteinMin - t.protein);
    const proteinBarShort = Math.max(0, g.proteinBarTarget - t.protein);
    const fatShort = Math.max(0, g.fatMin - t.fat);
    const fatText = t.fat < g.fatMin ? 'ещё ' + num(fatShort) + ' г до коридора' :
      t.fat <= g.fatMax ? 'коридор закрыт' : 'выше коридора на ' + num(t.fat - g.fatMax) + ' г';
    const fiberShort = Math.max(0, g.fiberMin - t.fiber);
    const carbsLeft = Math.max(0, g.carbsMax - t.carbs);
    const carbsText = t.carbs > g.carbsMax ? 'превышение ' + num(t.carbs - g.carbsMax) + ' г' : 'осталось ' + num(carbsLeft) + ' г';
    const carbsHigh = t.carbs >= g.carbsMax * 0.9;
    const done = t.kcal >= g.kcalMin && t.kcal <= g.kcalMax && !proteinShort && t.fat >= g.fatMin &&
      t.fat <= g.fatMax && !fiberShort && t.carbs <= g.carbsMax;
    const notes = [];
    if (proteinShort) {
      const proteinFoods = safeSuggestions([
        { name: 'творог', keys: ['творог'] }, { name: 'яйца', keys: ['яйц'] },
        { name: 'курица', keys: ['куриц'] }, { name: 'рыба', keys: ['рыб'] },
        { name: 'греческий йогурт', keys: ['йогурт'] }
      ]);
      notes.push('До основного ориентира белка осталось ' + num(proteinShort) + ' г (до цели полоски ' + g.proteinBarTarget + ' г — ' + num(proteinBarShort) + ' г).' +
        (proteinFoods.length ? ' Можно выбрать: ' + proteinFoods.slice(0, 3).join(', ') + '.' : ' Выберите привычный разрешённый белковый продукт.'));
    }
    if (fiberShort) {
      const fiberFoods = safeSuggestions([
        { name: 'овсянка', keys: ['овсян'] },
        { name: 'белокочанная капуста', keys: ['белокочан'], relatedKeys: ['капуст'], ignoreRelatedWhen: ['цветн'] },
        { name: 'морковь', keys: ['морков'] },
        { name: 'гречка', keys: ['греч'] },
        { name: 'свёкла', keys: ['свёкл', 'свекл'] },
        { name: 'отруби или сибирская клетчатка', keys: ['отруб', 'сибирская клетчатка'] },
        { name: 'запечённая или тушёная тыква', keys: ['тыкв'] },
        { name: 'цельнозерновой хлеб', keys: ['цельнозернов', 'цельнозерн'] },
        { name: 'семена чиа', keys: ['чиа'] },
        { name: 'запечённый или тушёный кабачок', keys: [], allowCookedZucchini: true },
        { name: 'зелёный горошек', keys: ['горош'] },
        { name: 'консервированная или варёная кукуруза', keys: ['кукуруз'] },
        { name: 'яблоки', keys: ['яблок'] }, { name: 'груши', keys: ['груш'] },
        { name: 'ягоды', keys: ['ягод'] }
      ]);
      notes.push('До минимума клетчатки не хватает ' + num(fiberShort) + ' г.' +
        (fiberFoods.length ? ' Например: ' + fiberFoods.slice(0, 6).join(', ') + '.' : ' Посмотрите разрешённые овощи, крупы, фрукты или клетчатку по вашим правилам.'));
    }
    if (carbsHigh) notes.push(t.carbs > g.carbsMax
      ? 'Углеводный потолок уже превышен — если хочется перекусить, можно выбрать белок и сытный вариант без дополнительной углеводной нагрузки.'
      : 'Углеводы близки к потолку (' + num(t.carbs) + ' из ' + g.carbsMax + ' г); при желании отдайте предпочтение белковому варианту.');
    if (fatShort) notes.push('До нижней границы жиров осталось ' + num(fatShort) + ' г; ориентируйтесь на небольшую порцию привычного источника жиров.');
    if (done) return `<div class="card advisor-card"><div class="section-title"><h2>Что съесть сегодня?</h2></div><p>Основные ориентиры уже закрыты. Отличная работа — можно просто ориентироваться на голод и комфорт.</p></div>`;
    if (!notes.length) notes.push('Калорийный коридор: ' + kcalText + '. До потолка углеводов — ' + num(carbsLeft) + ' г. Выбирайте то, что подходит вашему аппетиту.');
    return `<div class="card advisor-card"><div class="section-title"><h2>Что съесть сегодня?</h2></div>
      <div class="advisor-metrics"><span>Калории: ${esc(kcalText)}</span><span>Белок: ${num(proteinShort)} г до ${g.proteinMin} г</span><span>Жиры: ${esc(fatText)}</span><span>Клетчатка: ${num(fiberShort)} г до ${g.fiberMin} г</span><span>Углеводы: ${esc(carbsText)}</span></div>
      <ul>${notes.map(note => `<li>${esc(note)}</li>`).join('')}</ul></div>`;
  }

  function renderAntiSlump(day, evaluation) {
    const threshold = Number(data.settings.goals.antiSlumpKcal) || 2500;
    if (data.settings.showAntiSlump === false || evaluation.totals.kcal < threshold || evaluation.status === 'rest') return '';
    const excess = Math.max(0, evaluation.totals.kcal - data.settings.goals.kcalMax);
    const daily = Math.round(excess / 3);
    return `<div class="card anti-slump"><div class="section-title"><h2>Анти-срыв</h2><span class="support-pill">Без чувства вины</span></div>
      <p>Один калорийный день не обнуляет прогресс. Для спокойного возвращения к обычному режиму не нужно ничего «компенсировать» голоданием.</p>
      <p class="anti-math">Сегодня выше верхней границы примерно на ${excess} ккал. Если распределить это условно на следующие 3 дня — около ${daily} ккал в день; это только ориентир, а не обязательство.</p>
      <ul><li>Завтра не голодайте — вернитесь к привычному режиму.</li><li>Пейте воду по жажде.</li><li>Сделайте обычный акцент на белке и клетчатке.</li></ul></div>`;
  }

  function renderDensity(evaluation) {
    return `<div class="card density"><div class="density-value"><span>Плотность дня</span><strong>${evaluation.density ? evaluation.density + ' ккал / 100 г' : 'Нет данных'}</strong></div><div class="density-label">${esc(evaluation.densityLabel)}</div></div>`;
  }

  function renderSatiety(day) {
    return `<div class="card"><div class="section-title"><h2>Сытость дня</h2></div><div class="satiety">${[1,2,3,4,5].map(n => `<button class="satiety-btn ${day.satiety === n ? 'active' : ''}" data-satiety="${n}" title="${n} из 5">${n}</button>`).join('')}</div></div>`;
  }
  function renderBadge(day) {
    const badges = ['', 'ДР мамы', 'ДР папы', 'Мой ДР', 'Новый год', 'Другое'];
    return `<div class="card"><div class="section-title"><h2>Метка праздника</h2></div><select id="badgeSelect" aria-label="Метка праздника"><option value="">Без метки</option>${badges.filter(Boolean).map(b => `<option ${day.badge === b ? 'selected' : ''} value="${esc(b)}">${esc(b)}</option>`).join('')}</select></div>`;
  }

  function bindCommon() {
    document.querySelectorAll('[data-tab]').forEach(btn => btn.addEventListener('click', () => { tab = btn.dataset.tab; render(); }));
    const quickSync = document.getElementById('quickSync');
    if (quickSync) quickSync.addEventListener('click', async () => { await pushCloud(); });
    document.getElementById('datePicker').addEventListener('change', event => { if (event.target.value) { window.KBJU.selectedDate = event.target.value; render(); } });
    document.getElementById('prevDate').addEventListener('click', () => shiftDate(-1));
    document.getElementById('nextDate').addEventListener('click', () => shiftDate(1));
    document.getElementById('todayDate').addEventListener('click', () => { window.KBJU.selectedDate = todayKey(); render(); });
  }
  function shiftDate(delta) {
    const d = new Date(window.KBJU.selectedDate + 'T12:00:00');
    d.setDate(d.getDate() + delta);
    window.KBJU.selectedDate = Storage.dateKeyLocal(d);
    render();
  }

  function bindDay() {
    document.getElementById('openJson').addEventListener('click', openJsonModal);
    document.getElementById('openFoodSearch').addEventListener('click', openFoodSearch);
    document.getElementById('addManual').addEventListener('click', () => openManualModal());
    document.getElementById('openPhotoRecognition').addEventListener('click', openMealPhotoModal);
    document.getElementById('openSimulator').addEventListener('click', openSimulator);
    document.getElementById('evaluateGemini').addEventListener('click', evaluateDayWithGemini);
    bindQuestButtons();
    document.querySelectorAll('[data-edit]').forEach(btn => btn.addEventListener('click', () => {
      const day = Storage.ensureDay(data, window.KBJU.selectedDate);
      const meal = day.meals.find(item => item.id === btn.dataset.edit);
      if (meal) openManualModal(meal);
    }));
    document.querySelectorAll('[data-delete]').forEach(btn => btn.addEventListener('click', () => {
      openConfirm('Удалить это блюдо?', 'Отмена', 'Удалить', () => {
        const day = Storage.ensureDay(data, window.KBJU.selectedDate);
        day.meals = day.meals.filter(item => item.id !== btn.dataset.delete);
        Storage.save(data); closeModal(); render();
      });
    }));
    document.querySelectorAll('[data-meal-favorite]').forEach(button => button.addEventListener('click', event => {
      event.stopPropagation();
      const day = Storage.ensureDay(data, window.KBJU.selectedDate);
      const meal = day.meals.find(item => item.id === button.dataset.mealFavorite);
      if (!meal) return;
      try {
        const favorite = window.KBJU.FoodSearch.toggleFavorite(meal, data, true);
        Storage.save(data);
        render();
        showToast(favorite ? 'Продукт сохранён в «Моих продуктах» и избранном' : 'Продукт убран из избранного');
      } catch (error) {
        showToast(error.message || 'Не удалось обновить избранное');
      }
    }));
    document.querySelectorAll('[data-satiety]').forEach(btn => btn.addEventListener('click', () => {
      const day = Storage.ensureDay(data, window.KBJU.selectedDate);
      day.satiety = Number(btn.dataset.satiety); Storage.save(data); render();
    }));
    document.getElementById('badgeSelect').addEventListener('change', event => {
      const day = Storage.ensureDay(data, window.KBJU.selectedDate); day.badge = event.target.value || null;
      Storage.save(data);
    });
    const draft = document.getElementById('draft');
    draft.addEventListener('input', () => { Storage.ensureDay(data, window.KBJU.selectedDate).draft = draft.value; Storage.save(data); });
    document.getElementById('copyDraft').addEventListener('click', copyDraft);
  }

  function compressMealPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//i.test(file.type || '')) {
        reject(new Error('Выберите файл изображения.'));
        return;
      }
      const imageUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(imageUrl);
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        if (!width || !height) {
          reject(new Error('Не удалось прочитать размеры фотографии.'));
          return;
        }
        const scale = Math.min(1, 900 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        if (!context) {
          reject(new Error('Браузер не смог подготовить фотографию.'));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const finish = blob => {
          if (!blob) {
            reject(new Error('Не удалось сжать фотографию.'));
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = String(reader.result || '');
            const base64 = dataUrl.split(',')[1] || '';
            if (!base64) {
              reject(new Error('Не удалось подготовить фотографию для Gemini.'));
              return;
            }
            resolve({ dataUrl, base64, width: canvas.width, height: canvas.height });
          };
          reader.onerror = () => reject(new Error('Не удалось прочитать сжатую фотографию.'));
          reader.readAsDataURL(blob);
        };
        if (typeof canvas.toBlob === 'function') canvas.toBlob(finish, 'image/jpeg', 0.75);
        else {
          try {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
            const base64 = dataUrl.split(',')[1] || '';
            if (!base64) throw new Error();
            resolve({ dataUrl, base64, width: canvas.width, height: canvas.height });
          } catch (_) {
            reject(new Error('Не удалось сжать фотографию.'));
          }
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(imageUrl);
        reject(new Error('Не удалось открыть выбранное изображение.'));
      };
      image.src = imageUrl;
    });
  }

  function openMealPhotoModal() {
    let photoBase64 = '';
    let photoDataUrl = '';
    let photoWidth = 0;
    let photoHeight = 0;
    let photoHint = '';
    let busy = false;
    const renderPhotoForm = errorMessage => {
      const hasKey = Boolean(data.settings.geminiApiKey);
      openModal('Распознать еду по фото', `
        <div class="photo-recognition">
          <label class="photo-pick">
            <span>📸 Сфоткать / Выбрать фото</span>
            <input id="mealPhotoFile" type="file" accept="image/*" capture="environment">
          </label>
          <div class="photo-thumbnail-wrap" id="photoThumbnailWrap" ${photoDataUrl ? '' : 'hidden'}>
            <img id="photoThumbnail" class="photo-thumbnail" alt="Предпросмотр сжатой фотографии" ${photoDataUrl ? `src="${esc(photoDataUrl)}"` : ''}>
            ${photoDataUrl ? `<small>Сжато до ${photoWidth} × ${photoHeight} пикселей · JPEG</small>` : ''}
          </div>
          <label class="photo-hint"><span>Подсказка (необязательно)</span>
            <textarea id="mealPhotoHint" rows="3" placeholder="Например: вес тары 250 г или состав">${esc(photoHint)}</textarea>
          </label>
          <p class="photo-status" id="photoStatus" role="status">${esc(errorMessage || (!hasKey ? 'Сначала добавьте API-ключ Gemini в настройках.' : photoDataUrl ? 'Фото сжато и готово к анализу.' : 'Фото будет сжато на устройстве перед отправкой в Gemini.'))}</p>
          ${!hasKey ? '<button class="btn" type="button" id="photoOpenSettings">Открыть настройки Gemini</button>' : ''}
          <div class="modal-actions">
            <button class="btn" type="button" id="photoCancel">Отмена</button>
            <button class="btn primary" type="button" id="photoAnalyze" ${photoBase64 && hasKey && !busy ? '' : 'disabled'}>Распознать еду</button>
          </div>
        </div>
      `, true);
      document.getElementById('photoCancel').addEventListener('click', closeModal);
      const settingsButton = document.getElementById('photoOpenSettings');
      if (settingsButton) settingsButton.addEventListener('click', () => {
        closeModal();
        tab = 'settings';
        render();
      });
      document.getElementById('mealPhotoFile').addEventListener('change', async event => {
        const file = event.target.files && event.target.files[0];
        if (!file) return;
        photoBase64 = '';
        photoDataUrl = '';
        photoWidth = 0;
        photoHeight = 0;
        renderPhotoForm('Сжимаем фотографию на устройстве…');
        try {
          const compressed = await compressMealPhoto(file);
          photoBase64 = compressed.base64;
          photoDataUrl = compressed.dataUrl;
          photoWidth = compressed.width;
          photoHeight = compressed.height;
          renderPhotoForm();
        } catch (error) {
          renderPhotoForm(error.message || 'Не удалось подготовить фотографию.');
        }
      });
      document.getElementById('mealPhotoHint').addEventListener('input', event => {
        photoHint = event.target.value;
      });
      document.getElementById('photoAnalyze').addEventListener('click', async () => {
        if (!photoBase64) {
          document.getElementById('photoStatus').textContent = 'Сначала сфотографируйте или выберите изображение.';
          return;
        }
        if (!data.settings.geminiApiKey) {
          document.getElementById('photoStatus').textContent = 'Добавьте API-ключ Gemini в настройках.';
          return;
        }
        photoHint = document.getElementById('mealPhotoHint').value;
        busy = true;
        const button = document.getElementById('photoAnalyze');
        button.disabled = true;
        button.textContent = 'Анализируем фото…';
        document.getElementById('photoStatus').textContent = 'Отправляем сжатое фото в Gemini…';
        try {
          const result = await window.KBJU.Gemini.analyzeMealPhoto(
            data.settings.geminiApiKey, data.settings.geminiModel, photoBase64,
            photoHint, data.settings.foodRules, null
          );
          if (!document.getElementById('photoAnalyze')) return;
          if (result.status === 'need_clarification') renderPhotoClarification(result, [], '', photoHint);
          else openPhotoMealPreview(result);
        } catch (error) {
          if (!document.getElementById('photoAnalyze')) return;
          busy = false;
          renderPhotoForm(error.message || 'Не удалось разобрать фотографию.');
        }
      });
    };
    renderPhotoForm();
  }

  function renderPhotoClarification(clarification, answerHistory, statusMessage, photoHint) {
    openModal('Уточни пару деталей', `
      <div class="photo-clarification">
        <section class="photo-detected-summary">
          <strong>Что распознано</strong>
          <p>${esc(clarification.detectedSummary)}</p>
        </section>
        <h3>Вопросы Gemini</h3>
        <ol class="photo-questions">${clarification.questions.map(question => `<li>${esc(question)}</li>`).join('')}</ol>
        <label class="photo-hint"><span>Твои ответы</span>
          <textarea id="photoAnswers" rows="4" placeholder="Ответь по порядку, например: 1) вес без тарелки; 2) курица запекалась без масла">${esc('')}</textarea>
        </label>
        <div class="photo-voice-row">
          <button class="btn photo-mic" type="button" id="photoMic" aria-label="Надиктовать ответ" title="Надиктовать ответ">🎙️</button>
          <span>Можно надиктовать ответ голосом</span>
        </div>
        <p class="photo-status" id="photoClarificationStatus" role="status">${esc(statusMessage || '')}</p>
        <div class="modal-actions">
          <button class="btn" type="button" id="photoClarificationCancel">Отмена</button>
          <button class="btn primary" type="button" id="photoGetCalculation">Получить точный расчёт</button>
        </div>
      </div>
    `, true);
    const textarea = document.getElementById('photoAnswers');
    const status = document.getElementById('photoClarificationStatus');
    document.getElementById('photoClarificationCancel').addEventListener('click', closeModal);
    document.getElementById('photoMic').addEventListener('click', () => startPhotoVoiceInput(textarea, status));
    document.getElementById('photoGetCalculation').addEventListener('click', async event => {
      const answer = textarea.value.trim();
      if (!answer) {
        status.textContent = 'Ответьте на вопросы или уточните, чего именно не удалось определить.';
        return;
      }
      if (!data.settings.geminiApiKey) {
        status.textContent = 'Добавьте API-ключ Gemini в настройках.';
        return;
      }
      const history = answerHistory.concat([{
        questions: clarification.questions.slice(),
        answers: answer
      }]);
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Считаем…';
      status.textContent = 'Передаём ответы Gemini без повторной отправки фотографии…';
      try {
        const result = await window.KBJU.Gemini.analyzeMealPhoto(
          data.settings.geminiApiKey, data.settings.geminiModel, null,
          photoHint, data.settings.foodRules, {
            detectedSummary: clarification.detectedSummary,
            questions: clarification.questions,
            answers: history
          }
        );
        if (document.getElementById('photoGetCalculation') !== button) return;
        if (result.status === 'need_clarification') renderPhotoClarification(result, history, '', photoHint);
        else openPhotoMealPreview(result);
      } catch (error) {
        if (document.getElementById('photoGetCalculation') !== button) return;
        button.disabled = false;
        button.textContent = 'Получить точный расчёт';
        status.textContent = error.message || 'Не удалось получить расчёт. Проверьте ответ и попробуйте ещё раз.';
      }
    });
  }

  function startPhotoVoiceInput(textarea, status) {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      status.textContent = 'Голосовой ввод недоступен в этом браузере. Введите ответ текстом.';
      return;
    }
    if (photoRecognition) {
      try { photoRecognition.stop(); } catch (_) {}
      photoRecognition = null;
    }
    let recognition;
    try { recognition = new Recognition(); } catch (error) {
      status.textContent = 'Не удалось включить голосовой ввод. Введите ответ текстом.';
      return;
    }
    photoRecognition = recognition;
    recognition.lang = 'ru-RU';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => { status.textContent = 'Слушаю…'; };
    recognition.onresult = event => {
      const transcript = event.results && event.results[0] && event.results[0][0]
        ? String(event.results[0][0].transcript || '').trim() : '';
      if (transcript) {
        textarea.value = textarea.value.trim()
          ? textarea.value.trim() + '\n' + transcript : transcript;
        status.textContent = 'Голосовой ответ добавлен.';
      }
    };
    recognition.onerror = event => {
      status.textContent = event.error === 'not-allowed'
        ? 'Нет доступа к микрофону. Разрешите его в браузере или введите ответ текстом.'
        : 'Не удалось распознать речь. Попробуйте ещё раз или введите ответ текстом.';
    };
    recognition.onend = () => {
      if (photoRecognition === recognition) photoRecognition = null;
    };
    try { recognition.start(); } catch (error) {
      photoRecognition = null;
      status.textContent = 'Не удалось начать запись. Введите ответ текстом.';
    }
  }

  function openPhotoMealPreview(result) {
    const payload = {
      mode: 'meal',
      date: window.KBJU.selectedDate,
      aiVolumeScore: null,
      aiVerdict: '',
      meals: result.meals.map(meal => Object.assign({}, meal, {
        slot: meal.meal_type,
        tags: []
      }))
    };
    openPreview(window.KBJU.Parser.parse(JSON.stringify(payload)), 'Сохранить в день');
  }

  async function evaluateDayWithGemini() {
    const date = window.KBJU.selectedDate;
    if (!data.settings.geminiApiKey) {
      setGeminiStatus('Добавьте API-ключ в настройках, чтобы оценить день через Gemini.');
      return;
    }
    const day = Storage.ensureDay(data, date);
    setGeminiStatus('Отправляем блюда на оценку Gemini…');
    try {
      const result = await window.KBJU.Gemini.evaluateDay(
        data.settings.geminiApiKey, data.settings.geminiModel, date, day, data.settings.foodRules
      );
      const target = Storage.ensureDay(data, date);
      target.aiVolumeScore = result.aiVolumeScore;
      target.aiVerdict = result.aiVerdict;
      target.aiTips = result.aiTips;
      const emojiByName = new Map(result.mealEmojis.map(item => [
        item.name.trim().toLocaleLowerCase('ru-RU'), item.emoji
      ]));
      target.meals.forEach(meal => {
        const emoji = emojiByName.get(String(meal.name || '').trim().toLocaleLowerCase('ru-RU'));
        if (!meal.emoji && emoji) meal.emoji = emoji;
      });
      Storage.save(data);
      setGeminiStatus('Оценка объёма сохранена: ' + result.aiVolumeScore + '/10.');
      render();
      showToast('Gemini оценил объём и сытость дня');
    } catch (error) {
      setGeminiStatus(error.message);
    }
  }

  function bindQuestButtons() {
    document.querySelectorAll('[data-reroll-quest]').forEach(button => button.addEventListener('click', () => {
      if (window.KBJU.Quests.rerollDaily(data, data.settings.goals, window.KBJU.selectedDate)) {
        Storage.save(data);
        render();
        showToast('Квест дня обновлён');
      }
    }));
  }

  function openFoodSearch() {
    let localProducts = [];
    let remoteProducts = [];
    let quickProducts = [];
    let activeTab = 'recent';
    openModal('Мои продукты и поиск', `
      <div class="food-tabs" role="tablist" aria-label="Списки продуктов">
        <button type="button" class="food-tab" data-food-tab="favorites">Избранное</button>
        <button type="button" class="food-tab active" data-food-tab="recent" aria-selected="true">Недавние</button>
        <button type="button" class="food-tab" data-food-tab="frequent">Частые</button>
        <button type="button" class="food-tab" data-food-tab="database">Поиск и сканер</button>
      </div>
      <section id="foodQuickPanel" class="food-quick-panel">
        <div id="foodQuickResults" class="food-search-results"></div>
      </section>
      <section id="foodDatabasePanel" hidden>
        <form id="foodSearchForm" class="food-search-form">
          <label><span>Поиск продукта</span><input id="foodQuery" type="search" placeholder="Например, овсяные хлопья"></label>
          <button class="btn primary" type="submit">Найти продукты</button>
        </form>
        <p class="muted-caption">Сначала показываем «Мои продукты» и справочную мини-базу; значения конкретных марок могут отличаться.</p>
        <p id="foodSearchStatus" class="food-search-status" aria-live="polite">Онлайн-поиск требует подключения к интернету.</p>
        <div id="foodSearchResults" class="food-search-results"></div>
        <div class="barcode-search card">
          <h3>Поиск по штрихкоду</h3>
          <div class="barcode-search-row"><input id="foodBarcode" inputmode="numeric" autocomplete="off" placeholder="Введите цифры штрихкода">
            <button class="btn" type="button" id="lookupBarcode">Найти</button>
            <button class="btn" type="button" id="startBarcodeScanner">Сканировать штрихкод</button></div>
          <p class="muted-caption">Камера доступна по HTTPS; если она недоступна, введите штрихкод вручную.</p>
        </div>
      </section>
    `, true);

    const renderList = (title, items, source) => '<section class="food-results-group"><h3>' + esc(title) + '</h3>' +
      (items.length ? items.map((product, index) => {
        const favorite = isFoodFavorite(product);
        return `<article class="food-result" data-food-card-source="${source}" data-food-card-index="${index}">
          <div class="food-result-info"><strong>${esc(product.name)}</strong>
            ${product.brand ? `<span class="food-brand">${esc(product.brand)}</span>` : ''}
            <small>${foodNutritionText(product)} на 100 г</small></div>
          <button class="food-star ${favorite ? 'active' : ''}" type="button" data-food-favorite-source="${source}" data-food-index="${index}" aria-label="${favorite ? 'Убрать из избранного' : 'Добавить в избранное'}" title="Избранное">${favorite ? '★' : '☆'}</button>
          <button class="btn" type="button" data-food-source="${source}" data-food-index="${index}">Добавить</button>
        </article>`;
      }).join('') : '<p class="empty-slot">Ничего не найдено</p>') + '</section>';
    const renderQuick = () => {
      const container = document.getElementById('foodQuickResults');
      if (!container) return;
      try {
        quickProducts = window.KBJU.FoodSearch.list(data, activeTab);
        const titles = { favorites: 'Избранное', recent: 'Недавно добавленные', frequent: 'Часто используемые' };
        container.innerHTML = renderList(titles[activeTab], quickProducts, 'quick');
      } catch (error) {
        quickProducts = [];
        container.innerHTML = `<section class="food-results-group"><p class="food-entry-notice">${esc(error.message || 'Не удалось прочитать «Мои продукты».')}</p></section>`;
      }
    };
    const renderResults = () => {
      const container = document.getElementById('foodSearchResults');
      if (!container) return;
      const query = document.getElementById('foodQuery').value.trim();
      container.innerHTML = renderList('Локальные продукты и мини-база', localProducts, 'local') +
        renderList('Open Food Facts (Россия и международная база)', remoteProducts, 'remote') +
        (query && !remoteProducts.length
          ? `<div class="food-gemini-fallback"><button class="btn" type="button" id="estimateFoodSearch">Оценить «${esc(query)}» через Gemini</button></div>`
          : '');
    };
    const estimateProduct = async (name, brand) => {
      const status = document.getElementById('foodSearchStatus');
      if (!data.settings.geminiApiKey) {
        if (status) status.textContent = 'Чтобы оценить продукт, добавьте API-ключ Gemini в настройках.';
        return;
      }
      if (status) status.textContent = 'Gemini оценивает пищевую ценность…';
      try {
        const nutrition = await window.KBJU.Gemini.estimateFoodNutrition(
          data.settings.geminiApiKey, data.settings.geminiModel, name, brand
        );
        if (!document.getElementById('foodSearchStatus')) return;
        openFoodEntryForm(Object.assign({ name, brand: brand || '', barcode: '' }, nutrition),
          'КБЖУ рассчитаны Gemini приблизительно. Проверьте значения по упаковке, если она доступна.');
      } catch (error) {
        if (status) status.textContent = error.message || 'Не удалось оценить продукт через Gemini.';
      }
    };
    const searchProducts = async query => {
      const status = document.getElementById('foodSearchStatus');
      if (!status) return;
      status.textContent = 'Ищем в локальной истории и общей базе…';
      try {
        const result = await window.KBJU.FoodSearch.search(query, data);
        if (!document.getElementById('foodSearchStatus')) return;
        localProducts = result.local;
        remoteProducts = result.remote;
        renderResults();
        status.textContent = result.error
          ? result.error + ' Локальная история также показана ниже.'
          : (String(query || '').trim()
            ? 'Локальных совпадений: ' + localProducts.length + ', в Open Food Facts: ' + remoteProducts.length + '.'
            : 'Показаны последние продукты из локальной истории.');
      } catch (error) {
        status.textContent = error.message || 'Не удалось прочитать локальную историю продуктов.';
        localProducts = [];
        remoteProducts = [];
        renderResults();
      }
    };
    document.querySelectorAll('[data-food-tab]').forEach(button => button.addEventListener('click', () => {
      activeTab = button.dataset.foodTab;
      document.querySelectorAll('[data-food-tab]').forEach(tabButton => {
        const selected = tabButton.dataset.foodTab === activeTab;
        tabButton.classList.toggle('active', selected);
        tabButton.setAttribute('aria-selected', selected ? 'true' : 'false');
      });
      const quickPanel = document.getElementById('foodQuickPanel');
      const databasePanel = document.getElementById('foodDatabasePanel');
      quickPanel.hidden = activeTab === 'database';
      databasePanel.hidden = activeTab !== 'database';
      if (activeTab !== 'database') renderQuick();
    }));
    const handleProductAction = event => {
      const favoriteButton = event.target.closest('[data-food-favorite-source]');
      if (favoriteButton) {
        event.preventDefault();
        event.stopPropagation();
        const source = favoriteButton.dataset.foodFavoriteSource;
        const products = source === 'quick' ? quickProducts : source === 'local' ? localProducts : remoteProducts;
        const product = products[Number(favoriteButton.dataset.foodIndex)];
        if (!product) return;
        try {
          window.KBJU.FoodSearch.toggleFavorite(product, data, false);
          Storage.save(data);
          if (source === 'quick') renderQuick();
          else renderResults();
        } catch (error) {
          showToast(error.message || 'Не удалось обновить избранное');
        }
        return;
      }
      const addButton = event.target.closest('[data-food-source]');
      const card = event.target.closest('[data-food-card-source]');
      if (!addButton && !(card && card.dataset.foodCardSource === 'quick')) return;
      const source = addButton ? addButton.dataset.foodSource : card.dataset.foodCardSource;
      const products = source === 'quick' ? quickProducts : source === 'local' ? localProducts : remoteProducts;
      const index = addButton ? addButton.dataset.foodIndex : card.dataset.foodCardIndex;
      const product = products[Number(index)];
      if (product) openFoodEntryForm(product, '', source === 'quick');
    };
    document.getElementById('foodQuickResults').addEventListener('click', handleProductAction);
    document.getElementById('foodSearchResults').addEventListener('click', handleProductAction);
    document.getElementById('foodSearchResults').addEventListener('click', event => {
      const button = event.target.closest('#estimateFoodSearch');
      if (!button) return;
      event.preventDefault();
      estimateProduct(document.getElementById('foodQuery').value.trim(), '');
    });
    document.getElementById('foodSearchForm').addEventListener('submit', event => {
      event.preventDefault();
      searchProducts(document.getElementById('foodQuery').value);
    });
    const lookupBarcode = async barcode => {
      const status = document.getElementById('foodSearchStatus');
      const code = String(barcode || '').trim();
      if (!/^\d{6,20}$/.test(code)) {
        if (status) status.textContent = 'Введите штрихкод из 6–20 цифр.';
        return;
      }
      if (status) status.textContent = 'Ищем товар по штрихкоду…';
      try {
        const result = await window.KBJU.FoodSearch.findByBarcode(code, data);
        if (!document.getElementById('foodSearchStatus')) return;
        if (result.product) {
          openFoodEntryForm(result.product, '', false, true);
        } else {
          openFoodEntryForm(
            { barcode: code, name: '', brand: '', kcal100: '', protein100: '', fat100: '', carbs100: '', fiber100: '' },
            'Товар не найден в базе. Введите название и КБЖУ вручную — продукт сохранится в «Мои продукты» под этим штрихкодом.'
          );
        }
      } catch (error) {
        if (!document.getElementById('foodSearchStatus')) return;
        openFoodEntryForm(
          { barcode: code, name: '', brand: '', kcal100: '', protein100: '', fat100: '', carbs100: '', fiber100: '' },
          (error.message || 'Не удалось выполнить поиск по штрихкоду.') + ' Можно заполнить КБЖУ вручную и сохранить продукт локально.'
        );
      }
    };
    document.getElementById('lookupBarcode').addEventListener('click', () => {
      lookupBarcode(document.getElementById('foodBarcode').value);
    });
    document.getElementById('foodBarcode').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        lookupBarcode(event.currentTarget.value);
      }
    });
    document.getElementById('startBarcodeScanner').addEventListener('click', () => {
      openScannerOverlay(lookupBarcode);
    });
    renderQuick();
  }

  function openScannerOverlay(onCode) {
    const overlay = document.createElement('section');
    overlay.className = 'scanner-overlay';
    overlay.id = 'scannerOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'scannerTitle');
    overlay.innerHTML = `
      <button class="scanner-close" type="button" id="scannerClose" aria-label="Закрыть сканер">‹ <span>Закрыть</span></button>
      <header class="scanner-header">
        <h1 id="scannerTitle">Сканируйте штрихкод</h1>
        <p>Поместите красную линию поперёк штрихкода</p>
      </header>
      <div class="scanner-stage" id="scannerStage">
        <video id="scannerVideo" playsinline muted aria-label="Изображение с камеры"></video>
        <div class="scanner-vignette" aria-hidden="true">
          <div class="scanner-target">
            <div class="scanner-laser"></div>
          </div>
        </div>
      </div>
      <p class="scanner-status" id="scannerStatus" role="status">Подключаем камеру…</p>
      <footer class="scanner-footer">
        <button class="scanner-manual-toggle" type="button" id="scannerManual">Ввести код вручную</button>
        <form class="scanner-manual-form" id="scannerManualForm" hidden>
          <label for="scannerManualCode">Штрихкод</label>
          <div class="scanner-manual-row">
            <input id="scannerManualCode" inputmode="numeric" autocomplete="off" placeholder="Введите цифры кода">
            <button class="btn primary" type="submit">Найти продукт</button>
          </div>
        </form>
      </footer>
    `;
    document.body.appendChild(overlay);
    document.body.classList.add('scanner-open');
    const video = overlay.querySelector('#scannerVideo');
    const status = overlay.querySelector('#scannerStatus');
    const stage = overlay.querySelector('#scannerStage');
    const manualToggle = overlay.querySelector('#scannerManual');
    const manualForm = overlay.querySelector('#scannerManualForm');
    const manualInput = overlay.querySelector('#scannerManualCode');
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      window.KBJU.FoodSearch.stopScanner();
      document.removeEventListener('keydown', onKeyDown);
      document.body.classList.remove('scanner-open');
      overlay.remove();
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') close();
    };
    const finish = code => {
      close();
      onCode(code);
    };
    overlay.querySelector('#scannerClose').addEventListener('click', close);
    manualToggle.addEventListener('click', () => {
      window.KBJU.FoodSearch.stopScanner();
      stage.hidden = true;
      status.textContent = 'Введите код со штрихкода.';
      manualToggle.hidden = true;
      manualForm.hidden = false;
      manualInput.focus();
    });
    manualForm.addEventListener('submit', event => {
      event.preventDefault();
      const code = manualInput.value.trim();
      if (!/^\d{6,20}$/.test(code)) {
        status.textContent = 'Введите штрихкод из 6–20 цифр.';
        return;
      }
      finish(code);
    });
    document.addEventListener('keydown', onKeyDown);
    window.KBJU.FoodSearch.startScanner(video, finish, error => {
      if (!closed) status.textContent = error.message;
    }).then(() => {
      if (!closed && !stage.hidden) status.textContent = 'Наведите камеру на штрихкод.';
    }).catch(error => {
      if (!closed) status.textContent = error.message;
    });
  }

  function foodNutritionText(product) {
    return 'Ккал ' + num(product.kcal100) + ' · Б ' + num(product.protein100) +
      ' · Ж ' + num(product.fat100) + ' · У ' + num(product.carbs100) + ' · Кл ' + num(product.fiber100);
  }

  function openFoodEntryForm(product, notice, quickMode, barcodeLocked) {
    const food = product || {};
    const fieldValue = key => food[key] === '' || food[key] === undefined || food[key] === null ? '' : esc(food[key]);
    const value100 = key => food[key + '100'] !== undefined ? food[key + '100'] : food[key];
    let favorite = false;
    if (barcodeLocked) {
      try { favorite = window.KBJU.FoodSearch.isFavorite(data, food); } catch (error) {
        console.error('Не удалось прочитать избранное продукта:', error);
      }
    }
    const macroValues = {
      kcal: Number(food.kcal100) || 0,
      protein: Number(food.protein100) || 0,
      fat: Number(food.fat100) || 0,
      carbs: Number(food.carbs100) || 0,
      fiber: Number(food.fiber100) || 0
    };
    const lockedFields = `
        <div class="food-locked-card wide-field">
          <div class="food-locked-heading">
            <div><strong>${esc(food.name)}</strong>${food.brand ? `<span>${esc(food.brand)}</span>` : ''}</div>
            <button class="food-star food-entry-favorite ${favorite ? 'active' : ''}" type="button" id="foodEntryFavorite"
              aria-label="${favorite ? 'Убрать из избранного' : 'Добавить в избранное'}">${favorite ? '★ Избранное' : '☆ В избранное'}</button>
          </div>
          ${food.barcode ? `<small class="food-locked-barcode">Штрихкод: ${esc(food.barcode)}</small>` : ''}
          <p class="food-per100-note">Пищевая ценность на 100 г</p>
          <div class="food-nutrition-grid">
            <div><span>Ккал</span><strong>${num(macroValues.kcal)}</strong></div>
            <div><span>Белки</span><strong>${num(macroValues.protein)} г</strong></div>
            <div><span>Жиры</span><strong>${num(macroValues.fat)} г</strong></div>
            <div><span>Углеводы</span><strong>${num(macroValues.carbs)} г</strong></div>
            <div><span>Клетчатка</span><strong>${num(macroValues.fiber)} г</strong></div>
          </div>
        </div>
        <label><span>Вес, г</span><input name="grams" type="number" min="0.1" step="0.1" required value="100"></label>
        <label><span>Приём пищи</span><select name="slot">${slots.map(slot => `<option value="${slot.id}">${slot.name}</option>`).join('')}</select></label>
        <div class="food-serving-preview wide-field" id="foodServingPreview" aria-live="polite"></div>
    `;
    const quickFields = `
        <div class="food-quick-summary wide-field"><strong>${esc(food.name)}</strong>
          ${food.brand ? `<span>${esc(food.brand)}</span>` : ''}
          <small>${foodNutritionText(food)} на 100 г</small></div>
        <label><span>Вес порции, г</span><input name="grams" type="number" min="0.1" step="0.1" required value="100"></label>
        <label><span>Приём пищи</span><select name="slot">${slots.map(slot => `<option value="${slot.id}">${slot.name}</option>`).join('')}</select></label>
    `;
    const editableFields = `
        <label class="wide-field"><span>Название продукта</span><input name="name" required value="${fieldValue('name')}" placeholder="Название продукта"></label>
        <label class="wide-field"><span>Бренд (необязательно)</span><input name="brand" value="${fieldValue('brand')}"></label>
        <label class="wide-field"><span>Штрихкод (необязательно)</span><input name="barcode" inputmode="numeric" value="${fieldValue('barcode')}"></label>
        <p class="food-per100-note wide-field">КБЖУ и клетчатка указаны на 100 г</p>
        <label><span>Ккал / 100 г</span><input name="kcal" type="number" min="0" step="0.1" required value="${esc(value100('kcal'))}"></label>
        <label><span>Белки, г / 100 г</span><input name="protein" type="number" min="0" step="0.1" required value="${esc(value100('protein'))}"></label>
        <label><span>Жиры, г / 100 г</span><input name="fat" type="number" min="0" step="0.1" required value="${esc(value100('fat'))}"></label>
        <label><span>Углеводы, г / 100 г</span><input name="carbs" type="number" min="0" step="0.1" required value="${esc(value100('carbs'))}"></label>
        <label><span>Клетчатка, г / 100 г</span><input name="fiber" type="number" min="0" step="0.1" required value="${esc(value100('fiber'))}"></label>
        <div class="wide-field food-gemini-estimate">
          <button class="btn" type="button" id="estimateFoodEntry">Подсказать КБЖУ по названию (Gemini)</button>
          <small id="foodEntryEstimateStatus" aria-live="polite"></small>
        </div>
        <label><span>Вес порции, г</span><input name="grams" type="number" min="0.1" step="0.1" required value="100"></label>
        <label><span>Приём пищи</span><select name="slot">${slots.map(slot => `<option value="${slot.id}">${slot.name}</option>`).join('')}</select></label>
    `;
    openModal(quickMode ? 'Быстрое добавление' : 'Добавить продукт', `
      ${notice ? `<p class="food-entry-notice">${esc(notice)}</p>` : ''}
      <form id="foodEntryForm" class="food-entry-form">
        ${barcodeLocked ? lockedFields : quickMode ? quickFields : editableFields}
        <p class="form-error wide-field" id="foodEntryError"></p>
        <div class="modal-actions wide-field"><button type="button" class="btn" id="foodEntryCancel">Отмена</button><button type="submit" class="btn primary">Добавить в день</button></div>
      </form>
    `, true);
    const form = document.getElementById('foodEntryForm');
    const updateServingPreview = () => {
      if (!barcodeLocked) return;
      const grams = Number(form.elements.grams.value) || 0;
      const preview = document.getElementById('foodServingPreview');
      const values = [
        ['Ккал', macroValues.kcal], ['Белки', macroValues.protein], ['Жиры', macroValues.fat],
        ['Углеводы', macroValues.carbs], ['Клетчатка', macroValues.fiber]
      ];
      preview.innerHTML = `<span>Итого для порции ${num(grams)} г:</span>` + values.map(item =>
        `<strong>${item[0]} ${num(Math.round(item[1] * grams / 100 * 10) / 10)}${item[0] === 'Ккал' ? '' : ' г'}</strong>`
      ).join('');
    };
    document.getElementById('foodEntryCancel').addEventListener('click', closeModal);
    if (barcodeLocked) {
      const favoriteButton = document.getElementById('foodEntryFavorite');
      favoriteButton.addEventListener('click', () => {
        try {
          favorite = window.KBJU.FoodSearch.toggleFavorite(food, data, false);
          food.isFavorite = favorite;
          Storage.save(data);
          favoriteButton.classList.toggle('active', favorite);
          favoriteButton.textContent = favorite ? '★ Избранное' : '☆ В избранное';
          favoriteButton.setAttribute('aria-label', favorite ? 'Убрать из избранного' : 'Добавить в избранное');
        } catch (error) {
          showToast(error.message || 'Не удалось сохранить избранное');
        }
      });
      form.elements.grams.addEventListener('input', updateServingPreview);
      updateServingPreview();
    }
    if (!quickMode && !barcodeLocked) {
      document.getElementById('estimateFoodEntry').addEventListener('click', async event => {
        const button = event.currentTarget;
        const status = document.getElementById('foodEntryEstimateStatus');
        const name = String(form.elements.namedItem('name').value || '').trim();
        const brand = String(form.elements.namedItem('brand').value || '').trim();
        if (!name) {
          status.textContent = 'Сначала введите название продукта.';
          return;
        }
        if (!data.settings.geminiApiKey) {
          status.textContent = 'Добавьте API-ключ Gemini в настройках.';
          return;
        }
        button.disabled = true;
        status.textContent = 'Gemini оценивает значения на 100 г…';
        try {
          const nutrition = await window.KBJU.Gemini.estimateFoodNutrition(
            data.settings.geminiApiKey, data.settings.geminiModel, name, brand
          );
          if (!document.getElementById('foodEntryForm')) return;
          ['kcal', 'protein', 'fat', 'carbs', 'fiber'].forEach(field => {
            form.elements.namedItem(field).value = nutrition[field + '100'];
          });
          status.textContent = 'Заполнено приблизительными значениями Gemini. Сверьте их с упаковкой.';
        } catch (error) {
          status.textContent = error.message || 'Не удалось оценить пищевую ценность.';
        } finally {
          button.disabled = false;
        }
      });
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = new FormData(form);
      const name = quickMode || barcodeLocked ? String(food.name || '').trim() : String(values.get('name') || '').trim();
      const brand = quickMode || barcodeLocked ? String(food.brand || '') : String(values.get('brand') || '').trim();
      const barcode = quickMode || barcodeLocked ? String(food.barcode || '') : String(values.get('barcode') || '').trim();
      const grams = Number(values.get('grams'));
      const fields = ['kcal', 'protein', 'fat', 'carbs', 'fiber'];
      const per100 = {};
      if (!name) {
        document.getElementById('foodEntryError').textContent = 'Укажите название продукта.';
        return;
      }
      if (!Number.isFinite(grams) || grams <= 0) {
        document.getElementById('foodEntryError').textContent = 'Вес порции должен быть больше 0 г.';
        return;
      }
      if (quickMode || barcodeLocked) {
        fields.forEach(field => { per100[field] = Number(food[field + '100']) || 0; });
      } else {
        for (const field of fields) {
          const rawValue = String(values.get(field) || '').trim();
          const value = Number(rawValue);
          if (!rawValue || !Number.isFinite(value) || value < 0) {
            document.getElementById('foodEntryError').textContent = 'Заполните все показатели на 100 г корректными числами.';
            return;
          }
          per100[field] = value;
        }
      }
      const slot = String(values.get('slot'));
      const meal = {
        id: 'food_' + Date.now(),
        meal_type: slot, slot, name, grams,
        kcal: Math.round(per100.kcal * grams / 100 * 10) / 10,
        protein: Math.round(per100.protein * grams / 100 * 10) / 10,
        fat: Math.round(per100.fat * grams / 100 * 10) / 10,
        carbs: Math.round(per100.carbs * grams / 100 * 10) / 10,
        fiber: Math.round(per100.fiber * grams / 100 * 10) / 10,
        tags: [], brand, barcode, foodId: food.id || ''
      };
      if (food.emoji) meal.emoji = food.emoji;
      const save = () => {
        const day = Storage.ensureDay(data, window.KBJU.selectedDate);
        day.meals.push(meal);
        let historyError = '';
        try {
          const savedFood = window.KBJU.FoodSearch.remember({
            id: food.id, barcode, name, brand,
            kcal100: per100.kcal, protein100: per100.protein, fat100: per100.fat,
            carbs100: per100.carbs, fiber100: per100.fiber
          }, data);
          meal.foodId = savedFood.id;
        } catch (error) {
          historyError = error.message;
        }
        Storage.save(data);
        closeModal();
        render();
        showToast(historyError || 'Продукт добавлен в дневник');
      };
      if (window.KBJU.selectedDate !== todayKey()) {
        openConfirm('Вы добавляете «' + name + '» в дневник за ' + window.KBJU.selectedDate + ' — верно?', 'Отмена', 'Да, добавить', save);
      } else save();
    });
  }

  function openSimulator() {
    simulationItems = [];
    openModal('А что, если я съем это?', `
      <p class="simulator-intro">Песочница ничего не сохраняет в дневник, пока вы сами не нажмёте «Добавить это в день».</p>
      <form id="simulatorForm" class="manual-form simulator-form">
        <label class="wide-field"><span>Название (необязательно)</span><input name="name" placeholder="Например, творог"></label>
        <label><span>Граммы *</span><input name="grams" type="number" min="0.1" step="0.1"></label>
        <label><span>Ккал</span><input name="kcal" type="number" min="0" step="1" value="0"></label>
        <label><span>Белки, г</span><input name="protein" type="number" min="0" step="0.1" value="0"></label>
        <label><span>Жиры, г</span><input name="fat" type="number" min="0" step="0.1" value="0"></label>
        <label><span>Углеводы, г</span><input name="carbs" type="number" min="0" step="0.1" value="0"></label>
        <label><span>Клетчатка, г</span><input name="fiber" type="number" min="0" step="0.1" value="0"></label>
        <div class="modal-actions wide-field sim-form-actions"><button type="button" class="btn" id="simAddPosition">Добавить позицию в песочницу</button></div>
        <p class="form-error wide-field" id="simError"></p>
      </form>
      <div id="simItems" class="sim-items"></div>
      <div id="simComparison" class="sim-comparison"></div>
      <div class="sim-save-row"><label><span>Слот для добавления</span><select id="simSlot">${slots.map(slot => `<option value="${slot.id}">${slot.name}</option>`).join('')}</select></label></div>
      <div class="modal-actions"><button class="btn" id="simReset">Сбросить песочницу</button><button class="btn primary" id="simSave">Добавить это в день</button></div>
    `, true);
    const form = document.getElementById('simulatorForm');
    form.querySelectorAll('input').forEach(input => input.addEventListener('input', updateSimulator));
    document.getElementById('simAddPosition').addEventListener('click', () => {
      const item = readSimulatorDraft(true);
      if (!item) return;
      simulationItems.push(item);
      form.reset();
      ['kcal', 'protein', 'fat', 'carbs', 'fiber'].forEach(key => { form.elements[key].value = '0'; });
      document.getElementById('simError').textContent = '';
      updateSimulator();
    });
    document.getElementById('simItems').addEventListener('click', event => {
      const remove = event.target.closest('[data-sim-remove]');
      if (!remove) return;
      simulationItems.splice(Number(remove.dataset.simRemove), 1); updateSimulator();
    });
    document.getElementById('simReset').addEventListener('click', () => {
      simulationItems = []; form.reset();
      ['kcal', 'protein', 'fat', 'carbs', 'fiber'].forEach(key => { form.elements[key].value = '0'; });
      document.getElementById('simError').textContent = ''; updateSimulator();
    });
    document.getElementById('simSave').addEventListener('click', saveSimulationToDay);
    updateSimulator();
  }

  function readSimulatorDraft(showError) {
    const form = document.getElementById('simulatorForm');
    const fd = new FormData(form);
    const grams = Number(fd.get('grams'));
    if (!isFinite(grams) || grams <= 0) {
      if (showError) document.getElementById('simError').textContent = 'Чтобы добавить позицию, укажите граммы больше 0.';
      return null;
    }
    return {
      name: String(fd.get('name') || '').trim() || 'Гипотетическое блюдо',
      grams,
      kcal: Number(fd.get('kcal')) || 0,
      protein: Number(fd.get('protein')) || 0,
      fat: Number(fd.get('fat')) || 0,
      carbs: Number(fd.get('carbs')) || 0,
      fiber: Number(fd.get('fiber')) || 0
    };
  }

  function simulatorItems(includeDraft) {
    const items = simulationItems.slice();
    if (includeDraft) {
      const draft = readSimulatorDraft(false);
      if (draft) items.push(draft);
    }
    return items;
  }

  function updateSimulator() {
    const list = document.getElementById('simItems');
    const comparison = document.getElementById('simComparison');
    if (!list || !comparison) return;
    list.innerHTML = simulationItems.length ? '<h3>Позиции песочницы</h3>' + simulationItems.map((item, index) =>
      `<div class="sim-item"><span>${esc(item.name)} · ${num(item.grams)} г · ${num(item.kcal)} ккал</span><button class="text-btn danger" data-sim-remove="${index}">Убрать</button></div>`).join('') : '';
    const items = simulatorItems(true);
    const day = Storage.ensureDay(data, window.KBJU.selectedDate);
    const before = window.KBJU.Scoring.evaluate(window.KBJU.selectedDate, day, data.settings.goals);
    const projected = Object.assign({}, day, { meals: day.meals.concat(items.map((item, index) => Object.assign({}, item, { id: 'sim' + index, meal_type: 'snack', slot: 'snack' }))) });
    const after = window.KBJU.Scoring.evaluate(window.KBJU.selectedDate, projected, data.settings.goals);
    const old = before.totals, next = after.totals;
    const metrics = [['Ккал', old.kcal, next.kcal], ['Белок, г', old.protein, next.protein], ['Жиры, г', old.fat, next.fat],
      ['Углеводы, г', old.carbs, next.carbs], ['Клетчатка, г', old.fiber, next.fiber],
      ['Плотность, ккал/100 г', before.density, after.density], ['Итоговый балл', before.score + '/' + before.max, after.score + '/' + after.max]];
    comparison.innerHTML = '<h3>Было → станет</h3><div class="sim-metrics">' + metrics.map(row =>
      `<div><span>${row[0]}</span><strong>${row[1]} <b>→</b> ${row[2]}</strong></div>`).join('') + '</div>';
  }

  function saveSimulationToDay() {
    const items = simulatorItems(true);
    if (!items.length) { document.getElementById('simError').textContent = 'Сначала введите граммы блюда или добавьте позицию.'; return; }
    const slot = document.getElementById('simSlot').value;
    const meals = items.map((item, index) => Object.assign({}, item, {
      id: 'sim_saved_' + Date.now() + '_' + index, meal_type: slot, slot, tags: []
    }));
    const save = () => {
      const day = Storage.ensureDay(data, window.KBJU.selectedDate);
      day.meals = day.meals.concat(meals);
      Storage.save(data); closeModal(); render(); showToast('Позиции добавлены в дневник');
    };
    if (window.KBJU.selectedDate !== todayKey()) {
      openConfirm('Вы добавляете ' + items.length + ' поз. в слот «' + slots.find(item => item.id === slot).name + '» за ' + window.KBJU.selectedDate + ' — верно?', 'Отмена', 'Да, добавить', save);
    } else save();
  }

  async function copyDraft() {
    const day = Storage.ensureDay(data, window.KBJU.selectedDate);
    const text = 'Дата: ' + window.KBJU.selectedDate + '\n\nЧерновик дня:\n' + (day.draft || '') +
      '\n\nПожалуйста, посчитай КБЖУ в граммах для указанных блюд и верни JSON с полями mode, date, aiVolumeScore, aiVerdict и meals (slot, name, grams, kcal, protein, fat, carbs, fiber, tags).';
    try {
      await navigator.clipboard.writeText(text);
      showToast('Черновик скопирован');
    } catch (_) {
      const textarea = document.createElement('textarea'); textarea.value = text; document.body.appendChild(textarea);
      textarea.select();
      try { document.execCommand('copy'); showToast('Черновик скопирован'); } catch (_) { showToast('Не удалось открыть буфер'); }
      textarea.remove();
    }
  }

  function openModal(title, body, wide) {
    closeModal();
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'modalOverlay';
    overlay.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn modal-close" aria-label="Закрыть">×</button></div>
      <div class="modal-body">${body}</div>
    </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector('.modal-close').addEventListener('click', closeModal);
    overlay.addEventListener('click', event => { if (event.target === overlay) closeModal(); });
  }
  function closeModal() {
    if (window.KBJU.FoodSearch) window.KBJU.FoodSearch.stopScanner();
    if (photoRecognition) {
      try { photoRecognition.stop(); } catch (_) {}
      photoRecognition = null;
    }
    const modal = document.getElementById('modalOverlay');
    if (modal) modal.remove();
  }
  function openConfirm(message, cancelText, confirmText, onConfirm) {
    openModal('Подтверждение', `<p class="confirm-text">${esc(message)}</p><div class="modal-actions"><button class="btn" id="confirmCancel">${esc(cancelText)}</button><button class="btn danger-btn" id="confirmOk">${esc(confirmText)}</button></div>`);
    document.getElementById('confirmCancel').addEventListener('click', closeModal);
    document.getElementById('confirmOk').addEventListener('click', onConfirm);
  }

  function openJsonModal() {
    openModal('Вставить из чата (JSON)', `
      <div class="form-grid">
        <label class="wide-field"><span>JSON из Gemini</span><textarea id="jsonInput" rows="12" placeholder='{"mode":"day","date":"2026-12-20",...}'></textarea></label>
        <label><span>Режим при отсутствии mode</span><select id="modeSwitch"><option value="auto">Определить автоматически</option><option value="day">Целый день</option><option value="meal">Добавить к дню</option></select></label>
      </div>
      <div class="modal-actions"><button class="btn" id="parseJson">Разобрать</button><button class="btn primary" id="saveJsonDirect">Вставить как есть</button></div>
      <p class="form-error" id="jsonError"></p>
    `, true);
    function readJsonFromModal() {
      const parsed = window.KBJU.Parser.parse(document.getElementById('jsonInput').value);
      const chosen = document.getElementById('modeSwitch').value;
      if (chosen !== 'auto') parsed.mode = chosen;
      return parsed;
    }
    document.getElementById('parseJson').addEventListener('click', () => {
      try {
        openPreview(readJsonFromModal());
      } catch (error) {
        document.getElementById('jsonError').textContent = error.message;
      }
    });
    document.getElementById('saveJsonDirect').addEventListener('click', () => {
      try {
        saveParsed(readJsonFromModal());
      } catch (error) {
        document.getElementById('jsonError').textContent = error.message;
      }
    });
  }

  function openPreview(parsed, saveLabel) {
    openModal('Предпросмотр импорта', '', true);
    const body = document.querySelector('.modal-body');
    body.innerHTML = `
      <div class="preview-toolbar">
        <label><span>Дата</span><input type="date" id="previewDate" value="${esc(parsed.date)}"></label>
        <label><span>Режим</span><select id="previewMode"><option value="day" ${parsed.mode === 'day' ? 'selected' : ''}>Целый день</option><option value="meal" ${parsed.mode === 'meal' ? 'selected' : ''}>Добавить к дню</option></select></label>
        <label><span>Оценка объёма 0–10</span><input type="number" id="previewVolume" min="0" max="10" value="${parsed.aiVolumeScore === null ? '' : parsed.aiVolumeScore}"></label>
      </div>
      <label class="verdict-field"><span>Вердикт Gemini</span><textarea id="previewVerdict" rows="3">${esc(parsed.aiVerdict)}</textarea></label>
      <div class="preview-list" id="previewList">${previewListHtml(parsed.meals)}</div>
      <div class="modal-actions"><button class="btn" id="previewCancel">Отмена</button><button class="btn primary" id="previewSave">${esc(saveLabel || 'Сохранить')}</button></div>`;
    body.querySelector('#previewList').addEventListener('click', event => {
      const button = event.target.closest('[data-preview-remove]');
      if (!button) return;
      parsed.meals.splice(Number(button.dataset.previewRemove), 1);
      document.getElementById('previewList').innerHTML = previewListHtml(parsed.meals);
    });
    document.getElementById('previewCancel').addEventListener('click', closeModal);
    document.getElementById('previewSave').addEventListener('click', () => {
      const date = document.getElementById('previewDate').value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { showToast('Укажите дату в формате ГГГГ-ММ-ДД'); return; }
      parsed.date = date;
      parsed.mode = document.getElementById('previewMode').value;
      const volume = document.getElementById('previewVolume').value;
      parsed.aiVolumeScore = volume === '' ? null : Math.max(0, Math.min(10, Math.round(Number(volume))));
      parsed.aiVerdict = document.getElementById('previewVerdict').value;
      saveParsed(parsed);
    });
  }

  function previewListHtml(meals) {
    return slots.map(slot => {
      const items = meals.map((meal, index) => ({ meal, index })).filter(x => (x.meal.meal_type || x.meal.slot) === slot.id);
      return `<section class="preview-slot"><h3>${slot.name}</h3>${items.length ? items.map(x => `<article class="preview-meal">
        <div class="preview-meal-main"><div class="meal-name-row"><span class="meal-emoji" aria-hidden="true">${esc(getMealEmoji(x.meal))}</span><strong>${esc(x.meal.name)}</strong></div><div class="meal-meta">${x.meal.grams} г · ${x.meal.kcal} ккал · Б ${num(x.meal.protein)} · Ж ${num(x.meal.fat)} · У ${num(x.meal.carbs)} · Кл ${num(x.meal.fiber)}</div><div class="tags">${x.meal.tags.map(tag => `<span>${esc(tag)}</span>`).join('')}</div></div>
        <button class="text-btn danger" data-preview-remove="${x.index}">Удалить</button>
      </article>`).join('') : `<p class="empty-slot">Нет блюд</p>`}</section>`;
    }).join('');
  }

  function saveParsed(parsed) {
    const execute = () => {
      const day = Storage.ensureDay(data, parsed.date);
      if (parsed.mode === 'day') {
        day.meals = parsed.meals;
        day.aiVolumeScore = parsed.aiVolumeScore;
        day.aiVerdict = parsed.aiVerdict;
      } else {
        day.meals = day.meals.concat(parsed.meals);
        if (parsed.aiVerdict) day.aiVerdict = parsed.aiVerdict;
        if (parsed.aiVolumeScore !== null) day.aiVolumeScore = parsed.aiVolumeScore;
      }
      Storage.save(data);
      window.KBJU.selectedDate = parsed.date;
      tab = 'day';
      closeModal();
      render();
      showToast('День сохранён');
    };
    const day = data.days[parsed.date];
    if (parsed.mode === 'day' && day && day.meals && day.meals.length) {
      openConfirm('На ' + parsed.date + ' уже есть данные. Точно удалить прошлый день и заменить?', 'Отмена', 'Заменить', execute);
    } else if (parsed.mode === 'meal' && parsed.date !== todayKey()) {
      openConfirm('Вы записываете [' + parsed.meals.map(meal => slots.find(s => s.id === meal.slot).name).filter((v, i, a) => a.indexOf(v) === i).join(', ') + '] на ' + parsed.date + ' — верно?', 'Отмена', 'Да, записать', execute);
    } else execute();
  }

  function openManualModal(editMeal) {
    const meal = editMeal || { slot: 'breakfast', name: '', grams: '', kcal: '', protein: '', fat: '', carbs: '', fiber: '', tags: [] };
    openModal(editMeal ? 'Редактировать блюдо' : '+ Руками', `
      <form id="manualForm" class="manual-form">
        <label><span>Приём пищи</span><select name="slot">${slots.map(slot => `<option value="${slot.id}" ${meal.slot === slot.id ? 'selected' : ''}>${slot.name}</option>`).join('')}</select></label>
        <label class="wide-field"><span>Название блюда</span><input name="name" required value="${esc(meal.name)}" placeholder="Например, курица с гречкой"></label>
        <label><span>Граммы всей порции *</span><input name="grams" type="number" min="0.1" step="0.1" required value="${meal.grams}"></label>
        <label><span>Ккал всей порции *</span><input name="kcal" type="number" min="0" step="1" required value="${meal.kcal}"></label>
        <label><span>Белки, г *</span><input name="protein" type="number" min="0" step="0.1" required value="${meal.protein}"></label>
        <label><span>Жиры, г *</span><input name="fat" type="number" min="0" step="0.1" required value="${meal.fat}"></label>
        <label><span>Углеводы, г *</span><input name="carbs" type="number" min="0" step="0.1" required value="${meal.carbs}"></label>
        <label><span>Клетчатка, г *</span><input name="fiber" type="number" min="0" step="0.1" required value="${meal.fiber}"></label>
        <label class="wide-field"><span>Хештеги</span><input name="tags" value="${esc((meal.tags || []).join(' '))}" placeholder="#творог #банан"></label>
        <p class="form-error wide-field" id="manualError"></p>
        <div class="modal-actions wide-field"><button type="button" class="btn" id="manualCancel">Отмена</button><button type="submit" class="btn primary">Сохранить</button></div>
      </form>`, true);
    document.getElementById('manualCancel').addEventListener('click', closeModal);
    document.getElementById('manualForm').addEventListener('submit', event => {
      event.preventDefault();
      const form = event.currentTarget;
      const fd = new FormData(form);
      const grams = Number(fd.get('grams'));
      const name = String(fd.get('name')).trim();
      if (!name) { document.getElementById('manualError').textContent = 'Укажите название блюда.'; return; }
      if (!isFinite(grams) || grams <= 0) { document.getElementById('manualError').textContent = 'Граммы обязательны и должны быть больше 0.'; return; }
      const fields = ['kcal', 'protein', 'fat', 'carbs', 'fiber'];
      for (const field of fields) {
        const value = Number(fd.get(field));
        if (!isFinite(value) || value < 0) { document.getElementById('manualError').textContent = 'Заполните все числовые поля корректно.'; return; }
      }
      const tags = String(fd.get('tags')).split(/[,\s]+/).map(tag => tag.trim()).filter(Boolean).map(tag => tag.startsWith('#') ? tag : '#' + tag);
      const savedMeal = Object.assign({}, editMeal || {}, {
        id: editMeal ? editMeal.id : 'manual_' + Date.now(),
        meal_type: fd.get('slot'), slot: fd.get('slot'), name, grams,
        kcal: Number(fd.get('kcal')), protein: Number(fd.get('protein')), fat: Number(fd.get('fat')),
        carbs: Number(fd.get('carbs')), fiber: Number(fd.get('fiber')), tags
      });
      const execute = () => {
        const day = Storage.ensureDay(data, window.KBJU.selectedDate);
        if (editMeal) {
          const index = day.meals.findIndex(item => item.id === editMeal.id);
          if (index >= 0) day.meals[index] = savedMeal;
        } else day.meals.push(savedMeal);
        Storage.save(data); closeModal(); render(); showToast('Блюдо сохранено');
      };
      if (!editMeal && window.KBJU.selectedDate !== todayKey()) {
        openConfirm('Вы записываете ' + slots.find(slot => slot.id === savedMeal.slot).name + ' на ' + window.KBJU.selectedDate + ' — верно?', 'Отмена', 'Да, записать', execute);
      } else execute();
    });
  }

  function renderPlaceholder(id) {
    const names = { calendar: 'Календарь', recaps: 'Рекапы', weight: 'Вес' };
    return `<section class="placeholder card"><div class="placeholder-icon">${id === 'calendar' ? '▦' : id === 'recaps' ? '◎' : '⚖'}</div><h1>${names[id]}</h1><p>Будет добавлено в Слое 2/3</p></section>`;
  }

  function renderRecaps() {
    return '<div class="recaps-page">' + window.KBJU.Recaps.render(data, recapPeriod, recapAnchor) +
      window.KBJU.Quests.renderRecap(data) + '</div>';
  }

  function bindRecaps() {
    document.querySelectorAll('[data-recap-period]').forEach(button => button.addEventListener('click', () => {
      recapPeriod = button.dataset.recapPeriod; render();
    }));
    document.getElementById('recapPrev').addEventListener('click', () => shiftRecapPeriod(-1));
    document.getElementById('recapNext').addEventListener('click', () => shiftRecapPeriod(1));
    document.getElementById('copyRecap').addEventListener('click', () => {
      copyTextToClipboard(window.KBJU.Recaps.copyText(data, recapPeriod, recapAnchor), 'Рекап скопирован');
    });
    document.querySelectorAll('[data-recap-date]').forEach(button => button.addEventListener('click', () => {
      window.KBJU.selectedDate = button.dataset.recapDate;
      tab = 'day'; render();
    }));
  }

  function shiftRecapPeriod(amount) {
    recapAnchor = new Date(recapAnchor.getFullYear(), recapAnchor.getMonth(), recapAnchor.getDate(), 12);
    if (recapPeriod === 'week') recapAnchor.setDate(recapAnchor.getDate() + amount * 7);
    else if (recapPeriod === 'month') recapAnchor = new Date(recapAnchor.getFullYear(), recapAnchor.getMonth() + amount, 1, 12);
    else recapAnchor = new Date(recapAnchor.getFullYear() + amount, recapAnchor.getMonth(), 1, 12);
    render();
  }

  async function copyTextToClipboard(text, successMessage) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMessage);
    } catch (_) {
      const field = document.createElement('textarea');
      field.value = text; document.body.appendChild(field); field.select();
      try {
        if (document.execCommand('copy')) showToast(successMessage);
        else showToast('Не удалось скопировать текст');
      } catch (_) { showToast('Не удалось скопировать текст'); }
      field.remove();
    }
  }

  function bindWeight() {
    const form = document.getElementById('weightForm');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = new FormData(form);
      const date = String(values.get('date') || '');
      const kg = Number(values.get('kg'));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        document.getElementById('weightError').textContent = 'Укажите дату замера.';
        return;
      }
      if (!Number.isFinite(kg) || kg <= 0 || kg > 500) {
        document.getElementById('weightError').textContent = 'Вес должен быть числом больше 0 и не больше 500 кг.';
        return;
      }
      window.KBJU.Weight.save(data, { date, kg, note: values.get('note') }, weightEditingId);
      Storage.save(data);
      weightEditingId = null;
      render();
      showToast('Замер веса сохранён');
    });
    const cancel = document.getElementById('weightCancelEdit');
    if (cancel) cancel.addEventListener('click', () => { weightEditingId = null; render(); });
    document.querySelectorAll('[data-weight-edit]').forEach(button => button.addEventListener('click', () => {
      weightEditingId = button.dataset.weightEdit; render();
    }));
    document.querySelectorAll('[data-weight-delete]').forEach(button => button.addEventListener('click', () => {
      const id = button.dataset.weightDelete;
      openConfirm('Удалить выбранный замер веса?', 'Отмена', 'Удалить', () => {
        window.KBJU.Weight.remove(data, id);
        if (String(weightEditingId) === String(id)) weightEditingId = null;
        Storage.save(data); closeModal(); render(); showToast('Замер удалён');
      });
    }));
  }

  function renderCalendar() {
    const year = calendarDate.getFullYear(), month = calendarDate.getMonth();
    const monthName = window.KBJU.Calendar.monthNames[month];
    return `<section class="calendar-page">
      <div class="calendar-toolbar card">
        <button class="icon-btn" id="calendarPrev" aria-label="Предыдущий месяц">‹</button>
        <h1>${monthName.charAt(0).toLocaleUpperCase('ru-RU') + monthName.slice(1)} ${year}</h1>
        <button class="icon-btn" id="calendarNext" aria-label="Следующий месяц">›</button>
        <button class="btn" id="calendarToday">Сегодня</button>
      </div>
      ${window.KBJU.Calendar.renderMonth(data, year, month, data.settings.goals)}
      ${window.KBJU.Calendar.renderHeatmap(data, heatmapYear, data.settings.goals)}
    </section>`;
  }

  function bindCalendar() {
    document.getElementById('calendarPrev').addEventListener('click', () => {
      calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1, 12); render();
    });
    document.getElementById('calendarNext').addEventListener('click', () => {
      calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1, 12); render();
    });
    document.getElementById('calendarToday').addEventListener('click', () => {
      calendarDate = new Date(); heatmapYear = calendarDate.getFullYear(); render();
    });
    document.getElementById('heatmapYear').addEventListener('change', event => {
      const year = Number(event.target.value);
      if (year >= 1900 && year <= 2200) { heatmapYear = year; render(); }
    });
    document.querySelectorAll('[data-calendar-date]').forEach(button => button.addEventListener('click', () => {
      window.KBJU.selectedDate = button.dataset.calendarDate;
      tab = 'day'; render();
    }));
  }

  render();
  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));
  }
})();