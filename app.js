/* Out & About DFW
   Reads data/events.json and data/places.json (schema unchanged) and renders a rolling 7-day guide.
   Add ?preview=YYYY-MM-DD (or YYYY-MM-DDTHH:mm) to the URL to see the page as of another date. */
(() => {
  'use strict';

  const TZ = 'America/Chicago';
  const WINDOW_DAYS = 7;
  const DEFAULT_DURATION_MS = 3 * 60 * 60 * 1000;

  const CATEGORY_COLORS = {
    'Music & Jazz': 'pink',
    'Art & Culture': 'amber',
    'Books & Shops': 'mint',
    'Pets & Animals': 'sky',
    'Markets & Festivals': 'coral',
    'Games & Play': 'violet'
  };
  const COLOR_ORDER = ['pink', 'amber', 'mint', 'sky', 'violet', 'coral'];

  const loc = window.DFWLocations;
  const params = new URLSearchParams(location.search);
  const state = {
    events: [], places: [],
    day: 'all', category: 'all', area: loc.slug(params.get('city')) || 'all', county: loc.slug(loc.countyName(params.get('county'))) || 'all', q: '', savedOnly: params.get('saved') === '1',
    page: 1, pageSize: 6, family: params.get('family') === '1', pets: params.get('pets') === '1', age: ''
  };

  const organizerLayout = matchMedia('(max-width:760px)');
  // The map is a temporary surface; remember only the preferred event-list style.
  const VIEW_KEY = 'dfw-event-view-v1';
  function readListView() {
    try { return localStorage.getItem(VIEW_KEY) === 'compact' ? 'compact' : 'list'; }
    catch { return 'list'; }
  }
  let listView = readListView();
  const listPageSize = (view = listView, mobile = organizerLayout.matches) => (mobile ? 8 : state.pageSize) * (view === 'compact' ? 2 : 1);
  const organizerCard = '<aside class="dfw-organizer-card" aria-label="For organizers"><p>Hosting something in DFW?</p><div><a href="/submit-event/">Submit your event</a><a href="/advertise/">Advertise with us</a></div></aside>';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const isHttps = (u) => typeof u === 'string' && /^https:\/\//i.test(u);

  /* ---------- time ---------- */
  const fmt = (opts, locale = 'en-US') => new Intl.DateTimeFormat(locale, { timeZone: TZ, ...opts });
  const F = {
    parts: fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }),
    time: fmt({ hour: 'numeric', minute: '2-digit' }),
    wdShort: fmt({ weekday: 'short' }),
    wdLong: fmt({ weekday: 'long' }),
    monShort: fmt({ month: 'short' }),
    monLong: fmt({ month: 'long' }),
    dayNum: fmt({ day: 'numeric' })
  };

  function previewNow() {
    const p = new URLSearchParams(location.search).get('preview');
    if (!p) return null;
    const d = new Date(/T/.test(p) ? `${p}:00-06:00` : `${p}T09:00:00-06:00`);
    return Number.isNaN(+d) ? null : d;
  }
  const PREVIEW = previewNow();
  const now = () => PREVIEW || new Date();

  const keyOf = (date) => {
    const p = Object.fromEntries(F.parts.formatToParts(date).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  };
  const keyToDate = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 18)); };
  const addDays = (key, n) => { const d = keyToDate(key); d.setUTCDate(d.getUTCDate() + n); return keyOf(d); };
  const windowKeys = () => { const t = keyOf(now()); return Array.from({ length: WINDOW_DAYS }, (_, i) => addDays(t, i)); };

  function eventKeys(e) {
    const s = keyOf(new Date(e.start));
    const end = keyOf(new Date(e.end || e.start));
    const out = [];
    for (let k = s; k <= end && out.length < 62; k = addDays(k, 1)) out.push(k);
    return out;
  }

  function timeLabel(e) {
    if (e.timeTBD) return e.timeNote || 'Hours: See organizer';
    const s = new Date(e.start);
    if (Number.isNaN(+s)) return 'Check organizer';
    const hasEnd = !e.endTBD && e.end && !Number.isNaN(+new Date(e.end));
    if (!hasEnd) return F.time.format(s);
    const en = new Date(e.end);
    if (keyOf(s) === keyOf(en)) {
      try { return F.time.formatRange(s, en); } catch { return `${F.time.format(s)} – ${F.time.format(en)}`; }
    }
    return `${F.wdShort.format(s)} ${F.time.format(s)} – ${F.wdShort.format(en)} ${F.time.format(en)}`;
  }

  function dayTitle(key) {
    const t = keyOf(now());
    const d = keyToDate(key);
    const name = `${F.wdLong.format(d)}, ${F.monLong.format(d)} ${F.dayNum.format(d)}`;
    if (key === t) return { title: 'Today', sub: name };
    if (key === addDays(t, 1)) return { title: 'Tomorrow', sub: name };
    return { title: F.wdLong.format(d), sub: `${F.monLong.format(d)} ${F.dayNum.format(d)}` };
  }

  /* ---------- data prep ---------- */
  function prepare(raw) {
    const keys = windowKeys();
    const today = keys[0];
    const t = now();
    // A malformed source record must not crash the entire event feed.
    return raw.filter(e => typeof e.start === 'string' && Number.isFinite(Date.parse(e.start)) && (!e.end || Number.isFinite(Date.parse(e.end)))).map((e) => {
      const start = new Date(e.start);
      const end = e.end ? new Date(e.end) : new Date(+start + DEFAULT_DURATION_MS);
      return { ...e, category: e.category === 'Outdoors' ? 'Outdoors & Nature' : e.category, _family: window.DFWFamily.assess(e), _start: start, _end: end, _keys: eventKeys(e), _today: today };
    }).filter((e) => !Number.isNaN(+e._start) && e._end >= t && e._keys.some((k) => keys.includes(k)))
      .map((e) => ({ ...e, _first: e._keys.find((k) => k >= today) || e._keys[0], _multi: e._keys.length > 1 }))
      .sort((a, b) => a._start - b._start);
  }

  const catColor = (cat) => `var(--c-${CATEGORY_COLORS[cat] || COLOR_ORDER[hash(cat) % COLOR_ORDER.length]})`;
  function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

  function matches(e, skip) {
    if (skip !== 'day' && state.day !== 'all' && !e._keys.includes(state.day)) return false;
    if (skip !== 'category' && state.category !== 'all' && e.category !== state.category) return false;
    if (state.area !== 'all' && loc.slug(e.area) !== state.area) return false;
    if (state.county !== 'all' && loc.slug(e._county) !== state.county) return false;
    if (state.family && !window.DFWFamily.qualifies(e._family, state.age)) return false;
    if (state.pets && !(e.petPolicy?.allowed === true && isHttps(e.petPolicy.sourceUrl))) return false;
    if (state.savedOnly && !window.DFWSaved.has(e.id)) return false;
    if (state.q && ![e.title, e.venue, e.area, e._county, e.description, e.category].join(' ').toLowerCase().includes(state.q)) return false;
    return true;
  }
  const filtered = (skip) => state.events.filter((e) => matches(e, skip));

  /* ---------- hero ---------- */
  function renderHero() {
    const el = $('heroNext');
    // Always use the same filters as the event list, including the selected date.
    const visible = filtered().slice().sort((a, b) => a._start - b._start);
    const next = visible.find((e) => !e.timeTBD && e._start > now())
      || visible.find((e) => !e.timeTBD)
      || visible[0];
    const n = visible.length;
    const selected = state.day !== 'all' ? dayTitle(state.day) : null;
    $('pulse').textContent = selected
      ? `${n} ${n === 1 ? 'plan' : 'plans'} for ${selected.sub}.`
      : (n ? `${n} verified ${n === 1 ? 'plan' : 'plans'} in the next seven days.` : 'New plans are on the way.');
    if (!next) {
      const label = selected ? `No matches for ${esc(selected.sub)}.` : 'The calendar is quiet right now.';
      el.innerHTML = `<div class="quiet"><strong>${label}</strong><p>Choose another day or try clearing your filters.</p></div>`;
      return;
    }
    const today = keyOf(now());
    const live = !selected && next._start <= now() && next._end >= now();
    let when;
    if (next.timeTBD) when = next.timeNote || 'Hours: See organizer';
    else if (selected) when = `${selected.title} · ${F.time.format(next._start)}`;
    else if (live) when = 'Happening now';
    else if (next._first === today) when = `Today at ${F.time.format(next._start)}`;
    else if (next._first === addDays(today, 1)) when = `Tomorrow at ${F.time.format(next._start)}`;
    else when = `${F.wdLong.format(next._start)} at ${F.time.format(next._start)}`;
    el.innerHTML = `<div class="nexthead"><strong>${selected ? 'Selected day' : 'Next up'}</strong><span>${esc(when)}</span></div><article class="next-mini" data-id="${esc(next.id)}"><div class="next-mini-copy"><a href="/event/${encodeURIComponent(next.id)}">${esc(next.title)}</a><p>${esc(next.venue)} · ${esc(next.area)}</p></div><button type="button" class="save next-mini-save" data-save="${esc(next.id)}" aria-pressed="${window.DFWSaved.has(next.id)}" aria-label="${window.DFWSaved.has(next.id)?'Remove':'Save'} ${esc(next.title)}">${icon('heart')}</button></article>`;
  }

  /* ---------- day bar ---------- */
  function renderDays() {
    const keys = windowKeys();
    const base = filtered('day');
    const first = keyToDate(keys[0]);
    const last = keyToDate(keys[WINDOW_DAYS - 1]);
    $('period').textContent = `${F.monShort.format(first)} ${F.dayNum.format(first)} to ${F.monShort.format(last)} ${F.dayNum.format(last)}`;
    const dots = (n) => n === 0 ? '<span class="none" aria-hidden="true">·</span>'
      : n <= 4 ? '<span class="dots" aria-hidden="true">' + '<i></i>'.repeat(n) + '</span>'
      : `<span class="dots" aria-hidden="true"><i></i><em>${n}</em></span>`;
    const allBtn = `<button type="button" class="day all" data-day="all" aria-pressed="${state.day === 'all'}" aria-label="All seven days, ${base.length} events"><span class="dow">Week</span><span class="num">All</span><span class="dots" aria-hidden="true"><em>${base.length}</em></span></button>`;
    $('days').innerHTML = allBtn + keys.map((k, i) => {
      const d = keyToDate(k);
      const n = base.filter((e) => e._keys.includes(k)).length;
      const dow = i === 0 ? 'Today' : F.wdShort.format(d);
      return `<button type="button" class="day${n ? '' : ' empty-day'}" data-day="${k}" aria-pressed="${state.day === k}" aria-label="${esc(F.wdLong.format(d))} ${esc(F.monLong.format(d))} ${esc(F.dayNum.format(d))}, ${n} ${n === 1 ? 'event' : 'events'}"><span class="dow">${esc(dow)}</span><span class="num">${esc(F.dayNum.format(d))}</span>${dots(n)}</button>`;
    }).join('');
  }

  /* ---------- filters ---------- */
  function renderChips() {
    const base = filtered('category');
    const cats = [...new Set(state.events.map((e) => e.category))].sort();
    const chip = (value, label, n, color) => `<button type="button" class="chip" data-cat="${esc(value)}" aria-pressed="${state.category === value}" style="${color ? `--dot:${color}` : ''}">${color ? '<i></i>' : ''}${esc(label)} <small>${n}</small></button>`;
    $('chips').innerHTML = chip('all', 'Everything', base.length, '') +
      cats.map((c) => chip(c, c, base.filter((e) => e.category === c).length, catColor(c))).join('');
  }

  function buildAreaOptions() {
    const sel = $('area');
    const areas = [...new Set(state.events.map((e) => e.area).filter(Boolean))].sort();
    for (const area of areas) sel.add(new Option(area,loc.slug(area)));
    if (state.area !== 'all' && !areas.some(area=>loc.slug(area)===state.area)) sel.add(new Option(state.area.replace(/-/g,' '),state.area));
    sel.value = state.area;
    loc.fillCounties($('county'),state.events);
    $('county').value = state.county;
    loc.showCities($('city-event-links'),state.events);
    updateLocationHeading();
  }

  function updateLocationHeading() {
    const day = state.day === 'all' ? 'The next seven days' : `Plans for ${dayTitle(state.day).sub}`;
    const city = state.area === 'all' ? '' : $('area').selectedOptions[0]?.textContent;
    const county = state.county === 'all' ? '' : loc.countyName(state.county) + ' County';
    $('radar-title').textContent = [day,city,county,state.pets ? 'Pet-Friendly Events' : '',state.family ? 'Kid-Friendly Events' : ''].filter(Boolean).join(' · ');
  }
  function syncLocation() {
    const url = new URL(location.href);
    for (const [k,v] of [['city',state.area],['county',state.county],['pets',state.pets ? '1' : 'all'],['family',state.family ? '1' : 'all']]) {
      if (v === 'all') url.searchParams.delete(k); else url.searchParams.set(k,v);
    }
    history.replaceState(null,'',url);
    updateLocationHeading();
  }

  function renderSavedBadge() {
    const n = window.DFWSaved.count();
    const b = $('savedCount');
    b.hidden = false;
    b.textContent = n;
    const t = $('savedToggle');
    t.setAttribute('aria-pressed', String(state.savedOnly));
  }

  /* ---------- ticket ---------- */
  function stubFor(e) {
    const today = keyOf(now());
    const startKey = e._keys[0];
    if (startKey < today) {
      const end = e._end;
      return `<span class="thru">Through</span><span class="dnum">${esc(F.dayNum.format(end))}</span><span class="wd">${esc(F.wdShort.format(end))}</span>`;
    }
    const s = e._start;
    return `<span class="mon">${esc(F.monShort.format(s))}</span><span class="dnum">${esc(F.dayNum.format(s))}</span><span class="wd">${esc(e._multi ? `${F.wdShort.format(s)}–${F.wdShort.format(e._end)}` : F.wdShort.format(s))}</span>`;
  }

  function ticket(e, big = false) {
    const saved = window.DFWSaved.has(e.id);
    const details = isHttps(e.url) ? `<a class="btn primary" href="/event/${encodeURIComponent(e.id)}">Event details ${icon('out')}</a>` : '';
    const directions = e.address ? `<a class="btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.address)}" target="_blank" rel="noopener noreferrer">${icon('nav')}Directions</a>` : '';
    return `<article class="ticket${big ? ' big' : ''}" data-id="${esc(e.id)}" style="--cat:${catColor(e.category)}">
      <div class="stub">${stubFor(e)}</div>
      <div class="tbody">
        <button type="button" class="save" data-save="${esc(e.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${esc(e.title)}">${icon('heart')}</button>
        <p class="cat"><i></i><span>${esc(e.category)}</span>${e.featured ? '<span class="pick">Editor’s pick</span>' : ''}</p>
        <h3>${esc(e.title)}</h3>
        <div class="meta">
          <p>${icon('pin')}<span>${esc(e.venue)}${e.area ? `, ${esc(e.area)}` : ''}</span></p>
          <p>${icon('clock')}<span>${esc(timeLabel(e))}</span></p>
          <p>${icon('ticket')}<span>${esc(e.price || 'Check with the venue')}</span></p>
        </div>
        <p class="desc">${esc(e.description)}</p>
        ${window.DFWFamily.badge(e,false,true)}
        <div class="actions">${details}${directions}${e.timeTBD ? '' : `<button type="button" class="btn" data-ics="${esc(e.id)}">${icon('cal')}Add to calendar</button>`}${window.DFWShare.button(e)}</div>
        ${window.DFWSaved.source(e)}
      </div>
    </article>`;
  }

  /* ---------- compact ticket ---------- */
  function compactTicket(e) {
    const saved = window.DFWSaved.has(e.id);
    const title = esc(e.title);
    const href = '/event/' + encodeURIComponent(e.id);
    const heading = isHttps(e.url) ? `<a href="${href}">${title}</a>` : title;
    return `<article class="ticket compact-ticket" data-id="${esc(e.id)}" style="--cat:${catColor(e.category)}">
      <div class="compact-stub">${stubFor(e)}</div>
      <div class="compact-main">
        <p class="compact-category"><span class="compact-dot" aria-hidden="true"></span>${esc(e.category)}${e.featured ? ' · Editor’s pick' : ''}</p>
        <h3>${heading}</h3>
        <p class="compact-meta"><span>${icon('pin')}${esc(e.venue)}${e.area ? ', ' + esc(e.area) : ''}</span><span>${icon('clock')}${esc(timeLabel(e))}</span><span>${icon('ticket')}${esc(e.price || 'Check with the venue')}</span></p>
      </div>
      <div class="compact-actions">
        <button type="button" class="save compact-save" data-save="${esc(e.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Remove' : 'Save'} ${title}">${icon('heart')}</button>
        ${isHttps(e.url) ? `<a class="compact-open" href="${href}" aria-label="Event details: ${title}">${icon('out')}</a>` : ''}
      </div>
    </article>`;
  }

  /* ---------- list ---------- */
  function renderList() {
    const allItems = filtered().slice().sort((a, b) => a._start - b._start);
    const size = listPageSize();
    const totalPages = Math.max(1, Math.ceil(allItems.length / size));
    state.page = Math.min(state.page, totalPages);
    const items = allItems.slice((state.page - 1) * size, state.page * size);
    const cards = $('cards');
    const empty = $('empty');
    cards.setAttribute('aria-busy', 'false');
    $('count').textContent = `Showing ${items.length} of ${allItems.length} events`; 
    const paging = $('pagination');
    if (paging) paging.innerHTML = allItems.length > size ? `<button type="button" data-page="prev" ${state.page === 1 ? 'disabled' : ''}>← Previous</button><span>Page ${state.page} of ${totalPages} · ${allItems.length} events</span><button type="button" data-page="next" ${state.page === totalPages ? 'disabled' : ''}>Next →</button>` : '';

    if (!items.length) {
      cards.innerHTML = '';
      empty.hidden = false;
      const filtering = state.day !== 'all' || state.category !== 'all' || state.area !== 'all' || state.county !== 'all' || state.q || state.savedOnly || state.family || state.pets;
      empty.innerHTML = filtering
        ? `<h3>Nothing matches yet</h3><p>${state.savedOnly ? 'No saved plans match these filters. Your other saved plans are still on the Saved page.' : 'No verified listings fit these filters.'} Try another day or clear the filters.</p><button type="button" class="btn" data-clear>Clear filters</button>`
        : `<h3>No plans posted yet</h3><p>The next listings haven’t been verified yet. The spots below are open any day.</p>`;
    } else {
      empty.hidden = true;
      const groups = new Map();
      for (const e of items) {
        const k = state.day === 'all' ? e._first : state.day;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(e);
      }
      let renderedCount = 0;
      cards.innerHTML = [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, list]) => {
        const { title, sub } = dayTitle(k);
        return `<section class="group" aria-label="${esc(title)}, ${esc(sub)}"><div class="grouphead"><h3>${esc(title)}</h3><span>${esc(sub)} · ${list.length} ${list.length === 1 ? 'plan' : 'plans'}</span></div>${list.map((e) => {
          const card = listView === 'compact' ? compactTicket(e) : ticket(e);
          renderedCount++;
          return card + (organizerLayout.matches && (items.length >= 8) && renderedCount === 8 ? organizerCard : '');
        }).join('')}</section>`;
      }).join('');
    }
    renderMap(allItems);
  }

  /* ---------- map ---------- */
  let map, layer, placeLayer;
  const markers = new Map();
  let latestMapItems = [];
  const mapLayout = matchMedia('(max-width: 980px)');

  let latestMapPlan = {groups:[],unknown:[],venueCount:0,cityCount:0,total:0};
  let latestMapSignature = '';
  const eventMap = window.DFWEventMap;
  const groupHeading = group => group.kind === 'city'
    ? `${group.label} · Approximate city pin`
    : `${[...new Set(group.events.map(e => e.venue || e.area || 'Venue'))].join(' / ')} · Approximate venue position`;
  function mapEventList(items) {
    return '<ul class="map-event-list">' + items.map(e => {
      const title = esc(e.title);
      const details = isHttps(e.url) ? `<a href="/event/${encodeURIComponent(e.id)}">${title}</a>` : title;
      return `<li data-map-event="${esc(e.id)}">${details}<span>${esc(e.venue || e.area || 'Location not published')} · ${esc(timeLabel(e))}</span></li>`;
    }).join('') + '</ul>';
  }
  function renderMapDirectory(plan) {
    $('mapIndexSummary').textContent = `Browse all ${plan.total} matching ${plan.total === 1 ? 'event' : 'events'}`;
    const groups = plan.groups.map(group =>
      `<section class="map-index-group"><h4>${esc(groupHeading(group))} · ${group.events.length}</h4>${mapEventList(group.events)}</section>`);
    if (plan.unknown.length) groups.push(`<section class="map-index-group unknown"><h4>No mapped location · ${plan.unknown.length}</h4><p>These events remain listed here; we have no verified location point for them.</p>${mapEventList(plan.unknown)}</section>`);
    $('mapIndexContent').innerHTML = groups.join('') || '<p>No matching events.</p>';
    $('mapUnknownNotice').hidden = !plan.unknown.length;
    $('mapUnknownNotice').textContent = plan.unknown.length ? `${plan.unknown.length} matching ${plan.unknown.length === 1 ? 'event has' : 'events have'} no verified map location. Open Browse all matching events below to see every listing.` : '';
  }
  function drawMapGroups() {
    if (!map || !layer) return;
    layer.clearLayers();
    markers.clear();
    const groups=eventMap.clusters(latestMapPlan.groups,g=>map.latLngToLayerPoint([g.lat,g.lng]));
    for (const cluster of groups) {
      const count=cluster.events.length;
      const cityOnly=cluster.groups.every(g=>g.kind==='city');
      const hasCity=cluster.groups.some(g=>g.kind==='city');
      const mixed=cluster.groups.length>1;
      const title = mixed ? `${count} events across ${cluster.groups.length} nearby groups${hasCity ? ', includes approximate city locations' : ''}`
        : `${groupHeading(cluster.groups[0])}: ${count} ${count===1 ? 'event' : 'events'}`;
      const category = count===1 && !hasCity ? catColor(cluster.events[0].category) : 'var(--amber)';
      const html=`<div class="map-event-marker${cityOnly?' is-city':''}${mixed?' is-cluster':''}" data-event-count="${count}" style="--pc:${category}"><span>${count}</span></div>`;
      const m=L.marker([cluster.lat,cluster.lng],{
        icon:L.divIcon({className:'map-event-icon',html,iconSize:[36,36],iconAnchor:[18,18]}),
        title,alt:title,keyboard:true,zIndexOffset:1000
      }).addTo(layer);
      m.bindPopup(`<div class="map-popup-events"><strong>${esc(title)}</strong>${mixed ? '<p>Nearby locations grouped at this zoom. Zoom in to separate them.</p>' : ''}${cluster.groups.map(g=>`<section><h4>${esc(groupHeading(g))}</h4>${mapEventList(g.events)}</section>`).join('')}</div>`,{maxHeight:260,minWidth:220,maxWidth:300});
      if (count===1) m.on('click',()=>highlight(cluster.events[0].id,false));
      for (const e of cluster.events) markers.set(e.id,m);
    }
    $('eventPinCount').textContent = `${latestMapPlan.venueCount+latestMapPlan.cityCount} of ${latestMapPlan.total} matching events mapped · ${latestMapPlan.venueCount} venue/address · ${latestMapPlan.cityCount} approximate city · ${latestMapPlan.unknown.length} unmapped · ${groups.length} markers (numbers count events).`;
  }

  function ensureMap() {
    if (map || !window.L) return Boolean(map);
    map = L.map('map', { scrollWheelZoom: false, zoomControl: true }).setView([32.92, -96.87], 9);
    const notice = $('mapUnavailable');
    let loaded = 0;
    let failed = 0;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 18
    }).on('loading', () => { loaded = 0; failed = 0; })
      .on('tileload', () => { loaded++; notice.hidden = true; })
      .on('tileerror', () => { failed++; })
      .on('load', (event) => {
        // Cached tiles can remain visible after a pan; do not hide a usable map.
        const hasTiles = [...(event.target.getContainer()?.querySelectorAll('.leaflet-tile-loaded') || [])].some(tile => tile.naturalWidth > 0);
        notice.hidden = loaded > 0 || failed === 0 || Boolean(hasTiles);
      }).addTo(map);
    layer = L.featureGroup().addTo(map);
    placeLayer = L.layerGroup().addTo(map);
    map.on('zoomend',drawMapGroups);
    return true;
  }

  function renderMap(items) {
    latestMapItems = items;
    if (!$('mapPanel').getClientRects().length) return;
    const plan = eventMap.planLocations(items);
    latestMapPlan=plan;
    renderMapDirectory(plan);
    const represented=plan.venueCount+plan.cityCount;
    $('eventPinCount').textContent = `${represented} of ${plan.total} matching events have map locations · ${plan.venueCount} venue/address · ${plan.cityCount} approximate city · ${plan.unknown.length} unmapped.`;
    if (!ensureMap()) {
      $('mapUnavailable').hidden = false;
      $('eventPinCount').textContent += ' Map display unavailable; all matches are listed below.';
      return;
    }
    placeLayer.clearLayers();
    state.places.forEach((p) => {
      if (!eventMap.point(p.lat,p.lng)) return;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: '<div class="pinwrap"><div class="placepin"></div></div>', iconSize: [28, 28], iconAnchor: [14, 14] }), title: p.title })
        .addTo(placeLayer).bindPopup(`<strong>${esc(p.title)}</strong><br>${esc(p.area)} · open any day`);
    });
    const signature=plan.groups.map(g=>g.key+':'+g.events.map(e=>e.id).join(',')).join('|');
    // Refitting only on changed matches preserves the reader's map zoom while
    // browsing pages, toggling view density and saving an event.
    if (plan.groups.length && latestMapSignature!==signature) {
      map.fitBounds(L.latLngBounds(plan.groups.map(g=>[g.lat,g.lng])).pad(.20), {maxZoom:12,animate:false});
    }
    latestMapSignature=signature;
    drawMapGroups();
    setTimeout(() => { map.invalidateSize(); drawMapGroups(); }, 80);
  }

  function setActive(id, on) {
    document.querySelectorAll(`.ticket[data-id="${CSS.escape(id)}"]`).forEach((t) => t.classList.toggle('is-active', on));
    const m = markers.get(id);
    const pin = m && m.getElement() && m.getElement().querySelector('.map-event-marker');
    if (pin) pin.classList.toggle('is-active', on);
  }

  let flashTimer;
  function highlight(id, scroll) {
    document.querySelectorAll('.ticket.is-active').forEach((t) => setActive(t.dataset.id, false));
    setActive(id, true);
    if (scroll && document.body.dataset.view !== 'map') {
      const card = document.querySelector(`#cards .ticket[data-id="${CSS.escape(id)}"]`);
      if (card) card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    }
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => setActive(id, false), 2600);
  }

  /* ---------- anytime places ---------- */
  function renderPlaces() {
    $('places').innerHTML = state.places.map((p) => `<article class="place">
      <div><h3>${esc(p.title)}</h3><p class="where">${icon('pin')}${esc(p.area)} · ${esc(p.category)}</p></div>
      <p class="d">${esc(p.description)}</p>
      ${isHttps(p.url) ? `<a class="go" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${icon('nav')}Open in Maps</a>` : ''}
    </article>`).join('');
  }

  /* ---------- calendar export ---------- */
  function ics(e) {
    if (e.timeTBD) return;
    const z = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const t = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DFW After Dark//EN', 'BEGIN:VEVENT',
      `UID:${e.id}@dfw-after-dark`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(e._start)}`, ...(!e.endTBD && e.end ? [`DTEND:${z(e._end)}`] : []),
      `SUMMARY:${t(e.title)}`, `LOCATION:${t(`${e.venue}, ${e.address}`)}`,
      `DESCRIPTION:${t(`${e.description}${isHttps(e.url) ? `\n${e.url}` : ''}`)}`, 'END:VEVENT', 'END:VCALENDAR'];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${e.id}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ---------- render + events ---------- */
  function render() { renderHero(); renderDays(); renderChips(); renderSavedBadge(); renderList(); }
  function refreshListOnly() { state.page = 1; renderHero(); renderDays(); renderChips(); renderSavedBadge(); renderList(); }

  function bind() {
    const ageSelect = $('familyAge');
    for (let age = 0; age <= 17; age++) ageSelect.add(new Option(age === 0 ? 'Under 1' : String(age),String(age)));
    const phoneFilters=document.querySelector('.dfw-phone-audiences');
    const phoneAll=$('phoneAudienceAll'), phonePets=$('phonePets'), phoneFamily=$('phoneFamily');
    if(phoneFilters){phoneFilters.hidden=false;document.body.setAttribute('data-phone-filters','');}
    function filterFamily() {
      phoneAll?.setAttribute('aria-pressed',String(!state.pets&&!state.family));
      phonePets?.setAttribute('aria-pressed',String(state.pets));
      phoneFamily?.setAttribute('aria-pressed',String(state.family));
      $('petsToggle')?.setAttribute('aria-pressed',String(state.pets));
      const active=state.pets === state.family ? '' : (state.pets ? 'pets' : 'family');
      document.querySelectorAll('.site-nav [data-audience-nav]').forEach(a=>{if(a.dataset.audienceNav===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
      const eventsNav=document.querySelector('.site-nav a[href="/events.html"]');
      if(active) eventsNav?.removeAttribute('aria-current'); else eventsNav?.setAttribute('aria-current','page');
      $('familyToggle').setAttribute('aria-pressed', String(state.family));
      ageSelect.value = state.age;
    }
    filterFamily();
    $('familyToggle').addEventListener('click', () => {
      state.family = !state.family; if (!state.family) state.age = '';
      filterFamily(); syncLocation(); refreshListOnly();
    });
    $('petsToggle')?.addEventListener('click',()=>{state.pets=!state.pets; filterFamily(); syncLocation(); refreshListOnly();});
    phonePets?.addEventListener('click',()=> $('petsToggle')?.click());
    phoneFamily?.addEventListener('click',()=> $('familyToggle')?.click());
    phoneAll?.addEventListener('click',()=>{state.pets=false;state.family=false;state.age='';filterFamily();syncLocation();refreshListOnly();});
    ageSelect.addEventListener('change', () => {
      state.age=ageSelect.value; state.family=true; filterFamily(); syncLocation(); refreshListOnly();
    });
    document.addEventListener('dfw-saves-changed', () => { renderSavedBadge(); if(state.events.length) {renderHero();renderDays();renderChips();renderList();} });
    renderSavedBadge();
    const sortCities=order=>{const list=$('city-event-links');list.dataset.cityOrder=order;$('citySortVolume').setAttribute('aria-pressed',String(order==='volume'));$('citySortAlpha').setAttribute('aria-pressed',String(order==='alpha'));loc.showCities(list,state.events);};
    $('citySortVolume')?.addEventListener('click',()=>sortCities('volume'));$('citySortAlpha')?.addEventListener('click',()=>sortCities('alpha'));
    if(state.area!=='all'||state.county!=='all'||state.family||state.pets) $('moreFilters').open=true;
    if(location.hash==='#event-directory') $('eventDirectoryDetails').open=true;
    $('pagination')?.addEventListener('click', ev => {
      const target = ev.target.closest('[data-page]');
      if (!target) return;
      const next = state.page + (target.dataset.page === 'next' ? 1 : -1);
      const max = Math.ceil(filtered().length / listPageSize());
      if (next < 1 || next > max) return;
      state.page = next;
      renderList();
      document.getElementById('radar-title').scrollIntoView({behavior: 'auto',block: 'start'});
    });
    $('days').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-day]'); if (!b) return;
      state.day = b.dataset.day; refreshListOnly();
      // Keep the selected day's actual listings in view on mobile and desktop.
      updateLocationHeading();
    });
    $('chips').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-cat]'); if (!b) return;
      state.category = state.category === b.dataset.cat ? 'all' : b.dataset.cat; refreshListOnly();
    });
    $('search').addEventListener('input', (ev) => { state.q = ev.target.value.trim().toLowerCase(); refreshListOnly(); });
    $('area').addEventListener('change', (ev) => { state.area = ev.target.value; syncLocation(); refreshListOnly(); });
    $('county').addEventListener('change', (ev) => { state.county = ev.target.value; syncLocation(); refreshListOnly(); });
    $('savedToggle').addEventListener('click', () => { state.savedOnly = !state.savedOnly; refreshListOnly(); });

    document.addEventListener('click', (ev) => {
      const save = ev.target.closest('[data-save]');
      if (save) {
        const id = save.dataset.save;
        const e = state.events.find(item => item.id === id);
        const scope = save.closest('#cards') ? '#cards' : '.hero-next';
        if (e) window.DFWSaved.set(e, !window.DFWSaved.has(id));
        document.querySelector(`${scope} [data-save="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
        return;
      }
      const cal = ev.target.closest('[data-ics]');
      if (cal) { const e = state.events.find((x) => x.id === cal.dataset.ics); if (e) ics(e); return; }
      if (ev.target.closest('[data-clear]')) {
        Object.assign(state, { day: 'all', category: 'all', area: 'all', county: 'all', q: '', savedOnly: false, family: false, pets: false, age: '' });
        $('search').value = ''; $('area').value = 'all'; $('county').value = 'all'; syncLocation(); filterFamily(); refreshListOnly();
      }
    });

    $('cards').addEventListener('mouseover', (ev) => { const t = ev.target.closest('.ticket'); if (t) setActive(t.dataset.id, true); });
    $('cards').addEventListener('mouseout', (ev) => { const t = ev.target.closest('.ticket'); if (t && !t.contains(ev.relatedTarget)) setActive(t.dataset.id, false); });

    const setView = (v, persist = true) => {
      if (!['list', 'compact', 'map'].includes(v)) return;
      if (v === 'map' && !mapLayout.matches) v = listView;
      const earlier = listView;
      if (v !== 'map') {
        listView = v;
        if (persist) {
          try { localStorage.setItem(VIEW_KEY, listView); } catch { /* no storage required */ }
        }
        // Keep the current group's first visible event on the new page.
        if (earlier !== listView) {
          const firstIndex = (state.page - 1) * listPageSize(earlier);
          state.page = Math.floor(firstIndex / listPageSize()) + 1;
        }
      }
      document.body.dataset.view = v;
      $('viewList').setAttribute('aria-pressed', String(v === 'list'));
      $('viewCompact').setAttribute('aria-pressed', String(v === 'compact'));
      $('viewMap').setAttribute('aria-pressed', String(v === 'map'));
      if (earlier !== listView && state.events.length) renderList();
      if (v === 'map') requestAnimationFrame(() => { map?.invalidateSize(); renderMap(latestMapItems); });
    };
    // Restore the preference without creating a browser-storage entry on first visit.
    setView(listView, false);
    $('viewList').addEventListener('click', () => setView('list'));
    $('viewCompact').addEventListener('click', () => setView('compact'));
    $('viewMap').addEventListener('click', () => setView('map'));
    $('mapDirectoryJump')?.addEventListener('click', () => {
      $('mapIndex').open = true;
      $('mapIndexSummary').focus();
    });
    $('mapBackToList').addEventListener('click', () => {
      setView(listView, false);
      $(listView === 'compact' ? 'viewCompact' : 'viewList').focus();
    });
    organizerLayout.addEventListener('change', () => {
      if (!state.events.length) return;
      const previousSize = listPageSize(listView, !organizerLayout.matches);
      state.page = Math.floor((state.page - 1) * previousSize / listPageSize()) + 1;
      renderList();
    });
    mapLayout.addEventListener('change', () => {
      if (!mapLayout.matches && document.body.dataset.view === 'map') setView(listView, false);
      if ($('mapPanel').getClientRects().length) {
        map?.invalidateSize();
        renderMap(latestMapItems);
      }
    });
  }

  async function start() {
    bind();
    try {
      const [a, b, geography] = await Promise.all([
        fetch('data/events.json', { cache: 'no-store' }),
        fetch('data/places.json', { cache: 'no-store' }),
        loc.loadLocations()
      ]);
      if (!a.ok || !b.ok) throw new Error('Data request failed');
      state.events = prepare((await a.json()).map(geography.enrich));
      state.places = (await b.json()).map(geography.enrich);
      buildAreaOptions();
      renderPlaces();
      render();
    } catch (err) {
      console.error(err);
      $('cards').setAttribute('aria-busy', 'false');
      $('cards').innerHTML = '';
      $('empty').hidden = false;
      $('empty').innerHTML = '<h3>Couldn’t load events</h3><p>The listings didn’t come through. Check your connection and try again.</p><button type="button" class="btn" onclick="location.reload()">Reload the page</button>';
      $('heroNext').innerHTML = '';
    }
  }
  start();
})();
