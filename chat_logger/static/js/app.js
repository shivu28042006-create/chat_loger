'use strict';

// ── State ─────────────────────────────────────────────────────
let currentSessionId = null;

// ── Init ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadSessions();
  loadStats();

  document.getElementById('newSessionName').addEventListener('keydown', e => {
    if (e.key === 'Enter') createSession();
  });
  document.getElementById('searchInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') searchMessages();
  });
});

// ── Sessions ──────────────────────────────────────────────────
async function loadSessions() {
  try {
    const data = await api('/api/sessions');
    renderSessionList(data);
  } catch (e) {
    console.error(e);
  }
}

function renderSessionList(sessions) {
  const list = document.getElementById('sessionList');
  if (!sessions.length) {
    list.innerHTML = '<div class="empty-hint">No sessions yet.</div>';
    return;
  }
  list.innerHTML = sessions.map(s => `
    <div class="session-item ${s.id === currentSessionId ? 'active' : ''}"
         onclick="openSession(${s.id})" id="si-${s.id}">
      <div class="s-name">${escHtml(s.name)}</div>
      <div class="s-meta">${s.message_count} msg · ${fmtDate(s.created_at)}</div>
    </div>
  `).join('');
}

async function createSession() {
  const inp = document.getElementById('newSessionName');
  const name = inp.value.trim();
  if (!name) { toast('Enter a session name'); return; }
  try {
    const s = await api('/api/sessions', 'POST', { name });
    inp.value = '';
    await loadSessions();
    await loadStats();
    openSession(s.id);
    toast('Session created');
  } catch (e) { toast('Error creating session', true); }
}

async function openSession(id) {
  currentSessionId = id;
  showView('chat');

  // Highlight active
  document.querySelectorAll('.session-item').forEach(el => el.classList.remove('active'));
  const item = document.getElementById(`si-${id}`);
  if (item) item.classList.add('active');

  try {
    const data = await api(`/api/sessions/${id}`);
    document.getElementById('chatTitle').textContent = data.name;
    document.getElementById('chatMeta').textContent =
      `${data.message_count} messages · created ${fmtDate(data.created_at)}`;
    renderMessages(data.messages);
    scrollToBottom();
  } catch (e) { toast('Error loading session', true); }
}

async function renameSession() {
  if (!currentSessionId) return;
  const name = prompt('New session name:');
  if (!name || !name.trim()) return;
  try {
    const s = await api(`/api/sessions/${currentSessionId}`, 'PUT', { name: name.trim() });
    document.getElementById('chatTitle').textContent = s.name;
    await loadSessions();
    toast('Session renamed');
  } catch (e) { toast('Error renaming', true); }
}

async function deleteSession() {
  if (!currentSessionId) return;
  if (!confirm('Delete this session and all its messages?')) return;
  try {
    await api(`/api/sessions/${currentSessionId}`, 'DELETE');
    currentSessionId = null;
    showView('dashboard');
    await loadSessions();
    await loadStats();
    toast('Session deleted');
  } catch (e) { toast('Error deleting', true); }
}

// ── Messages ──────────────────────────────────────────────────
function renderMessages(messages) {
  const area = document.getElementById('messagesArea');
  if (!messages.length) {
    area.innerHTML = '<div class="empty-hint">No messages yet. Add one below.</div>';
    return;
  }
  area.innerHTML = messages.map(m => msgHtml(m)).join('');
}

function msgHtml(m) {
  return `
    <div class="msg-bubble ${m.role}" id="msg-${m.id}">
      <div class="msg-inner">${escHtml(m.content)}</div>
      <div class="msg-footer">
        <span class="msg-role">${m.role}</span>
        <span class="msg-time">${fmtDate(m.timestamp)}</span>
        <button class="msg-delete" title="Delete" onclick="deleteMessage(${m.id})">✕</button>
      </div>
    </div>
  `;
}

async function sendMessage() {
  if (!currentSessionId) return;
  const role    = document.getElementById('roleSelect').value;
  const content = document.getElementById('msgContent').value.trim();
  if (!content) { toast('Type a message first'); return; }

  try {
    const m = await api(`/api/sessions/${currentSessionId}/messages`, 'POST',
                        { role, content });
    const area = document.getElementById('messagesArea');
    const hint = area.querySelector('.empty-hint');
    if (hint) hint.remove();

    area.insertAdjacentHTML('beforeend', msgHtml(m));
    document.getElementById('msgContent').value = '';
    scrollToBottom();

    // Update sidebar meta
    await loadSessions();
    await loadStats();
  } catch (e) { toast('Error sending message', true); }
}

function handleEnter(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

async function deleteMessage(id) {
  if (!confirm('Delete this message?')) return;
  try {
    await api(`/api/messages/${id}`, 'DELETE');
    const el = document.getElementById(`msg-${id}`);
    if (el) el.remove();
    await loadSessions();
    await loadStats();
    toast('Message deleted');
  } catch (e) { toast('Error deleting message', true); }
}

// ── Stats ─────────────────────────────────────────────────────
async function loadStats() {
  try {
    const s = await api('/api/stats');
    document.getElementById('statSessions').textContent = s.total_sessions;
    document.getElementById('statMessages').textContent = s.total_messages;
  } catch (e) {}
}

// ── Search ────────────────────────────────────────────────────
async function searchMessages() {
  const q = document.getElementById('searchInput').value.trim();
  if (!q) return;
  showView('search');
  try {
    const results = await api(`/api/search?q=${encodeURIComponent(q)}`);
    const area = document.getElementById('searchResults');
    if (!results.length) {
      area.innerHTML = `<div class="empty-hint">No results for "${escHtml(q)}"</div>`;
      return;
    }
    area.innerHTML = results.map(m => `
      <div class="msg-bubble ${m.role}">
        <div class="msg-inner">${highlight(escHtml(m.content), q)}</div>
        <div class="msg-footer">
          <span class="msg-role">${m.role}</span>
          <span class="msg-time">Session #${m.session_id} · ${fmtDate(m.timestamp)}</span>
        </div>
      </div>
    `).join('');
  } catch (e) { toast('Search error', true); }
}

function closeSearch() {
  document.getElementById('searchInput').value = '';
  if (currentSessionId) showView('chat');
  else showView('dashboard');
}

// ── View management ───────────────────────────────────────────
function showView(name) {
  document.getElementById('dashboardView').classList.toggle('hidden', name !== 'dashboard');
  document.getElementById('chatView').classList.toggle('hidden', name !== 'chat');
  document.getElementById('searchView').classList.toggle('hidden', name !== 'search');
}

// ── Helpers ───────────────────────────────────────────────────
async function api(url, method = 'GET', body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function highlight(html, q) {
  const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')})`, 'gi');
  return html.replace(re, '<mark style="background:#00e5a030;color:#00e5a0;border-radius:2px">$1</mark>');
}

function fmtDate(str) {
  const d = new Date(str);
  return isNaN(d) ? str : d.toLocaleDateString('en-GB', { day:'2-digit', month:'short' }) +
         ' ' + d.toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit' });
}

function scrollToBottom() {
  const a = document.getElementById('messagesArea');
  if (a) a.scrollTop = a.scrollHeight;
}

let _toastTimer;
function toast(msg, err = false) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.borderColor = err ? 'var(--accent2)' : 'var(--accent)';
  el.style.color       = err ? 'var(--accent2)' : 'var(--accent)';
  el.classList.remove('hidden');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.add('hidden'), 2500);
}
