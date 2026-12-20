(() => {
  for (const entry of document.querySelectorAll('[data-promo-end]')) {
    const end = Date.parse(entry.dataset.promoEnd);
    if (!Number.isFinite(end) || Date.now() < end) continue;
    if (entry.hasAttribute('data-promo-home')) {
      entry.hidden = true;
    } else {
      const tickets = entry.querySelector('[data-promo-tickets]');
      const ended = entry.querySelector('[data-promo-ended]');
      if (tickets) tickets.hidden = true;
      if (ended) ended.hidden = false;
    }
  }
})();
