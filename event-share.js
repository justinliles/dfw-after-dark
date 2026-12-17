/* Canonical sharing is independent of the listing filters, saved plans and current host. */
(function (root) {
  'use strict';
  const base = 'https://dfwdaily.midnightmeta.dev';
  const scriptUrl = '/event-share.js?v=20261217-share';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function eventPath(id) {
    return /^[a-z0-9][a-z0-9_-]*$/i.test(id || '') ? '/event/' + encodeURIComponent(id) : null;
  }
  function button(e) {
    if (!eventPath(e.id)) return '';
    return '<button class="dfw-share" type="button" data-event-share="' + esc(e.id) + '" data-event-title="' + esc(e.title) + '" aria-label="Share ' + esc(e.title) + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 15V3m-4 4 4-4 4 4M7 10H5a2 2 0 0 0-2 2v6a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-6a2 2 0 0 0-2-2h-2"/></svg> Share</button>';
  }
  async function shareEvent(browser, id, title) {
    const path = eventPath(id);
    if (!path) return {kind:'ignored'};
    const url = base + path;
    if (typeof browser.share === 'function') {
      try { await browser.share({title, url}); return {kind:'shared',url}; }
      catch (error) { if (error?.name === 'AbortError') return {kind:'cancelled'}; }
    }
    try {
      if (typeof browser.clipboard?.writeText === 'function') {
        await browser.clipboard.writeText(url);
        return {kind:'copied',url};
      }
    } catch {}
    return {kind:'manual',url};
  }
  const api = {base, scriptUrl, eventPath, button, shareEvent};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (!root.document) return;
  root.DFWShare = api;
  const doc = root.document;
  let status, dialog, resetTimer;
  function announce(message) {
    if (!status) {
      status = doc.createElement('div');
      status.className = 'dfw-share-status';
      status.setAttribute('role','status');
      doc.body.append(status);
    }
    root.clearTimeout(resetTimer);
    status.textContent = message;
    if (message) resetTimer = root.setTimeout(() => { status.textContent = ''; }, 3600);
  }
  function manual(url, opener) {
    if (!dialog) {
      dialog = doc.createElement('dialog');
      dialog.className = 'dfw-share-dialog';
      dialog.setAttribute('aria-labelledby','dfw-share-dialog-title');
      dialog.innerHTML = '<h2 id="dfw-share-dialog-title">Share this event</h2><p>Copy this event’s link to send it wherever you like.</p><label for="dfw-share-link">Event link</label><input id="dfw-share-link" type="url" readonly><form method="dialog"><button type="submit">Done</button></form>';
      doc.body.append(dialog);
    }
    const input = dialog.querySelector('input');
    input.value = url;
    if (typeof dialog.showModal !== 'function') { root.prompt('Copy this event link',url); return; }
    dialog.addEventListener('close', () => opener.focus(), {once:true});
    dialog.showModal();
    input.focus();
    input.select();
  }
  doc.addEventListener('click', async ev => {
    const control = ev.target?.closest?.('button[data-event-share]');
    if (!control || control.disabled) return;
    control.disabled = true;
    let result;
    try { result = await shareEvent(root.navigator,control.dataset.eventShare,control.dataset.eventTitle); }
    finally { control.disabled = false; }
    if (result.kind === 'copied') announce('Event link copied');
    if (result.kind === 'manual') manual(result.url,control);
  });
})(typeof window !== 'undefined' ? window : globalThis);
