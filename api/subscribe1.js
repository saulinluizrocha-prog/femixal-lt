const https = require('https');
const http = require('http');
const querystring = require('querystring');
const url = require('url');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  // Parse body
  const body = await parseBody(req);
  const order = {};
  for (const [key, value] of Object.entries(body)) {
    if (value !== '') {
      order[key] = value;
    }
  }

  order['is_smart_form'] = true;

  // Define IP
  const ip = (
    req.headers['x-forwarded-for'] ||
    req.headers['x-real-ip'] ||
    req.connection?.remoteAddress ||
    ''
  ).split(',')[0].trim();
  order['ip'] = ip;

  // Parse referer query params
  const referer = req.headers['referer'] || '';
  let refererQuery = {};
  try {
    const parsed = new URL(referer);
    refererQuery = Object.fromEntries(parsed.searchParams.entries());
  } catch (e) {}

  const submitUrl = 'https://tracker.everad.com/conversion/new';
  const postData = querystring.stringify({ ...refererQuery, ...order });

  try {
    const result = await makeRequest(submitUrl, postData);

    if (result.statusCode === 400) {
      res.redirect(referer + (referer.includes('?') ? '&' : '?') + 'is_blacklist_error=true');
      return;
    } else if (result.statusCode === 423) {
      res.redirect(referer + (referer.includes('?') ? '&' : '?') + 'is_pending_order_check_failed=true');
      return;
    } else if (result.statusCode === 401 || result.statusCode === 403 || result.statusCode !== 200) {
      res.redirect(referer + (referer.includes('?') ? '&' : '?') + 'is_blacklist_error=true');
      return;
    }

    // Success - parse conversion_id
    let conversionId = '';
    try {
      const data = JSON.parse(result.body);
      conversionId = data.id || '';
    } catch (e) {}

    // Build the thank you page HTML
    const name = body.name || '';
    const phone = body.phone || '';
    const sid5 = body.sid5 || '';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(buildThankYouPage(conversionId, name, phone, sid5));

  } catch (error) {
    res.redirect(referer + (referer.includes('?') ? '&' : '?') + 'is_blacklist_error=true');
  }
};

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const contentType = req.headers['content-type'] || '';
        if (contentType.includes('application/json')) {
          resolve(JSON.parse(body));
        } else {
          resolve(querystring.parse(body));
        }
      } catch (e) {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function makeRequest(targetUrl, postData) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const options = {
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const client = parsed.protocol === 'https:' ? https : http;
    const request = client.request(options, (response) => {
      let body = '';
      response.on('data', chunk => body += chunk);
      response.on('end', () => resolve({ statusCode: response.statusCode, body }));
    });

    request.on('error', reject);
    request.write(postData);
    request.end();
  });
}

function buildThankYouPage(conversionId, name, phone, sid5) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Jūsų užsakymas priimas</title>
  <link rel="stylesheet" href="/default-css/subscribe-1.css">
  <script src="https://code.jquery.com/jquery-3.6.0.min.js"
    integrity="sha256-/xUj+3OJU5yExlq6GSYGSHk7tPXikynS7ogEvDej/m4=" crossorigin="anonymous"></script>
  <script src="/default-js/call-center-reach-time.js"></script>
