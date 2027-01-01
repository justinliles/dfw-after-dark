/* Group known venue/address positions and clearly approximate Census place points.
   A city reference point is never a venue coordinate or county assignment. */
(() => {
  'use strict';
  const point = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= 25 && lat <= 37 && lng >= -107 && lng <= -93;
  const slug = value => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function planLocations(items) {
    const groups = new Map(), unknown = [];
    let venueCount = 0, cityCount = 0;
    for (const e of items) {
      let key, lat, lng, kind, label;
      if (point(e.lat, e.lng)) {
        [lat,lng,kind,label] = [e.lat,e.lng,'venue',e.area || e.venue || 'Venue area'];
        key = 'venue:' + lat.toFixed(4) + ',' + lng.toFixed(4);
        venueCount++;
      } else if (Array.isArray(e._mapCity?.point) && point(...e._mapCity.point) && slug(e.area)) {
        [lat,lng] = e._mapCity.point;
        kind='city'; label=e.area; key='city:'+slug(e.area);cityCount++;
      } else {
        unknown.push(e);
        continue;
      }
      if (!groups.has(key)) groups.set(key,{key,lat,lng,kind,label,events:[]});
      groups.get(key).events.push(e);
    }
    return {groups:[...groups.values()],unknown,venueCount,cityCount,total:items.length};
  }
  // Recompute display clusters at the current zoom. The anchor is a real source
  // position: a cluster marker is labeled as a group, not another exact venue.
  function clusters(groups, project, radius=44) {
    const out=[];
    for (const group of groups) {
      const p=project(group);
      let cl=out.find(c=>Math.hypot(c.x-p.x,c.y-p.y)<radius);
      if (!cl) {
        cl={lat:group.lat,lng:group.lng,x:p.x,y:p.y,groups:[],events:[]};
        out.push(cl);
      }
      cl.groups.push(group);
      cl.events.push(...group.events);
    }
    return out;
  }
  const api={point,planLocations,clusters};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else window.DFWEventMap=api;
})();
