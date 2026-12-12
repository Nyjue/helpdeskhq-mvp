// HelpDeskHQ frontend
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const STATUS_LABELS = { open: 'Open', 'in-progress': 'In progress', closed: 'Closed' };
const CATEGORY_LABELS = { hardware: 'Hardware', software: 'Software', network: 'Network', account: 'Account', other: 'Other' };

const state = {
  status: '',
  priority: '',
  category: '',
  assignee: 'any',
  q: '',
  sort: 'newest',
  openTicketId: null,
};

// ---------- helpers ----------

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 204) return null;
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`Server error (${res.status})`);
  }
  if (!res.ok) throw new Error((data.errors || ['Something went wrong']).join(', '));
  return data;
}

function escapeHtml(str = '') {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function timeAgo(iso) {
  const secs = Math.round((Date.now() - new Date(iso)) / 1000);
  if (secs < 60) return 'just now';
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function toast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function me() {
  return $('#me').value.trim();
}

// ---------- stats ----------

async function loadStats() {
  try {
    const s = await api('/tickets/stats');
    $('#stat-open').textContent = s.byStatus.open;
    $('#stat-progress').textContent = s.byStatus['in-progress'];
    $('#stat-high').textContent = s.openHighPriority;
    $('#stat-unassigned').textContent = s.unassigned;
    $('#stat-avg').textContent = s.avgResolutionHours === null ? '–' : formatHours(s.avgResolutionHours);
  } catch {
    // stats are nice-to-have; the list shows its own error
  }
}

function formatHours(h) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

// ---------- ticket list ----------

function buildQuery() {
  const params = new URLSearchParams();
  for (const key of ['status', 'priority', 'category', 'q', 'sort']) {
    if (state[key]) params.set(key, state[key]);
  }
  if (state.assignee === 'me') params.set('assignee', me());
  if (state.assignee === 'none') params.set('assignee', '');
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function isNote(n) {
  return n.type ? n.type === 'note' : n.author !== 'system';
}

function noteCount(t) {
  return (t.notes || []).filter(isNote).length;
}

function renderTicket(t) {
  const li = document.createElement('li');
  li.className = `ticket priority-${t.priority} status-${t.status}`;
  li.tabIndex = 0;
  li.dataset.id = t.id;
  li.innerHTML = `
    <div class="ticket-top">
      <h3>#${t.id} ${escapeHtml(t.title)}</h3>
      <div class="badges">
        ${t.priority === 'high' ? '<span class="badge p-high">High</span>' : ''}
        <span class="badge status-${t.status}">${STATUS_LABELS[t.status]}</span>
      </div>
    </div>
    ${t.description ? `<p class="desc">${escapeHtml(t.description)}</p>` : ''}
    <div class="meta">
      <span>${CATEGORY_LABELS[t.category] || 'Other'}</span>
      ${t.requester ? `<span>· from ${escapeHtml(t.requester)}</span>` : ''}
      <span>· ${timeAgo(t.updatedAt || t.createdAt)}</span>
      ${noteCount(t) ? `<span>· 💬 ${noteCount(t)}</span>` : ''}
      <span class="assignee-chip ${t.assignee ? '' : 'none'}">${t.assignee ? '👤 ' + escapeHtml(t.assignee) : 'Unassigned'}</span>
    </div>
  `;
  li.addEventListener('click', () => openDrawer(t.id));
  li.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') openDrawer(t.id);
  });
  return li;
}

function filtersActive() {
  return Boolean(state.status || state.priority || state.category || state.q || state.assignee !== 'any');
}

let loadCounter = 0;
async function loadTickets() {
  const myLoad = ++loadCounter;
  const list = $('#ticket-list');
  $('#load-error').hidden = true;
  $('#clear-filters-inline').hidden = !filtersActive();

  if (state.assignee === 'me' && !me()) {
    list.innerHTML = '';
    $('#empty').hidden = true;
    $('#result-count').textContent = 'Enter your username at the top to see your tickets.';
    return;
  }

  try {
    const tickets = await api(`/tickets${buildQuery()}`);
    if (myLoad !== loadCounter) return; // a newer request already finished
    list.innerHTML = '';
    tickets.forEach((t) => list.appendChild(renderTicket(t)));
    $('#empty').hidden = tickets.length > 0;
    $('#result-count').textContent = `${tickets.length} ticket${tickets.length === 1 ? '' : 's'}`;
  } catch (err) {
    if (myLoad !== loadCounter) return;
    list.innerHTML = '';
    $('#load-error').textContent = `Couldn't load tickets: ${err.message}`;
    $('#load-error').hidden = false;
  }
}

function refresh() {
  loadTickets();
  loadStats();
}

function setStatusTab(status) {
  state.status = status;
  $$('.tabs button').forEach((b) => {
    const active = b.dataset.status === status;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', active);
  });
}

function clearFilters() {
  setStatusTab('');
  state.priority = state.category = state.q = '';
  state.assignee = 'any';
  $('#filter-priority').value = '';
  $('#filter-category').value = '';
  $('#filter-assignee').value = 'any';
  $('#search').value = '';
  loadTickets();
}

// ---------- create ----------

$('#ticket-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const err = $('#form-error');
  err.hidden = true;

  const body = Object.fromEntries(new FormData(form));
  if (!body.title.trim()) {
    err.textContent = 'Please enter a title.';
    err.hidden = false;
    form.title.focus();
    return;
  }

  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    const ticket = await api('/tickets', { method: 'POST', body: JSON.stringify(body) });
    form.reset();
    toast(`Ticket #${ticket.id} created`);
    refresh();
  } catch (error) {
    err.textContent = error.message;
    err.hidden = false;
  } finally {
    btn.disabled = false;
  }
});