</head>
<body data-long-time-text="7 минут">
  <div class="content">
    <div class="panel">
      <div class="panel-body">
        <div class="thank-you">Ačiū! Jūsų užsakymas <span class="thank-you__order-id">№${conversionId}</span> sėkmingai patvirtintas!</div>
        <div class="we-will-call-you we-will-call-you__timer" style="display: none;">
          Su jumis susisieksime greitu metu <span class="we-will-call-you__countdown">00:07:00</span> minučių
        </div>
        <div class="we-will-call-you we-will-call-you__title">
          Artimiausiu metu su jumis susisieks vadybininkas, padės patvirtinti užsakymą.
        </div>
        <form class="parent x_resubmit_form">
          <div class="data js-data">
            <div class="data__block">
              <div class="data__item">
                <span class="data__key">Jūsų vardas:</span>
                <span class="x_client_name">${name}</span>
              </div>
              <div class="data__item">
                <span class="data__key">Jūsų telefonas:</span>
                <span class="x_client_phone">${phone}</span>
              </div>
            </div>
            <span class="js-change-btn data__change">
              <svg width="15" height="15" viewBox="0 0 15 15" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M1 14H4.25L5.0625 13.1875M1 14V10.75L1.8125 9.9375M1 14H14M9.53125 2.21875L10.75 1L14 4.25L12.7812 5.46875M9.53125 2.21875L12.7812 5.46875M9.53125 2.21875L1.8125 9.9375M12.7812 5.46875L5.0625 13.1875M1.8125 9.9375L5.0625 13.1875" stroke="#777777" />
              </svg>
              Pakeisti
            </span>
          </div>
          <div class="correction js-change">
            <div class="correction__block">
              <p class="correction__title">Pakeisti duomenis</p>
              <div class="correction__close js-btn-cancel"><span>Atšaukti</span></div>
            </div>
            <div class="correction__item">
              <label class="correction__label">Jūsų vardas</label>
              <input class="correction__input correction__input--name" type="text" name="name">
            </div>
            <div class="correction__item">
              <label class="correction__label">Jūsų telefonas</label>
              <input class="correction__input correction__input--phone" type="text" name="phone" required>
              <input type="hidden" name="id" value="${conversionId}">
              <input type="hidden" name="sid5" value="${sid5}"/>
            </div>
            <div class="correction__buttons button">
              <button class="button__item js-btn-change">Pakeisti</button>
              <span class="button__item js-btn-cancel button__item--cancel">Nekeisti</span>
            </div>
          </div>
        </form>
        <div class="cta">
          <div class="cta__item">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="19" stroke="#FFD028" stroke-width="2"/><path d="M10.5 17.5L19 27.5L29 14" stroke="#FFD028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Patikrinkite ar teisingai įvedėte telefono numerį.
          </div>
          <div class="cta__item">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="19" stroke="#FFD028" stroke-width="2"/><path d="M10.5 17.5L19 27.5L29 14" stroke="#FFD028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Išjunkite begarsį rėžimą.
          </div>
          <div class="cta__item">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="19" stroke="#FFD028" stroke-width="2"/><path d="M10.5 17.5L19 27.5L29 14" stroke="#FFD028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Turėkite telefona šalia savęs
          </div>
          <div class="cta__item">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="19" stroke="#FFD028" stroke-width="2"/><path d="M10.5 17.5L19 27.5L29 14" stroke="#FFD028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            Atsiliepkite į skambutį iš nežinomo numerio.
          </div>
        </div>
      </div>
      <div class="subscribe__bar" style="display: none;">
        <span>Gaukite nuolatine nuolaida!</span>
        <svg width="14" height="13" viewBox="0 0 14 13" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 6L7 12L13 6M1 1L7 7L13 1" stroke="black"></path></svg>
      </div>
      <div class="subscribe">
        <div class="subscribe__cta">Gaukite 50% nuolaida sekančiam apsipirkimui!</div>
        <form class="subscribe__input" action="/api/mail-subscribe" method="post">
          <input type="email" name="email" placeholder="Įveskite savo el. Pašto adresą" autocomplete="email" required>
          <input type="hidden" name="id" value="${conversionId}">
          <button type="submit">
            <span class="subscribe__submit-text">Sekti</span>
            <svg width="24" height="19" viewBox="0 0 25 19" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M24 9.5L-5.96046e-07 9.5M24 9.5L15.5294 18M24 9.5L15.5294 1" stroke="black"></path></svg>
          </button>
        </form>
      </div>
    </div>
    <div class="footer">
      <a href="privacy.html" target="_blank">Politika Konfidencialu</a>
    </div>
  </div>
  <script>
    $('.js-change-btn').click(function(){let n=$('.x_client_name').html(),p=$('.x_client_phone').html();$('.js-data').hide();setTimeout(function(){$('.correction__input--name').val(n);$('.correction__input--phone').val(p);$('.js-change').fadeIn(100)},0)});
    $('.js-btn-change').click(function(){let n=$('.correction__input--name').val(),p=$('.correction__input--phone').val();$('.x_client_name').html(n);$('.x_client_phone').html(p);$('.js-change').hide();setTimeout(function(){$('.js-data').fadeIn(100)},0)});
    $('.js-btn-cancel').click(function(){$('.js-change').hide();setTimeout(function(){$('.js-data').fadeIn(100)},0)});
  </script>
  <script>
    const subscribeBar=document.querySelector('.subscribe__bar'),subscribe=document.querySelector('.subscribe');
    subscribeBar.addEventListener('click',function(){subscribe.scrollIntoView()});
    window.addEventListener('resize',toggleSubscribeBar);window.addEventListener('scroll',toggleSubscribeBar);toggleSubscribeBar();
    function toggleSubscribeBar(){const v=isInViewport(subscribe);subscribeBar.style.display=v?'none':'flex'}
    function isInViewport(el){const p=el.getBoundingClientRect();return p.top<window.innerHeight&&p.bottom>=0}
    $(document).ready(function(){const c=document.querySelector('.we-will-call-you__countdown');let s=defineTimeout();if(s){$('.we-will-call-you__title').hide();$('.we-will-call-you__timer').show();resume()}function resume(){c.textContent=format(s--);if(s>=0)setTimeout(resume,1000);else{$('.we-will-call-you__title').show();$('.we-will-call-you__timer').hide()}}});
    function format(t){const h=Math.floor(t/3600),m=Math.floor((t-h*3600)/60),s=t%60;return pad(h)+':'+pad(m)+':'+pad(s)}
    function pad(x){const s=String(x);return s.length>1?s:'0'+s}
    function defineTimeout(){if(!window.smart_form_call_timings)return;const s=window.smart_form_call_timings[window.country_code];if(!s)return;const t=moment().tz(s.timezone),h=t.hours();for(let i=0;i<s.intervals.length;++i){const iv=s.intervals[i];if(iv.fromHour<=h&&h<iv.toHour)return iv.timing}}
  </script>
  <script>
    const session_id=uuid(),form=$('form.x_resubmit_form'),subscribeForm=$('form.subscribe__input');
    let timeSpent=0;setInterval(function(){timeSpent++},1000);
    $.post('/api/submit-version',getVersionData('created'),()=>{console.log('order created')});
    localStorage.setItem('phone',getVersionData('created').phone);
    form.submit(function(ev){ev.preventDefault();const d={};form.find("input").each(function(){var i=$(this);d[i.attr("name")]=i.val()});d.id=parseInt(d.id);if(localStorage.getItem('phone')===getVersionData().phone){$.post('/api/submit-version',getVersionData('skipped:duplicate'),()=>{console.log('duplicate')});return}if(getVersionData().phone.length<3){$.post('/api/submit-version',getVersionData('skipped:invalid'),()=>{console.log('invalid')});return}$.post('/api/resubmit',d,()=>{console.log('phone resubmited');document.cookie='client_name='+d.name+';';document.cookie='client_phone='+d.phone+';';localStorage.setItem('phone',d.phone)});$.post('/api/submit-version',getVersionData('updated'),()=>{console.log('phone resubmited')})});
    $(window).on('unload',function(){const q=$.param(getVersionData('user:left'));navigator.sendBeacon('/api/submit-version?'+q)});
    subscribeForm.submit(function(ev){ev.preventDefault();const d={};subscribeForm.find("input").each(function(){var i=$(this);d[i.attr("name")]=i.val()});$.post('/api/submit-version',getVersionData('user:subscribed',d),()=>{console.log('subscribed')});$.post('/api/mail-subscribe',d,()=>{window.location.pathname='success.html'})});
    function getVersionData(status='',additionalParams={}){const d={timeSpent:timeSpent+' seconds'};form.find("input").each(function(){var i=$(this);d[i.attr("name")]=i.val()});if(!d.phone)d.phone=$('.x_client_phone').text();if(!d.name)d.name=$('.x_client_name').text();d.id=parseInt(d.id);return{status:status,session_id:session_id,landing_url:document.location.href,data:JSON.stringify(Object.assign({},additionalParams,d)),phone:d.phone,order_id:d.id}}
    function uuid(){var d=new Date().getTime(),d2=(performance&&performance.now&&performance.now()*1000)||0;return"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){var r=Math.random()*16;if(d>0){r=(d+r)%16|0;d=Math.floor(d/16)}else{r=(d2+r)%16|0;d2=Math.floor(d2/16)}return(c==="x"?r:(r&0x3)|0x8).toString(16)})}
  </script>
</body>
</html>`;
}
