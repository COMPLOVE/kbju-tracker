(function () {
  window.KBJU = window.KBJU || {};
  const API = 'https://api.github.com';
  const FILE = 'kbju_backup.json';

  function headers(token) {
    return {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json'
    };
  }
  function errorMessage(status) {
    if (status === 401 || status === 403) return 'Токен GitHub неверный или у него нет права gist.';
    if (status === 404) return 'Gist не найден. Проверьте его ID и доступ токена.';
    if (status === 0) return 'Нет соединения с интернетом. Локальные данные сохранены.';
    return 'GitHub вернул ошибку (' + status + '). Повторите попытку позже.';
  }
  async function request(url, token, options) {
    let response;
    try {
      response = await fetch(url, Object.assign({ headers: headers(token) }, options || {}));
    } catch (error) {
      throw new Error('Нет соединения с GitHub. Локальные данные сохранены.');
    }
    if (!response.ok) throw new Error(errorMessage(response.status));
    return response.status === 204 ? null : response.json();
  }
  async function getGist(token, gistId) {
    const gist = await request(API + '/gists/' + encodeURIComponent(gistId), token);
    const file = gist.files && gist.files[FILE];
    if (!file) throw new Error('В Gist не найден файл ' + FILE + '.');
    let content = file.content;
    if (file.truncated && file.raw_url) {
      const response = await fetch(file.raw_url, { headers: headers(token) });
      if (!response.ok) throw new Error(errorMessage(response.status));
      content = await response.text();
    }
    let data;
    try { data = JSON.parse(content); } catch (_) { throw new Error('Файл резервной копии в Gist содержит некорректный JSON.'); }
    const merged = window.KBJU.Storage.mergeDefaults(data);
    merged.updatedAt = data.updatedAt || '';
    return { data: merged, gist };
  }
  async function push(token, gistId, data) {
    if (!token) throw new Error('Введите GitHub Token перед синхронизацией.');
    const backup = JSON.parse(JSON.stringify(data));
    backup.myFoods = Array.isArray(backup.myFoods) ? backup.myFoods : [];
    delete backup.customFoods;
    if (backup.settings) {
      backup.settings.githubToken = '';
      backup.settings.githubGistId = '';
      backup.settings.geminiApiKey = '';
    }
    const content = JSON.stringify(backup, null, 2);
    const files = {}; files[FILE] = { content };
    const body = JSON.stringify({ description: 'КБЖУ-Трекер — резервная копия', public: false, files });
    const gist = gistId
      ? await request(API + '/gists/' + encodeURIComponent(gistId), token, { method: 'PATCH', body })
      : await request(API + '/gists', token, { method: 'POST', body });
    return { gistId: gist.id, updatedAt: backup.updatedAt, gist };
  }
  async function pull(token, gistId) {
    if (!token) throw new Error('Введите GitHub Token перед синхронизацией.');
    if (!gistId) throw new Error('Сначала отправьте архив в облако, чтобы создать Gist.');
    return getGist(token, gistId);
  }
  function timestamp(value) {
    const parsed = Date.parse(value || '');
    return Number.isFinite(parsed) ? parsed : 0;
  }
  function relativeDays(one, two) {
    return Math.floor(Math.abs(timestamp(one) - timestamp(two)) / 86400000);
  }
  window.KBJU.Sync = { push, pull, timestamp, relativeDays, FILE };
})();