// ---------- detail drawer ----------

const drawer = $('#drawer');
const backdrop = $('#drawer-backdrop');
let lastFocused = null;

function renderNotes(notes = []) {
  $('#d-notes').innerHTML = notes
    .map(
      (n) => `
      <li class="${isNote(n) ? 'note' : 'event'}">
        <span class="when">${n.author === 'system' ? '' : `<strong>${escapeHtml(n.author)}</strong> · `}${timeAgo(n.createdAt)}</span>
        <p class="text">${escapeHtml(n.text)}</p>
      </li>`
    )
    .join('');
}

function fillDrawer(t) {
  $('#d-heading').textContent = `Ticket #${t.id}`;
  const f = $('#edit-form');
  for (const name of ['title', 'description', 'status', 'priority', 'requester', 'assignee']) {
    f[name].value = t[name] || '';
  }
  f.category.value = t.category || 'other';
  renderNotes(t.notes);
}

async function openDrawer(id) {
  try {
    const ticket = await api(`/tickets/${id}`);
    state.openTicketId = id;
    lastFocused = document.activeElement;
    fillDrawer(ticket);
    $('#edit-error').hidden = true;
    backdrop.hidden = false;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    $('#edit-form').title.focus();
  } catch (err) {
    toast(err.message, 'error');
    refresh();
  }
}

function closeDrawer() {
  state.openTicketId = null;
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  backdrop.hidden = true;
  if (lastFocused) lastFocused.focus();
}

$('#d-close').addEventListener('click', closeDrawer);
backdrop.addEventListener('click', closeDrawer);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.openTicketId) closeDrawer();
});

$('#assign-me').addEventListener('click', () => {
  if (!me()) {
    toast('Enter your username at the top first', 'error');
    $('#me').focus();
    return;
  }
  $('#edit-form').assignee.value = me();
});

$('#edit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const err = $('#edit-error');
  err.hidden = true;
  const body = Object.fromEntries(new FormData(form));
  if (!body.title.trim()) {
    err.textContent = 'Title can\'t be empty.';
    err.hidden = false;
    return;
  }
  body.updatedBy = me();
  try {
    const ticket = await api(`/tickets/${state.openTicketId}`, { method: 'PATCH', body: JSON.stringify(body) });
    fillDrawer(ticket);
    toast('Changes saved');
    refresh();
  } catch (error) {
    err.textContent = error.message;
    err.hidden = false;
  }
});

$('#note-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = e.target.text.value.trim();
  if (!text) return;
  try {
    const ticket = await api(`/tickets/${state.openTicketId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ text, author: me() }),
    });
    e.target.reset();
    renderNotes(ticket.notes);
    loadTickets();
  } catch (error) {
    toast(error.message, 'error');
  }
});

$('#d-delete').addEventListener('click', async () => {
  const id = state.openTicketId;
  if (!confirm(`Delete ticket #${id}? This can't be undone.`)) return;
  try {
    await api(`/tickets/${id}`, { method: 'DELETE' });
    closeDrawer();
    toast(`Ticket #${id} deleted`);
    refresh();
  } catch (error) {
    toast(error.message, 'error');
  }
});

// ---------- filters & toolbar ----------

$$('.tabs button').forEach((b) =>
  b.addEventListener('click', () => {
    setStatusTab(b.dataset.status);
    loadTickets();
  })
);

$('#search').addEventListener(
  'input',
  debounce((e) => {
    state.q = e.target.value.trim();
    loadTickets();
  }, 250)
);

$('#sort').addEventListener('change', (e) => {
  state.sort = e.target.value;
  loadTickets();
});

$('#filter-priority').addEventListener('change', (e) => {
  state.priority = e.target.value;
  loadTickets();
});
$('#filter-category').addEventListener('change', (e) => {
  state.category = e.target.value;
  loadTickets();
});
$('#filter-assignee').addEventListener('change', (e) => {
  state.assignee = e.target.value;
  loadTickets();
});

$('#clear-filters').addEventListener('click', clearFilters);
$('#clear-filters-inline').addEventListener('click', clearFilters);

// Stat cards double as quick filters
$$('[data-filter-status]').forEach((el) =>
  el.addEventListener('click', () => {
    clearFilters();
    setStatusTab(el.dataset.filterStatus);
    loadTickets();
  })
);
$('[data-filter-priority]').addEventListener('click', () => {
  clearFilters();
  state.priority = 'high';
  $('#filter-priority').value = 'high';
  state.sort = 'oldest';
  $('#sort').value = 'oldest';
  loadTickets();
});
$('[data-filter-unassigned]').addEventListener('click', () => {
  clearFilters();
  state.assignee = 'none';
  $('#filter-assignee').value = 'none';
  loadTickets();
});

// Remember who "me" is on this browser
try {
  $('#me').value = localStorage.getItem('hdq-me') || '';
} catch {
  /* storage unavailable */
}
$('#me').addEventListener('change', () => {
  try {
    localStorage.setItem('hdq-me', me());
  } catch {
    /* storage unavailable */
  }
  if (state.assignee === 'me') loadTickets();
});

// ---------- start ----------

async function showVersion() {
  try {
    const h = await api('/health');
    $('#version').textContent = `v${h.version} · ${h.storage} storage`;
  } catch {
    /* ignore */
  }
}

$('#ticket-list').innerHTML = '<li class="skeleton"></li><li class="skeleton"></li><li class="skeleton"></li>';
refresh();
showVersion();
