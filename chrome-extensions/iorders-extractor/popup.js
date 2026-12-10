// popup.js — reads collected leads from storage, renders the list, and wires
// the Scan / Export / Clear actions.

const STORAGE_KEY = 'iorders_leads';
const $ = (id) => document.getElementById(id);

function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function leadsToCsv(leads) {
  const cols = ['name', 'address', 'phone', 'ordering_url', 'maps_url', 'source_url', 'first_seen', 'last_seen'];
  const header = cols.join(',');
  const rows = leads.map((l) => cols.map((c) => csvEscape(l[c])).join(','));
  return [header, ...rows].join('\n');
}

function downloadCsv(leads) {
  const csv = leadsToCsv(leads);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `iorders-restaurants-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderList(leads) {
  const list = $('list');
  $('count').textContent = `${leads.length} collected`;

  if (leads.length === 0) {
    list.innerHTML = '<div class="empty">No restaurants collected yet.<br>Browse restaurant websites and the extension will detect iOrders-powered ones.</div>';
    return;
  }

  list.innerHTML = leads
    .map(
      (l) => `
      <div class="lead">
        <div class="lead-name">${escapeHtml(l.name || 'Unknown')}</div>
        <div class="lead-meta">${escapeHtml(l.address || 'No address')}</div>
        <div class="lead-meta">${escapeHtml(l.phone || '')}</div>
        <a class="lead-url" href="${escapeHtml(l.ordering_url)}" target="_blank" rel="noopener">${escapeHtml(l.ordering_url)}</a>
      </div>`
    )
    .join('');
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showStatus(msg, kind) {
  const el = $('status');
  el.textContent = msg;
  el.className = 'status ' + kind;
  el.hidden = false;
  setTimeout(() => {
    el.hidden = true;
  }, 3000);
}

async function getLeads() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || [];
}

async function refresh() {
  const leads = await getLeads();
  renderList(leads);
}

// Scan the active tab on demand (re-injects the content script).
async function scanActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
    });
    showStatus('Scan complete.', 'ok');
  } catch (e) {
    showStatus('Cannot scan this page (protected by browser).', 'err');
  }
  // Give the content script a moment to send its message, then refresh.
  setTimeout(refresh, 600);
}

document.addEventListener('DOMContentLoaded', () => {
  refresh();
  $('rescan').addEventListener('click', scanActiveTab);
  $('export').addEventListener('click', async () => {
    const leads = await getLeads();
    if (leads.length === 0) {
      showStatus('Nothing to export yet.', 'warn');
      return;
    }
    downloadCsv(leads);
    showStatus(`Exported ${leads.length} restaurants.`, 'ok');
  });
  $('clear').addEventListener('click', async () => {
    if (!confirm('Clear all collected restaurants? This cannot be undone.')) return;
    await chrome.storage.local.remove(STORAGE_KEY);
    refresh();
    showStatus('Cleared.', 'ok');
  });
});

// Live-refresh when a new lead arrives while the popup is open.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'IORDERS_DETECTED') refresh();
});