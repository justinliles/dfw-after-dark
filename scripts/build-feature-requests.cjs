const extra='<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/feedback/idea-box.css">';
const body=`<div class="idea-page">
<div class="idea-intro"><p class="idea-kicker"><span aria-hidden="true">✳</span> THE DFW IDEA BOX</p>
<h1>What would make<br> DFW easier to explore?</h1><p class="idea-deck">Maybe it’s a better way to find dog-friendly patios, a weekend alert, or a filter we haven’t thought of yet. Tell us what you wish the guide could do.</p>
<div class="idea-promise"><span class="idea-clock" aria-hidden="true">24h</span><p><strong>Every feature request is reviewed within 24 hours.</strong><br>Send as many ideas as you like. A review isn’t a promise to build it.</p></div></div>
<form class="idea-form" name="dfw-feature-request" method="POST" action="/feature-requests/received/" data-netlify="true" netlify-honeypot="bot-field" aria-labelledby="idea-form-title">
<input type="hidden" name="form-name" value="dfw-feature-request">
<p hidden aria-hidden="true"><label>Leave this blank <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>
<h2 id="idea-form-title">Pitch your idea</h2>
<label for="idea-title">Give it a name</label>
<input id="idea-title" name="idea" type="text" required placeholder="A filter for outdoor seating">
<label for="idea-area">Where would it help? <span>(optional)</span></label>
<select id="idea-area" name="area"><option value="">Pick a part of the site</option><option>Finding events</option><option>Maps and location</option><option>Saving and sharing plans</option><option>Alerts and updates</option><option>Something else</option></select>
<label for="idea-detail">What would it help you do?</label>
<textarea id="idea-detail" name="details" rows="5" required placeholder="I’d use it when…"></textarea>
<label for="idea-email">Email <span>(optional)</span></label>
<input id="idea-email" name="email" type="email" autocomplete="email" aria-describedby="idea-privacy">
<p id="idea-privacy" class="idea-note">Your idea is submitted privately through Netlify Forms. Leave an email only if we can contact you about this idea. Please don’t include sensitive information.</p>
<button type="submit" class="idea-button">Send my idea <span aria-hidden="true">↗</span></button>
<p class="idea-note">Promoting an event instead? <a href="/submit-event/">Submit your event</a>.</p>
</form></div>`;
const received=`<section class="idea-received"><p class="idea-kicker">✳ THE DFW IDEA BOX</p><h1>We got your idea.</h1><p>Thanks for helping shape Out &amp; About DFW. We’ll review your request within 24 hours.</p><div class="idea-actions"><a class="idea-button" href="/feature-requests/">Send another idea <span aria-hidden="true">↗</span></a><a href="/events.html">Browse events</a></div></section>`;
module.exports=({write,page})=>{
  write('feature-requests/index.html',page('Feature Requests | Out &amp; About DFW','Suggest a feature for Out &amp; About DFW. Every feature request is reviewed within 24 hours. Send as many ideas as you like.',body,'/feature-requests/',extra));
  write('feature-requests/received/index.html',page('Idea received | Out &amp; About DFW','Confirmation for an Out &amp; About DFW feature request.',received,'/feature-requests/received/',extra+'<meta name="robots" content="noindex,follow">'));
};
