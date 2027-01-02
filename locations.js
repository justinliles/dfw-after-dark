/* Census county boundaries are only applied to known venue coordinates. */
(() => {
  'use strict';
  const counties = ['Collin', 'Cooke', 'Dallas', 'Denton', 'Ellis', 'Erath', 'Grayson', 'Hood', 'Hunt', 'Johnson', 'Kaufman', 'Navarro', 'Palo Pinto', 'Parker', 'Rockwall', 'Somervell', 'Tarrant', 'Wise'];
  const slug = value => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const addressKey = value => String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const countyName = value => counties.find(name => slug(name) === slug(value)) || '';
  const normalize = (item, geocodes) => {
    if (Number.isFinite(item.lat) && Number.isFinite(item.lng)) return item;
    const pair = geocodes?.addresses?.[addressKey(item.address)];
    return Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite) ? {...item, lat: pair[0], lng: pair[1]} : item;
  };
  function inRing(x, y, points) {
    let inside = false;
    for (let i=0, j=points.length-1; i<points.length; j=i++) {
      const [a,b] = points[i], [c,d] = points[j];
      if ((b > y) !== (d > y) && x < (c-a)*(y-b)/(d-b)+a) inside = !inside;
    }
    return inside;
  }
  // City-level fallback is deliberately limited to single-county cities.
  const singleCounty = new Map([['addison','Dallas'],['mckinney','Collin'],['melissa','Collin'],['sherman','Grayson']]);
  function countyFor(event, shapes, venues) {
    const declared = countyName(event.county);
    if (declared) return declared;
    const exact = countyName(venues?.addresses?.[addressKey(event.address)]?.county);
    if (exact) return exact;
    if (Number.isFinite(event.lat) && Number.isFinite(event.lng) && shapes) {
      const {lng:x,lat:y} = event;
      const matches = Object.entries(shapes).filter(([,shape]) => {
        const [w,s,e,n] = shape.bounds;
        return x >= w && x <= e && y >= s && y <= n && shape.rings.reduce((inside,ring) => inside !== inRing(x,y,ring), false);
      });
      return matches.length === 1 ? matches[0][0] : '';
    }
    return singleCounty.get(slug(event.area)) || '';
  }
  const read = path => fetch(path).then(r => r.ok ? r.json() : null).catch(() => null);
  async function loadLocations() {
    const [boundaries, geocodes, venues, cityPoints] = await Promise.all([read('/data/north-texas-counties.json'),read('/data/venue-coordinates.json'),read('/data/venue-counties.json'),read('/data/texas-city-points.json')]);
    return {enrich(e) {
      const located = normalize(e, geocodes);
      return {...located, _county:countyFor(located,boundaries,venues), _mapCity:cityPoints?.places?.[slug(e.area)] || null};
    }};
  }
  function cityCounts(events) {
    const cities = new Map(), seen = new Set();
    for (const event of events) {
      const key = slug(event.area);
      if (!key || (event.id && seen.has(event.id))) continue;
      if (event.id) seen.add(event.id);
      if (!cities.has(key)) cities.set(key,{key,name:event.area.trim(),count:0});
      cities.get(key).count++;
    }
    return [...cities.values()].sort((a,b) => a.name.localeCompare(b.name));
  }
  function fillCounties(select, events) {
    const counts = new Map();
    for (const event of events) if (event._county) counts.set(event._county,(counts.get(event._county)||0)+1);
    for (const name of counties) {
      const label = name + ' County' + (['Cooke','Grayson'].includes(name) ? ' · North Texas' : '');
      select.add(new Option(label + ' (' + (counts.get(name)||0) + ')', slug(name)));
    }
  }
  function showCities(list, items) {
    if (!list) return;
    list.replaceChildren();
    const preview = new URLSearchParams(location.search).get('preview');
    const more=document.getElementById('city-event-more');
    const remaining=document.getElementById('city-event-remaining');
    const limit=Number(list.dataset.cityLimit)||Infinity;
    const cities=cityCounts(items); if(list.dataset.cityOrder!=='alpha')cities.sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
    if(remaining)remaining.replaceChildren();
    if(more){more.hidden=cities.length<=limit;more.querySelector('summary').textContent='Show all '+cities.length+' cities';more.ontoggle=()=>{more.querySelector('summary').textContent=more.open?'Show fewer cities':'Show all '+cities.length+' cities'};}
    for (const [index,{name,key,count}] of cities.entries()) {
      const entry = document.createElement('li'), link = document.createElement('a'), badge = document.createElement('span');
      const params = new URLSearchParams({city:key});
      if (preview) params.set('preview',preview);
      link.href = '/events.html?' + params + '#event-filters';
      link.setAttribute('aria-label', name + ': ' + count + (count === 1 ? ' event' : ' events'));
      badge.textContent = count;
      link.append(name, badge);
      entry.append(link);
      (remaining&&index>=limit?remaining:list).append(entry);
    }
    const empty = document.getElementById('city-events-empty');
    if (empty) empty.hidden = list.children.length > 0;
    const fallback = document.getElementById('city-events-fallback');
    if (fallback) fallback.hidden = list.children.length > 0;
  }
  function topButton() {
    const button = document.getElementById('back-to-top');
    if (!button) return;
    let lastY=window.scrollY, rising=false;
    const toggle = () => { const y=window.scrollY; if(y!==lastY)rising=y<lastY; lastY=y; const overDirectory=document.body.classList.contains('events-page') && [...document.querySelectorAll('.city-events,#event-directory')].some(el=>{const r=el.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}); button.hidden=y<480 || (document.body.classList.contains('events-page') && (!rising||overDirectory)); };
    window.addEventListener('scroll', toggle, {passive:true});window.addEventListener('resize',toggle,{passive:true});
    toggle();
    button.addEventListener('click', () => {
      const heading = document.querySelector('main h1');
      if (heading) {heading.tabIndex=-1;heading.focus({preventScroll:true});}
      window.scrollTo({top:0, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    });
  }
  if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded',topButton,{once:true});
  const api = {countyFor, countyName, cityCounts, fillCounties, loadLocations, showCities, slug, northTexasCounties:counties};
  if (typeof module !== 'undefined') module.exports = api;
  else window.DFWLocations = api;
})();
