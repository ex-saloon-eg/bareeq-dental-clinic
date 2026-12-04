const CONFIG = { phoneDisplay: "+20 10 99997058", phoneIntl: "201099997058", address: "لاصيفر امام المدرسة الإعدادية", hours: "", mapUrl: "", stats: [], prices: [], credentials: [], doctorBio: "" };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function render(C) {
  Object.assign(CONFIG, C);
  $('phoneTxt').textContent = C.phoneDisplay; $('addr').textContent = C.address; $('hours').innerHTML = String(C.hours||'').split(/\s*[·\n]\s*/).filter(Boolean).map(p => `<span class="hl">${esc(p)}</span>`).join('');
  document.querySelectorAll('[data-call]').forEach(a => a.href = 'tel:+' + C.phoneIntl);
  document.querySelectorAll('[data-wa]').forEach(a => { a.href = wa('السلام عليكم ورحمة الله وبركاته، عيادة بريق. أريد الاستفسار عن حجز موعد.'); a.target = '_blank'; a.rel = 'noopener'; });
  if (C.stats && C.stats.length) { $('stats').innerHTML = C.stats.map(s => `<div><b data-v="${esc(s[0])}">${esc(s[0])}</b><span>${esc(s[1])}</span></div>`).join(''); countUp(); }
  if (C.vodafoneCash) { const v=$('vf'); v.hidden=false; v.innerHTML = '📱 فودافون كاش: <b dir="ltr">' + esc(C.vodafoneCash) + '</b>'; }
  if (C.doctorBio) $('bio').textContent = C.doctorBio;
  if (C.credentials) $('creds').innerHTML = C.credentials.map(c => `<li>${esc(c)}</li>`).join('');
  if (C.prices) $('prices-t').innerHTML = C.prices.map(p => `<div class="rv in"><span>${esc(p[0])}</span><b>${p[1] ? esc(p[1]) : 'اسأل عن السعر'}</b></div>`).join('');
  if (C.mapUrl) $('mapbtn').innerHTML = `<a class="btn ghost" href="${esc(C.mapUrl)}" target="_blank" rel="noopener">📍 افتح في الخرائط</a>`;
}
function countUp(){const els=[...document.querySelectorAll('#stats b[data-v]')];if(!els.length)return;
  const run=b=>{const v=b.dataset.v,m=/^(\D*)(\d+)(.*)$/.exec(v);if(!m||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const n=+m[2],t0=performance.now(),D=1400;
    const f=t=>{const k=Math.min(1,(t-t0)/D),e=1-Math.pow(1-k,3);b.textContent=m[1]+Math.round(n*e)+m[3];if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)};
  const o=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting){run(x.target);o.unobserve(x.target)}}),{threshold:.6});els.forEach(b=>o.observe(b))}
const wa = t => 'https://wa.me/' + CONFIG.phoneIntl + (t ? '?text=' + encodeURIComponent(t) : '');
$('yr').textContent = new Date().getFullYear();
fetch('/api/content').then(r => r.json()).then(render).catch(() => render({}));

