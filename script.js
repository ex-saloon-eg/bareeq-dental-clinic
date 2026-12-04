const CONFIG = { phoneDisplay: "+20 10 99997058", phoneIntl: "201099997058", address: "لاصيفر البلد", hours: "", mapUrl: "", stats: [], prices: [], credentials: [], doctorBio: "" };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function render(C) {
  Object.assign(CONFIG, C);
  $('phoneTxt').textContent = C.phoneDisplay; $('addr').textContent = C.address; $('hours').textContent = C.hours;
  document.querySelectorAll('[data-call]').forEach(a => a.href = 'tel:+' + C.phoneIntl);
  document.querySelectorAll('[data-wa]').forEach(a => { a.href = wa('أهلاً عيادة بريق، أريد الاستفسار عن حجز موعد.'); a.target = '_blank'; a.rel = 'noopener'; });
  if (C.stats && C.stats.length) $('stats').innerHTML = C.stats.map(s => `<div><b>${esc(s[0])}</b><span>${esc(s[1])}</span></div>`).join('');
  if (C.vodafoneCash) { const v=$('vf'); v.hidden=false; v.innerHTML = '📱 فودافون كاش: <b dir="ltr">' + esc(C.vodafoneCash) + '</b>'; }
  if (C.doctorBio) $('bio').textContent = C.doctorBio;
  if (C.credentials) $('creds').innerHTML = C.credentials.map(c => `<li>${esc(c)}</li>`).join('');
  if (C.prices) $('prices-t').innerHTML = C.prices.map(p => `<div class="rv in"><span>${esc(p[0])}</span><b>${p[1] ? esc(p[1]) : 'اسأل عن السعر'}</b></div>`).join('');
  if (C.mapUrl) $('mapbtn').innerHTML = `<a class="btn ghost" href="${esc(C.mapUrl)}" target="_blank" rel="noopener">📍 افتح في الخرائط</a>`;
}
const wa = t => 'https://wa.me/' + CONFIG.phoneIntl + (t ? '?text=' + encodeURIComponent(t) : '');
$('yr').textContent = new Date().getFullYear();
fetch('/api/content').then(r => r.json()).then(render).catch(() => render({}));
$('form').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.target), btn = e.target.querySelector('button'), out = $('fmsg');
  btn.disabled = true; out.textContent = '';
  try {
    const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(f)) });
    const j = await r.json(); if (!r.ok) throw j;
    const msg = `حجز جديد - عيادة بريق\nرقم الحجز: ${j.id}\nالاسم: ${f.get('name')}\nالخدمة: ${f.get('service')}\nالتاريخ المفضل: ${f.get('date') || 'غير محدد'}`;
    out.innerHTML = `✅ تم استلام طلبك (رقم ${esc(j.id)}). سنتواصل معك لتأكيد الموعد. <a href="${wa(msg)}" target="_blank" rel="noopener">أرسل نسخة على واتساب</a>`;
    e.target.reset();
  } catch (x) { out.textContent = (x && x.error) || 'تعذر الإرسال، تواصل معنا على واتساب.'; }
  btn.disabled = false;
});
document.querySelectorAll('#menu a').forEach(a => a.addEventListener('click', () => $('menu').classList.remove('open')));
const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 });
document.querySelectorAll('.card,.why,.steps>div,.split-img').forEach(el => { el.classList.add('rv'); io.observe(el); });
if (location.search.includes('shot')) document.querySelectorAll('.rv').forEach(e => e.classList.add('in'));
