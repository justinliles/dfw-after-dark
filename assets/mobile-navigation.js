(()=>{const menu=document.querySelector('.dfw-phone-menu'),badge=document.querySelector('[data-phone-saved-count]');if(!menu)return;
const compact=matchMedia('(max-width:760px)');
const close=()=>{menu.open=false;};
document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))close();});
document.addEventListener('keydown',e=>{if(menu.open&&e.key==='Escape'){close();menu.querySelector('summary').focus();}});
compact.addEventListener('change',e=>{if(!e.matches)close();});
function sync(){if(!badge||!compact.matches)return;try{const ids=JSON.parse(localStorage.getItem('dfw-after-dark-saves')||'[]');const count=Array.isArray(ids)?new Set(ids.filter(id=>typeof id==='string')).size:0;badge.textContent=count?String(count):'';if(count)badge.parentElement.parentElement.setAttribute('aria-label','Saved, '+count+' plans');else badge.parentElement.parentElement.removeAttribute('aria-label');}catch{}}
sync();window.addEventListener('storage',sync);window.addEventListener('pageshow',sync);document.addEventListener('dfw-saves-changed',sync);compact.addEventListener('change',sync);
})();