/* day/time pickers (Africa/Cairo), hours: Sat-Thu 13:00-21:00, Friday closed */
(function(){
  const dsel=$('bday'), tsel=$('btime'); if(!dsel) return;
  const tz='Africa/Cairo', pad=n=>String(n).padStart(2,'0');
  const parts=d=>{const o={};new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).forEach(p=>o[p.type]=p.value);return o};
  const nowP=parts(new Date()), todayKey=nowP.year+'-'+nowP.month+'-'+nowP.day, nowMin=(+nowP.hour)*60+(+nowP.minute);
  const names=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  const hrs=dow=>dow===5?[0,0]:[13,21];
  const fmt=m=>{const h=Math.floor(m/60),mm=m%60,ap=h>=12?'PM':'AM',h12=h%12||12;return h12+':'+pad(mm)+' '+ap};
  const slots=(key,dow)=>{const [a,b]=hrs(dow);const out=[];if(a>=b)return out;for(let m=a*60;m<=b*60;m+=30){ if(key===todayKey&&m<=nowMin+30) continue; out.push(m);}return out};
  const base=new Date(Date.UTC(+nowP.year,+nowP.month-1,+nowP.day,12));
  for(let i=0;i<14;i++){const d=new Date(base.getTime()+i*864e5),dow=d.getUTCDay(),key=d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());
    if(!slots(key,dow).length) continue;
    const o=document.createElement('option');o.value=key;o.dataset.dow=dow;o.textContent=names[dow]+' ' + d.getUTCDate()+'/'+(d.getUTCMonth()+1)+'/'+d.getUTCFullYear();dsel.appendChild(o)}
  dsel.addEventListener('change',()=>{const o=dsel.selectedOptions[0];tsel.innerHTML='';
    if(!o||!o.value){tsel.disabled=true;tsel.innerHTML='<option value="">اختر اليوم أولاً</option>';return}
    tsel.disabled=false;tsel.innerHTML='<option value="">اختر الساعة</option>'+slots(o.value,+o.dataset.dow).map(m=>`<option value="${pad(Math.floor(m/60))}:${pad(m%60)}">${fmt(m)}</option>`).join('')});
  window.__fmtDay=()=>dsel.selectedOptions[0]?.textContent||''; window.__fmtTime=()=>tsel.selectedOptions[0]?.textContent||'';
})();
$('form').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.target), btn = e.target.querySelector('button'), out = $('fmsg');
  btn.disabled = true; out.textContent = '';
  let w = null; try { w = window.open('', '_blank'); } catch (_) {}
  try {
    const r = await fetch('/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(f)) });
    const j = await r.json(); if (!r.ok) throw j;
    const msg = `السلام عليكم ورحمة الله وبركاته\nحجز جديد - عيادة بريق\nرقم الحجز: ${j.id}\nالاسم: ${f.get('name')}\nالهاتف: ${f.get('phone')}\nالخدمة: ${f.get('service')}\nالموعد: ${window.__fmtDay()} - ${window.__fmtTime()}`;
    const link = wa(msg);
    out.innerHTML = `✅ تم استلام طلبك (رقم ${esc(j.id)}). سنتواصل معك لتأكيد الموعد. <a href="${link}" target="_blank" rel="noopener">إرسال على واتساب</a>`;
    if (w && !w.closed) { w.location.href = link; } else { setTimeout(() => { location.href = link; }, 900); }
    e.target.reset(); $('btime').disabled = true; $('btime').innerHTML = '<option value="">اختر اليوم أولاً</option>';
  } catch (x) { try { if (w) w.close(); } catch (_) {} out.textContent = (x && x.error) || 'تعذر الإرسال، تواصل معنا على واتساب.'; }
  btn.disabled = false;
});
document.querySelectorAll('#menu a').forEach(a => a.addEventListener('click', () => $('menu').classList.remove('open')));
const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 });
document.querySelectorAll('.card,.why,.steps>div,.split-img').forEach(el => { el.classList.add('rv'); io.observe(el); });
if (location.search.includes('shot')) document.querySelectorAll('.rv').forEach(e => e.classList.add('in'));

/* Western digits only */
(function(){const W=t=>t.replace(/[\u0660-\u0669]/g,d=>d.charCodeAt(0)-0x660).replace(/[\u06F0-\u06F9]/g,d=>d.charCodeAt(0)-0x6F0);const fix=()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const v=W(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v}};fix();new MutationObserver(fix).observe(document.body,{childList:true,subtree:true,characterData:false})})();

