const $ = (id) => document.getElementById(id);

// ---------- tabs ----------

document.querySelectorAll('.tabs').forEach((tabbar) => {
  tabbar.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    tabbar.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const parent = tabbar.parentElement;
    tabbar.dataset && tabbar.querySelectorAll('.tab').forEach((t) => {
      const panel = parent.querySelector(`#${t.dataset.panel}`);
      if (panel) panel.classList.toggle('active', t === tab);
    });
  });
});

// ---------- headers editor ----------

function addHeaderRow(key = '', value = '') {
  const row = document.createElement('div');
  row.className = 'header-row';
  row.innerHTML = `
    <input class="header-key" placeholder="Header" value="">
    <input class="header-value" placeholder="Value" value="">
    <button class="remove-header" title="Remove">×</button>`;
  row.querySelector('.header-key').value = key;
  row.querySelector('.header-value').value = value;
  row.querySelector('.remove-header').addEventListener('click', () => row.remove());
  $('header-rows').appendChild(row);
}

$('add-header').addEventListener('click', () => addHeaderRow());

function getHeaders() {
  return [...document.querySelectorAll('.header-row')].map((row) => ({
    key: row.querySelector('.header-key').value,
    value: row.querySelector('.header-value').value,
  })).filter((h) => h.key.trim());
}

function setHeaders(headers) {
  $('header-rows').innerHTML = '';
  (headers || []).forEach((h) => addHeaderRow(h.key, h.value));
  if (!headers || !headers.length) addHeaderRow();
}

// ---------- JSON pretty print + coloring ----------

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightJson(text) {
  let pretty;
  try {
    pretty = JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return escapeHtml(text); // plain text fallback
  }
  return escapeHtml(pretty).replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
    (match, str, colon, bool) => {
      if (str) return colon ? `<span class="j-key">${str}</span>${colon}` : `<span class="j-str">${str}</span>`;
      if (bool) return `<span class="j-bool">${bool}</span>`;
      if (match === 'null') return `<span class="j-null">null</span>`;
      return `<span class="j-num">${match}</span>`;
    }
  );
}

// ---------- response rendering ----------

function badgeClass(status) {
  if (status >= 200 && status < 300) return 'ok';
  if (status >= 300 && status < 400) return 'redirect';
  return 'error';
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function renderResponse(result) {
  $('resp-placeholder').hidden = true;
  $('resp-content').hidden = false;

  const badge = $('resp-status');
  if (result.ok) {
    badge.textContent = `${result.status} ${result.statusText}`.trim();
    badge.className = `badge ${badgeClass(result.status)}`;
    $('resp-size').textContent = formatSize(result.size);
    $('resp-body').innerHTML = result.body ? highlightJson(result.body) : '(empty body)';
    $('resp-headers').innerHTML = Object.entries(result.headers)
      .map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`)
      .join('');
  } else {
    badge.textContent = 'Request failed';
    badge.className = 'badge neterr';
    $('resp-size').textContent = '—';
    $('resp-body').textContent = result.error;
    $('resp-headers').innerHTML = '';
  }
  $('resp-time').textContent = `${result.timeMs} ms`;
}

// ---------- history ----------

async function loadHistory() {
  const entries = await (await fetch('/api/history')).json();
  const list = $('history');
  list.innerHTML = '';
  for (const e of entries) {
    const item = document.createElement('div');
    item.className = 'history-item';
    const statusCls = e.status ? `s-${String(e.status)[0]}` : 's-err';
    const statusTxt = e.status ?? 'ERR';
    item.innerHTML = `
      <span class="m m-${e.request.method}">${e.request.method}</span>
      <span class="u"></span>
      <span class="s ${statusCls}">${statusTxt}</span>`;
    item.querySelector('.u').textContent = e.request.url.replace(/^https?:\/\//, '');
    item.title = e.request.url;
    item.addEventListener('click', () => restore(e));
    list.appendChild(item);
  }
}

function restore(entry) {
  $('method').value = entry.request.method;
  $('url').value = entry.request.url;
  $('body').value = entry.request.body || '';
  setHeaders(entry.request.headers);
}

$('clear-history').addEventListener('click', async () => {
  await fetch('/api/history', { method: 'DELETE' });
  loadHistory();
});

// ---------- send ----------

async function send() {
  const url = $('url').value.trim();
  if (!url) return;

  const btn = $('send');
  btn.disabled = true;
  btn.textContent = '…';
  try {
    const method = $('method').value;
    const payload = {
      method,
      url,
      headers: getHeaders(),
      body: method === 'GET' ? '' : $('body').value,
    };
    const resp = await fetch('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    renderResponse(await resp.json());
    await loadHistory();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send';
  }
}

$('send').addEventListener('click', send);
$('url').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') send();
});

// ---------- init ----------

$('url').placeholder = `${location.origin}/mock/users`;
setHeaders([]);
loadHistory();
