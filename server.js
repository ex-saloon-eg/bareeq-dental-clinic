// Bareeq dental clinic: static site + bookings + admin. No dependencies.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECRET = crypto.createHash('sha256').update('bareeq|' + ADMIN_PASSWORD).digest();
const PUB = __dirname; const BLOCK = new Set(['server.js','package.json','package-lock.json']);
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB = path.join(DATA_DIR, 'db.json');
const DEFAULT_CONTENT = {
  phoneDisplay: '+20 10 99997058', phoneIntl: '201099997058',
  address: 'لاصيفر امام المدرسة الإعدادية', hours: 'السبت إلى الخميس: 1:00 PM إلى 9:00 PM · الجمعة: إجازة', mapUrl: '', vodafoneCash: '01099997058',
  stats: [['8','سنوات خبرة'],['+3000','مريض'],['6','تخصصات'],['100%','تعقيم']],
  doctorBio: 'أؤمن أن الأسنان الصحية تبدأ بثقة المريض. في عيادة بريق نشرح لك حالتك وخياراتك بوضوح، ونعالجك بهدوء وبدون ألم، بخطة علاج تناسب احتياجك وميزانيتك.',
  credentials: ['بكالوريوس طب وجراحة الفم والأسنان','خبرة 8 سنوات في طب وجراحة الأسنان','دورات متخصصة في الزراعة والتجميل والتقويم','عضو نقابة أطباء الأسنان'],
  prices: [['الكشف',''],['تنظيف وتلميع',''],['حشو تجميلي',''],['علاج عصب',''],['تبييض الأسنان',''],['زرعة سن',''],['تقويم (كامل)',''],['كشف أطفال','']]
};
let db = { content: {}, bookings: [], gallery: [] };
const UR = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, ''), UT = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const CLOUD = !!(UR && UT), KEY = process.env.STORE_KEY || 'bareeq_db_v1';
let cloudReady = !CLOUD, lastCloudErr = '', lastCloudSave = 0;
const rc = async cmd => { const r = await fetch(UR, { method: 'POST', headers: { Authorization: 'Bearer ' + UT, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(15000) }); const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || ('http ' + r.status)); return j.result; };
try { db = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch {}
const loadCloud = async () => {
  try {
    const v = await rc(['GET', KEY]);
    if (v) { db = JSON.parse(v); } else if (db.bookings.length || Object.keys(db.content).length || (db.gallery || []).length) { await rc(['SET', KEY, JSON.stringify(db)]); }
    cloudReady = true; lastCloudErr = ''; return true;
  } catch (e) { lastCloudErr = e.message; console.error('cloud load failed', e.message); return false; }
};
let timer = null, dirty = false;
const pushCloud = async () => {
  if (!CLOUD || !dirty) return; if (!cloudReady) { if (!(await loadCloud())) { timer = setTimeout(pushCloud, 8000); return; } }
  dirty = false;
  try { await rc(['SET', KEY, JSON.stringify(db)]); lastCloudSave = Date.now(); lastCloudErr = ''; } catch (e) { dirty = true; lastCloudErr = e.message; console.error('cloud save failed', e.message); timer = setTimeout(pushCloud, 8000); }
};
const save = () => { try { fs.writeFileSync(DB + '.tmp', JSON.stringify(db)); fs.renameSync(DB + '.tmp', DB); } catch (e) { console.error('save failed', e.message); } if (CLOUD) { dirty = true; clearTimeout(timer); timer = setTimeout(pushCloud, 400); } };
const ensure = () => { if (!Array.isArray(db.gallery)) db.gallery = []; if (!Array.isArray(db.bookings)) db.bookings = []; if (!db.content) db.content = {};
  db.gallery.forEach((g, i) => { if (!Number.isFinite(g.pair)) g.pair = Math.floor(i / 2) + 1; if (g.side !== 'before' && g.side !== 'after') g.side = i % 2 ? 'after' : 'before'; });
  const mx = db.gallery.reduce((m, g) => Math.max(m, g.pair || 0), 0); if (mx < 0) db.gallery = []; };
const galPub = () => db.gallery.map(g => ({ id: g.id, ts: g.ts, cap: g.cap || '', pair: g.pair, side: g.side }));
const content = () => Object.assign({}, DEFAULT_CONTENT, db.content);
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const makeToken = () => { const e = Date.now() + 12 * 3600e3; return e + '.' + sign(String(e)); };
const okToken = t => { if (!ADMIN_PASSWORD || !t) return false; const [e, s] = t.split('.'); return +e > Date.now() && s && s.length === sign(e).length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(e))); };
const cookie = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const fails = {};
const GAL = path.join(DATA_DIR, 'gallery'); fs.mkdirSync(GAL, { recursive: true });
const raw = (req, max) => new Promise((ok, no) => { const a = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(new Error('big')); req.destroy(); } else a.push(c); }); req.on('end', () => ok(Buffer.concat(a))); req.on('error', no); });
const MIME = { '.json': 'application/json', '.webmanifest': 'application/manifest+json',  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const json = (res, code, o, h = {}) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, h)); res.end(JSON.stringify(o)); };
const body = req => new Promise(r => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const west = s => s.replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, d => d.charCodeAt(0) - 0x6F0);
const clip = (s, n) => west(String(s == null ? '' : s)).slice(0, n);
const REDIRECT_TO = process.env.REDIRECT_TO || '';
const bookRate = {}; const ZC = new Map();
const srv = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname;
  if (REDIRECT_TO && p !== '/api/health') { res.writeHead(308, { Location: REDIRECT_TO.replace(/\/$/, '') + req.url, 'Cache-Control': 'no-store' }); return res.end(); }
  try {
    if (p === '/api/content' && req.method === 'GET') return json(res, 200, content());
    if (p === '/api/health') return json(res, 200, { ok: true, store: CLOUD ? (cloudReady ? 'upstash' : 'upstash-pending') : 'file', lastCloudSave, err: lastCloudErr ? 'yes' : '' });
    if (p === '/api/gallery' && req.method === 'GET') return json(res, 200, galPub(), { 'Cache-Control': 'no-cache' });
    if (p.startsWith('/g/') && req.method === 'GET') {
      const id = p.slice(3).replace(/\.jpg$/, ''); const fp = path.join(GAL, id + '.jpg');
      if (!/^[a-z0-9]{6,20}$/.test(id)) { res.writeHead(404); return res.end('404'); }
      let buf = null; try { buf = fs.readFileSync(fp); } catch {}
      if (!buf && CLOUD) { try { const v = await rc(['GET', 'bareeq_g_' + id]); if (v) { buf = Buffer.from(v, 'base64'); fs.writeFileSync(fp, buf); } } catch (e) { console.error('img load', e.message); } }
      if (!buf) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': buf.length }); return res.end(buf);
    }
    if (p === '/api/book' && req.method === 'POST') {
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress; const now = Date.now();
      bookRate[ip] = (bookRate[ip] || []).filter(t => now - t < 3600e3); if (bookRate[ip].length >= 8) return json(res, 429, { error: 'too many' });
      bookRate[ip].push(now);
      const b = await body(req);
      const name = clip(b.name, 80).trim(), phone = clip(b.phone, 30).trim();
      if (!name || !/^[0-9+\s()-]{7,20}$/.test(phone)) return json(res, 400, { error: 'بيانات غير صحيحة' });
      if (b.date && !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json(res, 400, { error: 'اليوم غير صحيح' });
      if (b.time) { const m = /^(\d{2}):(\d{2})$/.exec(b.time || ''); const dow = b.date ? new Date(b.date + 'T12:00:00Z').getUTCDay() : -1; if (!m || dow === 5 || +m[1] < 13 || +m[1] > 21 || (+m[1] === 21 && +m[2] !== 0) || (+m[2] !== 0 && +m[2] !== 30)) return json(res, 400, { error: 'الساعة خارج مواعيد العمل' }); }
      const bk = { id: 'BR' + crypto.randomInt(10000, 99999), name, phone, service: clip(b.service, 60), date: clip(b.date, 10), time: clip(b.time, 5), note: clip(b.note, 300), status: 'pending', createdAt: new Date().toISOString() };
      db.bookings.unshift(bk); db.bookings = db.bookings.slice(0, 2000); save();
      return json(res, 200, { ok: true, id: bk.id });
    }
    if (p === '/api/admin/login' && req.method === 'POST') {
      if (!ADMIN_PASSWORD) return json(res, 503, { error: 'كلمة مرور الإدارة غير مضبوطة بعد' });
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress; const f = fails[ip] || { n: 0, t: 0 };
      if (f.n >= 5 && Date.now() - f.t < 15 * 60e3) return json(res, 429, { error: 'محاولات كثيرة، حاول بعد 15 دقيقة' });
      const b = await body(req); const a = crypto.createHash('sha256').update(String(b.password || '')).digest(), c = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
      if (!crypto.timingSafeEqual(a, c)) { fails[ip] = { n: f.n + 1, t: Date.now() }; return json(res, 401, { error: 'كلمة المرور غير صحيحة' }); }
      delete fails[ip];
      return json(res, 200, { ok: true }, { 'Set-Cookie': `adm=${makeToken()}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200` });
    }
    if (p === '/api/admin/logout') return json(res, 200, { ok: true }, { 'Set-Cookie': 'adm=; Max-Age=0; Path=/' });
    if (p.startsWith('/api/admin/')) {
      if (!okToken(cookie(req).adm)) return json(res, 401, { error: 'unauthorized' });
      if (p === '/api/admin/me') return json(res, 200, { ok: true });
      if (p === '/api/admin/bookings' && req.method === 'GET') return json(res, 200, db.bookings);
      if (p === '/api/admin/booking' && req.method === 'POST') {
        const b = await body(req); const i = db.bookings.findIndex(x => x.id === b.id); if (i < 0) return json(res, 404, { error: 'not found' });
        if (b.action === 'delete') db.bookings.splice(i, 1);
        else if (['pending', 'confirmed', 'cancelled', 'done'].includes(b.status)) { db.bookings[i].status = b.status; if (b.confirmDate !== undefined) db.bookings[i].confirmDate = clip(b.confirmDate, 40); }
        save(); return json(res, 200, { ok: true });
      }
      if (p === '/api/admin/gallery/upload' && req.method === 'POST') {
        if (db.gallery.length >= 60) return json(res, 400, { error: 'الحد الأقصى 60 صورة. احذف بعض الصور أولاً' });
        let buf; try { buf = await raw(req, CLOUD ? 7e5 : 6e6); } catch { return json(res, 413, { error: 'الصورة كبيرة جداً' }); }
        if (buf.length < 1000 || buf[0] !== 0xFF || buf[1] !== 0xD8 || buf[2] !== 0xFF) return json(res, 400, { error: 'الملف ليس صورة JPEG صالحة' });
        const id = crypto.randomBytes(8).toString('hex'); if (CLOUD) { try { await rc(['SET', 'bareeq_g_' + id, buf.toString('base64')]); } catch (e) { return json(res, 502, { error: 'تعذر حفظ الصورة في المخزن، حاول مرة أخرى' }); } } fs.writeFileSync(path.join(GAL, id + '.jpg'), buf);
        const q = new URL(req.url, 'http://x').searchParams;
        let cap = ''; try { cap = clip(decodeURIComponent(q.get('cap') || ''), 80); } catch {}
        const side = q.get('side') === 'after' ? 'after' : 'before';
        let pair = parseInt(q.get('pair') || '', 10);
        if (!Number.isFinite(pair) || pair <= 0) {
          const mx = db.gallery.reduce((m, g) => Math.max(m, g.pair || 0), 0);
          const taken = db.gallery.some(g => g.pair === mx && g.side === side);
          pair = side === 'before' || taken || mx === 0 ? mx + 1 : mx;
        }
        db.gallery.push({ id, ts: Date.now(), cap, side, pair }); save(); return json(res, 200, { ok: true, id, pair, side });
      }
      if (p === '/api/admin/gallery' && req.method === 'POST') {
        const b = await body(req); const i = db.gallery.findIndex(x => x.id === b.id); if (i < 0) return json(res, 404, { error: 'not found' });
        if (b.action === 'delete') { try { fs.unlinkSync(path.join(GAL, b.id + '.jpg')); } catch {} if (CLOUD) { try { await rc(['DEL', 'bareeq_g_' + b.id]); } catch {} } db.gallery.splice(i, 1); save(); }
        else if (b.action === 'caption') { db.gallery[i].cap = clip(String(b.cap || ''), 80); save(); }
        else if (b.action === 'side') { db.gallery[i].side = b.side === 'after' ? 'after' : 'before'; save(); }
        return json(res, 200, { ok: true });
      }
      if (p === '/api/admin/content' && req.method === 'GET') return json(res, 200, content());
      if (p === '/api/admin/content' && req.method === 'POST') {
        const b = await body(req), c = {};
        for (const k of ['phoneDisplay', 'phoneIntl', 'address', 'hours', 'mapUrl', 'vodafoneCash', 'doctorBio']) if (typeof b[k] === 'string') c[k] = clip(b[k], 600);
        if (Array.isArray(b.stats)) c.stats = b.stats.slice(0, 4).map(x => [clip(x[0], 12), clip(x[1], 30)]);
        if (Array.isArray(b.credentials)) c.credentials = b.credentials.slice(0, 8).map(x => clip(x, 160));
        if (Array.isArray(b.prices)) c.prices = b.prices.slice(0, 30).map(x => [clip(x[0], 60), clip(x[1], 40)]).filter(x => x[0]);
        if (c.phoneIntl) c.phoneIntl = c.phoneIntl.replace(/\D/g, '');
        db.content = Object.assign({}, db.content, c); save(); return json(res, 200, content());
      }
      return json(res, 404, { error: 'not found' });
    }
    let f = p === '/' ? '/index.html' : p === '/admin' ? '/admin.html' : p;
    const fp = path.normalize(path.join(PUB, f)); const rel = fp.slice(PUB.length + 1);
    const okDir = !rel.includes('/') || /^fonts\/[\w.-]+$/.test(rel);
    if (!fp.startsWith(PUB) || !okDir || BLOCK.has(path.basename(fp)) || /^\./.test(path.basename(fp)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404'); }
    const ext = path.extname(fp), st = fs.statSync(fp), etag = 'W/"' + st.size.toString(36) + '-' + Math.round(st.mtimeMs).toString(36) + '"';
    const long = u.searchParams.has('v') || rel.startsWith('fonts/');
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'ETag': etag, 'Vary': 'Accept-Encoding', 'Cache-Control': (ext === '.html' || rel === 'sw.js') ? 'no-cache' : long ? 'public, max-age=31536000, immutable' : 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
    if (/^\.(html|css|js|json|svg|webmanifest)$/.test(ext)) {
      const ae = String(req.headers['accept-encoding'] || ''); const enc = /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : '';
      const ck = fp + '|' + etag + '|' + enc; let buf = ZC.get(ck);
      if (!buf) { const raw0 = fs.readFileSync(fp); buf = enc === 'br' ? zlib.brotliCompressSync(raw0, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : enc === 'gzip' ? zlib.gzipSync(raw0, { level: 9 }) : raw0; if (ZC.size > 200) ZC.clear(); ZC.set(ck, buf); }
      if (enc) h['Content-Encoding'] = enc; h['Content-Length'] = buf.length; res.writeHead(200, h); return res.end(buf);
    }
    h['Content-Length'] = st.size; res.writeHead(200, h);
    fs.createReadStream(fp).pipe(res);
  } catch (e) { console.error(e); json(res, 500, { error: 'server' }); }
});
(async () => { if (CLOUD) await loadCloud(); ensure(); srv.listen(PORT, () => console.log('Bareeq clinic on :' + PORT + ' store=' + (CLOUD ? (cloudReady ? 'upstash' : 'file(upstash pending)') : 'file') + (ADMIN_PASSWORD ? '' : ' (ADMIN_PASSWORD not set: admin disabled)'))); })();