/* cases gallery (hidden until photos are uploaded) */
(function(){let L=[],ix=0;const lb=document.getElementById('lb');if(!lb)return;const im=lb.querySelector('img');
  const lc=document.createElement('div');lc.className='lbc';lb.appendChild(lc);
  const sideOf=g=>g.side==='after'?'بعد':'قبل';
  const lbl=g=>sideOf(g)+(g.cap?' · '+g.cap:'');
  const show=i=>{ix=(i+L.length)%L.length;im.src='/g/'+L[ix].id+'.jpg';lc.textContent=lbl(L[ix]);lc.hidden=false};
  fetch('/api/gallery').then(r=>r.json()).then(l=>{L=l;if(!l.length)return;document.getElementById('cases').hidden=false;document.getElementById('navcases').hidden=false;
    const byP={};l.forEach((g,i)=>{const p=g.pair==null?Math.floor(i/2)+1:g.pair;(byP[p]=byP[p]||[]).push(Object.assign({},g,{_i:i}))});
    document.getElementById('cg').innerHTML=Object.keys(byP).sort((a,b)=>a-b).map(k=>{const a=byP[k].slice().sort((x,y)=>(x.side==='after'?1:0)-(y.side==='after'?1:0));
      return '<div class="pair">'+a.map(g=>`<figure><button data-i="${g._i}" aria-label="${esc(lbl(g))}"><span class="tag">${sideOf(g)}</span><img loading="lazy" src="/g/${g.id}.jpg" alt="${esc(lbl(g))}"></button><figcaption>${esc(g.cap||'')}</figcaption></figure>`).join('')+'</div>'}).join('')}).catch(()=>{});
  document.getElementById('cg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;show(+b.dataset.i);lb.hidden=false});
  lb.addEventListener('click',e=>{const d=e.target.closest('[data-d]');if(d){show(ix+ +d.dataset.d);return}if(e.target===im)return;lb.hidden=true});
  document.addEventListener('keydown',e=>{if(lb.hidden)return;if(e.key==='Escape')lb.hidden=true;if(e.key==='ArrowLeft')show(ix+1);if(e.key==='ArrowRight')show(ix-1)});
  let x0=0;lb.addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});lb.addEventListener('touchend',e=>{const d=e.changedTouches[0].clientX-x0;if(Math.abs(d)>50)show(ix+(d<0?1:-1))});
})();
/* PWA */
(function(){if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  const p=document.getElementById('install');if(!p||matchMedia('(display-mode:standalone)').matches||navigator.standalone)return;let ev=null;
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;p.hidden=false});
  if(ios)p.hidden=false;
  p.addEventListener('click',async()=>{if(ev){ev.prompt();await ev.userChoice;ev=null;p.hidden=true}else alert(ios?'لتثبيت التطبيق: اضغط زر المشاركة في Safari ثم "إضافة إلى الشاشة الرئيسية"':'لتثبيت التطبيق: افتح قائمة المتصفح ثم "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية"')});
  window.addEventListener('appinstalled',()=>p.hidden=true);
})();

/* invite a friend (floating, beside the WhatsApp button) */
(function(){const box=document.getElementById('finv');if(!box)return;const inp=document.getElementById('invNum'),panel=document.getElementById('finvP'),btn=document.getElementById('finvBtn'),msg=document.getElementById('invm'),snd=document.getElementById('invSend');
  const norm=v=>{let d=String(v).replace(/[\u0660-\u0669]/g,c=>'\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(c)).replace(/[\u06F0-\u06F9]/g,c=>'\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9'.indexOf(c)).replace(/\D/g,'');if(d.startsWith('00'))d=d.slice(2);if(/^01\d{9}$/.test(d))return '20'+d.slice(1);if(/^1\d{9}$/.test(d))return '20'+d;if(/^201\d{9}$/.test(d))return d;return /^\d{8,15}$/.test(d)&&!d.startsWith('0')?d:''};
  const T='السلام عليكم ورحمة الله وبركاته\nيسعدنا دعوتك لزيارة عيادة بريق لطب الأسنان، د. محمد وجيه درويش.\nاحجز موعدك من هنا: https://bareeq-clinic.onrender.com';
  const open=o=>{panel.hidden=!o;btn.setAttribute('aria-expanded',o?'true':'false');if(o)setTimeout(()=>inp.focus(),60)};
  btn.addEventListener('click',()=>open(panel.hidden));
  const go=()=>{const n=norm(inp.value);if(!n){msg.textContent='اكتب رقم صحيح';msg.hidden=false;return}msg.hidden=true;const w=window.open('https://wa.me/'+n+'?text='+encodeURIComponent(T),'_blank');if(w)open(false)};
  snd.addEventListener('click',go);
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
})();
