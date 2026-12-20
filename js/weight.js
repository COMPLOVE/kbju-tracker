(function () {
  window.KBJU = window.KBJU || {};

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }
  function validEntries(data) {
    return (Array.isArray(data.weights) ? data.weights : []).filter(item =>
      item && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(Number(item.kg)) && Number(item.kg) > 0
    );
  }
  function dateLabel(key) {
    return window.KBJU.Scoring.formatDate(key, false);
  }
  function average(items) {
    return items.length ? items.reduce((sum, item) => sum + Number(item.kg), 0) / items.length : null;
  }
  function renderChart(items) {
    const points = items.slice(-24);
    if (!points.length) return '<div class="weight-chart-empty">Добавьте первый замер — график появится здесь.</div>';
    const width = 760, height = 250, left = 54, right = 26, top = 24, bottom = 46;
    const values = points.map(item => Number(item.kg));
    const min = Math.min.apply(null, values), max = Math.max.apply(null, values);
    const spread = Math.max(max - min, 1);
    const low = min - spread * .12, high = max + spread * .12;
    const plotWidth = width - left - right, plotHeight = height - top - bottom;
    const coords = points.map((item, index) => ({
      x: points.length === 1 ? left + plotWidth / 2 : left + index / (points.length - 1) * plotWidth,
      y: top + (high - Number(item.kg)) / (high - low) * plotHeight,
      item
    }));
    const grid = [0, 1, 2, 3].map(index => {
      const y = top + index / 3 * plotHeight;
      const value = high - index / 3 * (high - low);
      return '<line x1="' + left + '" y1="' + y + '" x2="' + (width - right) + '" y2="' + y + '" class="chart-grid-line"/>' +
        '<text x="' + (left - 8) + '" y="' + (y + 4) + '" text-anchor="end" class="chart-axis-label">' + value.toFixed(1) + '</text>';
    }).join('');
    const polyline = coords.map(point => point.x + ',' + point.y).join(' ');
    const circles = coords.map(point =>
      '<circle cx="' + point.x + '" cy="' + point.y + '" r="4" class="weight-point"><title>' +
      escapeHtml(dateLabel(point.item.date) + ' · ' + Number(point.item.kg).toFixed(1) + ' кг' + (point.item.note ? ' · ' + point.item.note : '')) +
      '</title></circle>'
    ).join('');
    const dateLabels = [0, Math.floor((points.length - 1) / 2), points.length - 1]
      .filter((index, i, all) => all.indexOf(index) === i)
      .map(index => {
        const point = coords[index];
        return '<text x="' + point.x + '" y="' + (height - 14) + '" text-anchor="middle" class="chart-axis-label">' +
          escapeHtml(point.item.date.slice(5).replace('-', '.')) + '</text>';
      }).join('');
    return '<svg class="weight-chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="График динамики веса">' +
      grid + '<polyline points="' + polyline + '" class="weight-line"/>' + circles + dateLabels + '</svg>';
  }
  function render(data, editingId) {
    const entries = validEntries(data);
    const ascending = entries.slice().sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
    const latest = ascending.length ? ascending[ascending.length - 1] : null;
    const previous = ascending.length > 1 ? ascending[ascending.length - 2] : null;
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const cutoff7 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6, 12);
    const cutoff30 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29, 12);
    const recent = entries.filter(item => {
      const date = new Date(item.date + 'T12:00:00');
      return date <= today && date >= cutoff30;
    });
    const last7 = recent.filter(item => new Date(item.date + 'T12:00:00') >= cutoff7);
    const min = entries.length ? Math.min.apply(null, entries.map(item => Number(item.kg))) : null;
    const max = entries.length ? Math.max.apply(null, entries.map(item => Number(item.kg))) : null;
    const editing = editingId ? entries.find(item => String(item.id) === String(editingId)) : null;
    const formDate = editing ? editing.date : window.KBJU.Storage.dateKeyLocal();
    const list = entries.slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
    const change = latest && previous ? Number(latest.kg) - Number(previous.kg) : null;
    return '<section class="weight-page">' +
      '<div class="weight-stats">' +
      stat('Текущий вес', latest ? Number(latest.kg).toFixed(1) + ' кг' : '—') +
      stat('К предыдущему', change === null ? '—' : (change > 0 ? '+' : '') + change.toFixed(1) + ' кг') +
      stat('Минимум / максимум', min === null ? '—' : min.toFixed(1) + ' / ' + max.toFixed(1) + ' кг') +
      stat('Средний за 7 дней', average(last7) === null ? '—' : average(last7).toFixed(1) + ' кг') +
      stat('Средний за 30 дней', average(recent) === null ? '—' : average(recent).toFixed(1) + ' кг') +
      '</div>' +
      '<div class="weight-layout"><section class="card weight-form-card"><h2>' + (editing ? 'Изменить замер' : 'Добавить замер') + '</h2>' +
      '<form id="weightForm" class="weight-form"><label><span>Дата</span><input name="date" type="date" required value="' + escapeHtml(formDate) + '"></label>' +
      '<label><span>Вес, кг</span><input name="kg" type="number" min="0.1" max="500" step="0.1" required value="' + (editing ? escapeHtml(Number(editing.kg).toFixed(1)) : '') + '" placeholder="Например, 72,5"></label>' +
      '<label class="weight-note-field"><span>Заметка (необязательно)</span><textarea name="note" rows="3">' + escapeHtml(editing ? editing.note || '' : '') + '</textarea></label>' +
      '<p id="weightError" class="form-error"></p><div class="modal-actions weight-form-actions">' +
      (editing ? '<button type="button" class="btn" id="weightCancelEdit">Отмена</button>' : '') +
      '<button class="btn primary" type="submit">' + (editing ? 'Сохранить изменения' : 'Добавить замер') + '</button></div></form></section>' +
      '<section class="card weight-chart-card"><div class="section-title"><h2>Динамика веса</h2><span class="muted-caption">Последние ' + Math.min(24, entries.length) + ' замеров</span></div>' +
      renderChart(ascending) + '</section></div>' +
      '<section class="card weight-list-card"><div class="section-title"><h2>История замеров</h2><span class="muted-caption">' + entries.length + ' всего</span></div>' +
      (list.length ? '<div class="weight-list">' + list.map(item =>
        '<article class="weight-entry"><div><strong>' + escapeHtml(dateLabel(item.date)) + '</strong><span>' + Number(item.kg).toFixed(1) + ' кг</span>' +
        (item.note ? '<p>' + escapeHtml(item.note) + '</p>' : '') + '</div><div class="weight-entry-actions">' +
        '<button class="text-btn" data-weight-edit="' + escapeHtml(item.id) + '">Изменить</button><button class="text-btn danger" data-weight-delete="' + escapeHtml(item.id) + '">Удалить</button></div></article>'
      ).join('') + '</div>' : '<p class="empty-slot">Замеров пока нет.</p>') + '</section></section>';
  }
  function stat(label, value) {
    return '<article class="card weight-stat"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></article>';
  }
  function save(data, entry, id) {
    const existingIndex = id ? data.weights.findIndex(item => String(item.id) === String(id)) : -1;
    const saved = {
      id: id || 'weight_' + Date.now(),
      date: entry.date,
      kg: Math.round(Number(entry.kg) * 10) / 10,
      note: String(entry.note || '').trim()
    };
    if (existingIndex >= 0) data.weights[existingIndex] = saved;
    else data.weights.push(saved);
    return saved;
  }
  function remove(data, id) {
    data.weights = data.weights.filter(item => String(item.id) !== String(id));
  }

  window.KBJU.Weight = { render, validEntries, save, remove };
})();
