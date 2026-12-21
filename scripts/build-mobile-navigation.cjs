const icons={
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  events:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 10h18m-14 5h4"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  mood:'<circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0M9 9h.01M15 9h.01"/>',
  saved:'<path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4z"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.2c-1.3.7-2 1.2-2 2.8m0 3h.01"/>',
  log:'<path d="M3 12a9 9 0 1 1 4 7.5M3 6v6h6m3-6v6l4 2"/>',
  submit:'<path d="M12 5v14M5 12h14"/>',
  advertise:'<path d="M3 10v4h4l10 5V5L7 10zM7 14l2 6"/>',
  idea:'<path d="M9 18v-2a6 6 0 1 1 6 0v2m-6 1h6m-5 3h4"/>'
};
const svg=k=>'<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>';
const tabs=[['home','/','Home'],['events','/events','Events'],['search','/search','Search'],['mood','/mood','Mood Finder'],['saved','/saved','Saved']];
const info=[['help','/how-it-works','How It Works'],['log','/changelog','Changelog'],['idea','/feature-requests/','Feature Requests'],['info','/about/','About Us']];
const organizers=[['submit','/submit-event/','Submit your event'],['advertise','/advertise/','Advertise with us']];
const quickLinks=[['/events','Events'],['/search','Search']];
const trailing=[['/blog/','The Detour'],['/sponsored/','Sponsored']];
const key=p=>'/'+p.replace(/(?:^|\/)index\.html$/,'').replace(/\.html$/,'').replace(/^\/+|\/+$/g,'');
const isCurrent=(page,link)=>page===key(link)||(link==='/events'&&page.startsWith('/event/'));
module.exports=(html,relative)=>{
  if(html.includes('data-dfw-mobile-shell')||!/<header\b[^>]*class="(?:top|event-header)"[^>]*>/.test(html))return html;
  const page=key(relative);
  const current=link=>isCurrent(page,link)?' aria-current="page"':'';
  const infoLinks=info.map(([i,u,t])=>'<a href="'+u+'"'+current(u)+'>'+svg(i)+'<span>'+t+'</span></a>').join('');
  const organizerLinks=organizers.map(([i,u,t])=>'<a href="'+u+'"'+current(u)+'>'+svg(i)+'<span>'+t+'</span></a>').join('');
  const headerAction='<a class="dfw-phone-submit" href="/submit-event/" aria-label="Submit your event"'+current('/submit-event/')+'><span aria-hidden="true">+</span> Submit</a>';
  const menu='<details class="dfw-phone-menu" data-dfw-mobile-shell><summary>'+svg('menu')+'<span>Menu</span></summary><div class="dfw-phone-sheet"><p id="phone-organizers-label">For organizers</p><nav aria-labelledby="phone-organizers-label" class="dfw-phone-organizers">'+organizerLinks+'</nav><p class="dfw-phone-more">Explore Out &amp; About DFW</p><nav aria-label="More about Out &amp; About DFW">'+infoLinks+'</nav></div></details>';
  const bottom='<nav class="dfw-phone-tabs" aria-label="Main mobile navigation">'+tabs.map(([i,u,t])=>'<a href="'+u+'"'+current(u)+'>'+svg(i)+'<span>'+t+(i==='saved'?'<span data-phone-saved-count></span>':'')+'</span></a>').join('')+'</nav>';
  const footer='<nav class="dfw-phone-footer" aria-label="Mobile footer links">'+organizerLinks+infoLinks+[...quickLinks,...trailing].map(([u,t])=>'<a href="'+u+'"'+current(u)+'>'+t+'</a>').join('')+'</nav>';
  return html
    .replace(/(<header\b[^>]*class="(?:top|event-header)"[^>]*>[\s\S]*?)(<\/header>)/,(_,header,close)=>header+'<div class="dfw-phone-actions">'+headerAction+menu+'</div>'+close)
    .replace(/<body\b([^>]*)>/,(_,attrs)=>'<body'+attrs+' data-phone-tabs>')
    .replace('</head>','<link rel="stylesheet" href="/assets/mobile-navigation.css?v=20261221-sticky"><script defer src="/assets/mobile-navigation.js?v=20261221-sticky"></script></head>')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/,original=>{
      // Preserve the desktop markup and credits. The mobile group contains those same shortcuts.
      const compact=original.replace(/(?:\s*·\s*)?<a\b[^>]*href="\/(?:events|search|how-it-works|changelog)(?:\.html|\/)?"[^>]*>[\s\S]*?<\/a>|(?:\s*·\s*)?<a\b[^>]*href="\/(?:blog|sponsored|about|feature-requests)\/"[^>]*>[\s\S]*?<\/a>/g,link=>'<span class="dfw-phone-footer-legacy">'+link+'</span>');
      return compact.replace('</footer>',footer+'</footer>');
    })
    .replace('</body>',(html.includes('</footer>')?'':footer)+bottom+'</body>');
};
