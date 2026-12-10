// background.js — service worker. Stores collected restaurant leads in
// chrome.storage.local, deduped by ordering_url. Also drives the badge count
// for the current tab so the user can see at a glance whether the site they're
// on is an iOrders-powered restaurant.

const STORAGE_KEY = 'iorders_leads';

async function getLeads() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || [];
}

async function saveLeads(leads) {
  await chrome.storage.local.set({ [STORAGE_KEY]: leads });
}

// Merge new leads into storage, deduping by ordering_url (the stable id of an
// iOrders location). A re-scan of the same site updates address/phone if they
// changed, but never creates a duplicate row.
async function mergeLeads(newLeads) {
  const existing = await getLeads();
  const byUrl = new Map(existing.map((l) => [l.ordering_url, l]));
  let added = 0;
  for (const lead of newLeads) {
    if (!lead.ordering_url) continue;
    const prev = byUrl.get(lead.ordering_url);
    if (!prev) {
      byUrl.set(lead.ordering_url, lead);
      added++;
    } else {
      // Update mutable fields, keep first_seen.
      byUrl.set(lead.ordering_url, {
        ...prev,
        name: lead.name || prev.name,
        address: lead.address || prev.address,
        phone: lead.phone || prev.phone,
        maps_url: lead.maps_url || prev.maps_url,
        source_url: lead.source_url || prev.source_url,
        last_seen: lead.detected_at,
      });
    }
  }
  await saveLeads([...byUrl.values()]);
  return { total: byUrl.size, added };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'IORDERS_DETECTED') {
    mergeLeads(msg.payload.leads || [])
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true; // async
  }

  if (msg.type === 'IORDERS_BADGE') {
    const count = Number(msg.count) || 0;
    const tabId = sender.tab && sender.tab.id;
    if (tabId != null) {
      chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : '' });
      chrome.action.setBadgeBackgroundColor({ tabId, color: '#2e6be6' });
    }
    return false;
  }
});

// Open the popup's storage when the action icon is clicked (fallback if popup
// fails to load — keeps collected data accessible).
chrome.runtime.onInstalled.addListener(() => {
  console.log('iOrders Extractor installed.');
});