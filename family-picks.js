// Shared, deterministic rule set. No model calls and no profile data.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DFWFamily = api;
})(globalThis, function () {
  'use strict';
  const zone = 'America/Chicago';
  const hour = new Intl.DateTimeFormat('en-GB', {timeZone:zone, hour:'2-digit', hourCycle:'h23'});
  const day = new Intl.DateTimeFormat('en-CA', {timeZone:zone});
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cleanAge = n => Number.isInteger(n) && n >= 0 && n <= 99;
  const band = (a,b) => b == null ? a < 1 ? 'all ages' : a + '+' : a === b ? String(a) : a + '–' + b;
  function assess(e) {
    const title = String(e.title || ''), desc = String(e.description || '');
    const evidence = e.familyEvidence || {};
    const source = /^https:\/\//.test(e.sourceUrl || '') ? e.sourceUrl : /^https:\/\//.test(e.url || '') ? e.url : '';
    const ageSource = /^https:\/\//.test(evidence.ageSource || '') ? evidence.ageSource : '';
    const ageInfo = {allAges:!!ageSource && evidence.allAges === true, admissionNote:ageSource ? evidence.admissionNote || '' : '',
      visitorNote:ageSource ? evidence.visitorNote || '' : '', ageSource};
    const unknown = {...ageInfo,status:'unknown',score:null,min:null,max:null,rule:'',ageNote:'',reason:'Not enough info to score.',source};
    if (!source) return unknown;
    // Admission and age suitability are distinct. Price bands and "under 18 with an adult" are never minimums.
    const hard = desc.match(/\b(?:must be\s+(?:at least\s+)?(\d{1,2})\s*(?:\+|or older|years old)|(?:ages?\s*)?(\d{1,2})\s*(?:\+|and over|and older|or older)\s*(?:only|required|to attend)|no\s+(?:one|guests?|admission)\s+under\s+(\d{1,2}))/i);
    const explicitAdult = /\b(?:adults[ -]only|no minors)\b/i.test(desc);
    const hardAge = hard ? Number(hard[1]||hard[2]||hard[3]) : null;
    const required = cleanAge(evidence.minimumRequired) ? evidence.minimumRequired : hardAge;
    const maximum = cleanAge(evidence.maximumRequired) ? evidence.maximumRequired : null;
    const rule = required >= 18 ? required+'+ only' : required != null && maximum != null ? 'Ages '+band(required,maximum)+' required'
      : required != null ? 'Ages '+required+'+ required' : maximum != null ? 'Ages '+maximum+' and under only'
      : explicitAdult ? 'Adults only' : '';
    if (required >= 18 || explicitAdult) return {...unknown,status:'adults-only',score:0,rule,reason:'The organizer restricts admission to adults.'};
    const mature = /\b(?:explicit (?:lyrics|content)|strong sexual content|graphic violence|mature audiences only|rated\s+(?:r|nc-17)\b|not (?:suitable|recommended) for (?:children|kids))\b/i.test(desc);
    const lateAdult = /\b(?:adult[- ]oriented|adult comedy|late-night adult show)\b/i.test(desc);
    if (mature || lateAdult) return {...unknown,status:'not-recommended',rule,reason:mature?'Published content guidance indicates mature material.':'The listing describes an adult-oriented show.'};
    const age = desc.match(/\b(?:for|recommended for|designed for|best for|intended for|geared (?:to|toward))\s+(?:children\s+)?ages?\s*(\d{1,2})\s*(?:(?:[–—-]|to)\s*(\d{1,2})|(\+|and up|and older|or older))/i);
    const teenRating = desc.match(/\brated\s+t,?\s+ages?\s*(\d{1,2})\+/i);
    const targetAge = cleanAge(evidence.audienceMin) ? [evidence.audienceMin, cleanAge(evidence.audienceMax)?evidence.audienceMax:null]
      : age ? [Number(age[1]),age[2]?Number(age[2]):null]
      : teenRating ? [Number(teenRating[1]),null] : null;
    const content = title+' '+desc;
    // Editorial bands only for recognizable activities with an audience or a clear child-centered format.
    const formats = [
      [/\b(?:baby|infant|lap[- ]sit)\s+(?:bounce|storytime|rhythm|play)|\btummy time\b/i, [0,2],32,'a baby-focused activity'],
      [/\b(?:toddler storytime|toddler time|toddler play)\b/i, [1,3],37,'a toddler-focused activity'],
      [/\b(?:preschool storytime|preschool play)\b/i, [3,5],37,'a preschool activity'],
      [/\b(?:storytime|story time|children.s author reading|cartoons?\s*(?:&|and)\s*crafts?)\b/i, [3,8],38,'stories or crafts for younger kids'],
      [/\b(?:lego|stem|steam|straw rockets|robotics|coding)\b/i, [6,12],40,'a hands-on building or science activity'],
      [/\b(?:gingerbread house|adaptive decorating|kids craft|make[- ]and[- ]take)\b/i, [5,null],40,'a hands-on craft'],
      [/\b(?:santa.s wonderland|photos? with santa|holiday caravan|toy story night)\b/i,[3,10],35,'a child-centered holiday activity'],
      [/\b(?:model train|working model railways|ice sculptures?|dinosaurs live|aquarium holiday puzzle|sea star search)\b/i,[5,null],34,'a kid-friendly exhibit or activity'],
      [/\b(?:muppet christmas carol|101 dalmatians kids|youth improv house team|family film)\b/i,[5,null],30,'a family-oriented performance or film'],
      [/\b(?:chess meetup|all-ages.{0,24}dance class|a y2k birthday bash)\b/i,[8,null],38,'an activity kids can participate in'],
      [/\b(?:holiday lights|parade of lights|drone show|dickens in downtown|christmas village)\b/i,[4,null],28,'a visual outing families can enjoy together']
    ];
    const f = formats.find(x=>x[0].test(content));
    const family = /\b(?:family-friendly|families with children|designed for (?:kids|children)|activities for (?:kids|children))\b/i.test(desc);
    const hands = /\b(?:hands-on|workshop|paint(?:ing)?|crafts?|building|build|decorate|class|games?)\b/i.test(content);
    if (!targetAge && !f && !family) return {...unknown,rule};
    if (!targetAge && !f) return {...unknown,rule,reason:'The listing describes a family event but does not give enough age or activity detail to score.'};
    let [min,max] = targetAge || f[1];
    if (required != null) min = Math.max(min,required);
    if (maximum != null) max = Math.min(max ?? maximum,maximum);
    if (min > 17 || (max != null && max < min)) return {...unknown,rule};
    const start = new Date(e.start), end = new Date(e.end);
    const h = +start && !e.timeTBD ? Number(hour.format(start)) : null;
    const minutes = +start && +end && !e.timeTBD && !e.endTBD && !/end(?: time)? (?:not published|not listed|unconfirmed|unknown)|end time unpublished/i.test(desc) && day.format(start) === day.format(end) && end > start ? (end-start)/60000 : null;
    const range = ageSource && Array.isArray(evidence.durationMinutes) && evidence.durationMinutes.length === 2 &&
      evidence.durationMinutes.every(n=>Number.isInteger(n) && n>=1 && n<=1440) &&
      evidence.durationMinutes[0]<=evidence.durationMinutes[1] ? evidence.durationMinutes : null;
    const practical = [];
    if (/\b(?:accessible seating|wheelchair accessible|sensory-friendly|adaptive decorating|stroller[- ]friendly|strollers? (?:allowed|welcome)|designated seating)\b/i.test(desc)) practical.push(['published access details',8]);
    const admissionText=[desc,e.price,evidence.admissionNote].filter(Boolean).join(' ');
    const freeAdmission=/\bfree admission\b/i.test(desc)||/^(?:free\b|no charge)/i.test(e.price||'');
    const freeParking=/\bfree parking\b/i.test(desc);
    const walkIn=/\bno registration (?:required|needed)\b/i.test(desc);
    const requiredReservation=/\b(?:reservations?|registration) (?:is |are )?required\b/i.test(admissionText);
    if(freeAdmission||freeParking||walkIn) practical.push([freeAdmission?(requiredReservation?'free with required reservation':'free admission'):freeParking?'free parking':'no registration required',7]);
    if (/\b(?:advance registration required|registration is required|registration required)\b/i.test(desc)) practical.push(['registration details are published',3]);
    const activity = f ? f[2] : hands ? 36 : 26;
    const ageFit = targetAge ? 25 : family ? 23 : 20;
    const length = range ? range[1] : minutes;
    const durationPoints = length == null ? 0 : (range ? range[0] : length)>=20 && length<=100 ? 10 : length<=180 ? 6 : 3;
    const startPoints = h == null ? 0 : h>=8 && h<18 ? 15 : h>=18 && h<21 ? 8 : 2;
    const logistics = Math.min(10,practical.reduce((a,b)=>a+b[1],0));
    const reasons = [ageSource && evidence.fitReason ? evidence.fitReason : f ? f[3] : hands ? 'a participatory activity' : 'a published audience age band'];
    if (range) reasons.push(range.join('–')+' minutes (organizer estimate)');
    else if (minutes != null) reasons.push(Math.round(minutes)+' minutes');
    if (h != null) reasons.push(h < 18 && h >= 8 ? 'daytime start' : 'evening start');
    if (h == null) reasons.push('start time not scored');
    if (practical.length) reasons.push(practical[0][0]);
    if (teenRating) reasons.push('parental discretion advised');
    const score = activity+ageFit+startPoints+durationPoints+logistics;
    const ageNote = evidence.audienceLabel || (targetAge ? 'Organizer audience guidance' : 'Editorial age estimate');
    return {...ageInfo,status:'recommended',score,min,max,rule,ageNote,reason:reasons.join(' · ')+'.',source};
  }
  function qualifies(r, age) {
    if (r.status !== 'recommended') return false;
    if (age === '' || age == null) return true;
    const n=Number(age);
    return Number.isInteger(n) && n>=0 && n<=17 && n>=r.min && (r.max==null || n<=r.max);
  }
  function badge(e, full=false, compact=false) {
    const r=assess(e);
    if(compact && r.score===null && r.status==='unknown' && !r.rule && !r.allAges && !r.admissionNote && !r.visitorNote)return '';
    const openToAll=r.allAges && !r.rule && r.status!=='adults-only';
    const label=compact&&r.status==='unknown'&&r.rule?r.rule:r.status==='recommended' ? (r.min===0 && r.max===null ? (openToAll?'All ages welcome':'Best for all ages') : 'Best for ages '+band(r.min,r.max))
      : r.status==='adults-only' ? r.rule || 'Adults only' : r.status==='not-recommended' ? 'Kids not recommended' : openToAll ? 'All ages welcome' : 'Age fit not verified';
    return '<div class="family-signal"><div class="family-badges"><span class="family-age" data-family-status="'+r.status+'">'+esc(label)+'</span>'
      +(openToAll && label!=='All ages welcome'?'<span class="family-rule">All ages welcome</span>':'')
      +(r.rule && r.status!=='adults-only' && label!==r.rule?'<span class="family-rule">'+esc(r.rule)+'</span>':'')
      +(r.score!==null?'<span class="family-score">Kids Score <b>'+r.score+'/100</b></span>':compact?'':'<span class="family-score">Kids Score: not rated</span>')+'</div>'
      +'<p class="family-why">'+esc([r.admissionNote,r.visitorNote,compact&&r.status==='unknown'?'':r.reason].filter(Boolean).join(' ').replace(/^[a-z]/,c=>c.toUpperCase()))+'</p>'
      +(full && (r.ageNote||r.rule||r.ageSource)?'<p class="family-why">'+esc(r.ageNote)+(r.ageNote&&r.rule?' · ':'')+(r.rule?'Admission rule from the event listing':'')+' <a href="'+esc(r.ageSource||r.source)+'" target="_blank" rel="noopener noreferrer">Check source ↗</a></p>':'')+'</div>';
  }
  return {assess,qualifies,badge};
});
