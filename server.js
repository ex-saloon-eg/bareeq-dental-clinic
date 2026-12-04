// Bareeq dental clinic: static site + bookings + admin. No dependencies.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SECRET = crypto.createHash('sha256').update('bareeq|' + ADMIN_PASSWORD).digest();
const PUB = __dirname; const BLOCK = new Set(['server.js','package.json','package-lock.json']);
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB = path.join(DATA_DIR, 'db.json');
const DEFAULT_CONTENT = {
  phoneDisplay: '+20 10 99997058', phoneIntl: '201099997058',
  address: 'لاصيفر البلد', hours: 'يومياً من 11:00 AM إلى 11:00 PM · الجمعة من 1:00 PM إلى 11:00 PM', mapUrl: '', vodafoneCash: '01099997058',
  stats: [['8','سنوات خبرة'],['+3000','مريض'],['6','تخصصات'],['100%','تعقيم']],
  doctorBio: 'أؤمن أن الأسنان الصحية تبدأ بثقة المريض. في عيادة بريق نشرح لك حالتك وخياراتك بوضوح، ونعالجك بهدوء وبدون ألم، بخطة علاج تناسب احتياجك وميزانيتك.',
  credentials: ['بكالوريوس طب وجراحة الفم والأسنان','خبرة 8 سنوات في طب وجراحة الأسنان','دورات متخصصة في الزراعة والتجميل والتقويم','عضو نقابة أطباء الأسنان'],
  prices: [['الكشف',''],['تنظيف وتلميع',''],['حشو تجميلي',''],['علاج عصب',''],['تبييض الأسنان',''],['زرعة سن',''],['تقويم (كامل)',''],['كشف أطفال','']]
};
let db = { content: {}, bookings: [] };
try { db = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch {}
const save = () => { try { fs.writeFileSync(DB + '.tmp', JSON.stringify(db)); fs.renameSync(DB + '.tmp', DB); } catch (e) { console.error('save failed', e.message); } };
const content = () => Object.assign({}, DEFAULT_CONTENT, db.content);
const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
const makeToken = () => { const e = Date.now() + 12 * 3600e3; return e + '.' + sign(String(e)); };
const okToken = t => { if (!ADMIN_PASSWORD || !t) return false; const [e, s] = t.split('.'); return +e > Date.now() && s && s.length === sign(e).length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(e))); };
const cookie = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
const fails = {};
const GAL = path.join(DATA_DIR, 'gallery'); fs.mkdirSync(GAL, { recursive: true });
if (!Array.isArray(db.gallery)) db.gallery = [];
const raw = (req, max) => new Promise((ok, no) => { const a = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { no(new Error('big')); req.destroy(); } else a.push(c); }); req.on('end', () => ok(Buffer.concat(a))); req.on('error', no); });
const MIME = { '.json': 'application/json', '.webmanifest': 'application/manifest+json',  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const json = (res, code, o, h = {}) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, h)); res.end(JSON.stringify(o)); };
const body = req => new Promise(r => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const west = s => s.replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, d => d.charCodeAt(0) - 0x6F0);
const clip = (s, n) => west(String(s == null ? '' : s)).slice(0, n);
const bookRate = {};
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname;
  try {
    if (p === '/api/content' && req.method === 'GET') return json(res, 200, content());
    if (p === '/api/gallery' && req.method === 'GET') return json(res, 200, db.gallery.filter(g => fs.existsSync(path.join(GAL, g.id + '.jpg'))).map(g => ({ id: g.id, ts: g.ts })), { 'Cache-Control': 'no-cache' });
    if (p.startsWith('/g/') && req.method === 'GET') {
      const id = p.slice(3).replace(/\.jpg$/, ''); const fp = path.join(GAL, id + '.jpg');
      if (!/^[a-z0-9]{6,20}$/.test(id) || !fs.existsSync(fp)) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' }); return fs.createReadStream(fp).pipe(res);
    }
    if (p === '/api/book' && req.method === 'POST') {
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress; const now = Date.now();
      bookRate[ip] = (bookRate[ip] || []).filter(t => now - t < 3600e3); if (bookRate[ip].length >= 8) return json(res, 429, { error: 'too many' });
      bookRate[ip].push(now);
      const b = await body(req);
      const name = clip(b.name, 80).trim(), phone = clip(b.phone, 30).trim();
      if (!name || !/^[0-9+\s()-]{7,20}$/.test(phone)) return json(res, 400, { error: 'بيانات غير صحيحة' });
      if (b.date && !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return json(res, 400, { error: 'اليوم غير صحيح' });
      if (b.time) { const m = /^(\d{2}):(\d{2})$/.exec(b.time || ''); const dow = b.date ? new Date(b.date + 'T12:00:00Z').getUTCDay() : -1; const lo = dow === 5 ? 13 : 11; if (!m || +m[1] < lo || +m[1] > 22 || (+m[2] !== 0 && +m[2] !== 30)) return json(res, 400, { error: 'الساعة خارج مواعيد العمل' }); }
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
        let buf; try { buf = await raw(req, 6e6); } catch { return json(res, 413, { error: 'الصورة كبيرة جداً' }); }
        if (buf.length < 1000 || buf[0] !== 0xFF || buf[1] !== 0xD8 || buf[2] !== 0xFF) return json(res, 400, { error: 'الملف ليس صورة JPEG صالحة' });
        const id = crypto.randomBytes(8).toString('hex'); fs.writeFileSync(path.join(GAL, id + '.jpg'), buf);
        db.gallery.push({ id, ts: Date.now() }); save(); return json(res, 200, { ok: true, id });
      }
      if (p === '/api/admin/gallery' && req.method === 'POST') {
        const b = await body(req); const i = db.gallery.findIndex(x => x.id === b.id); if (i < 0) return json(res, 404, { error: 'not found' });
        if (b.action === 'delete') { try { fs.unlinkSync(path.join(GAL, b.id + '.jpg')); } catch {} db.gallery.splice(i, 1); save(); }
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
    const fp = path.normalize(path.join(PUB, f));
    if (!fp.startsWith(PUB) || fp.slice(PUB.length+1).includes('/') || BLOCK.has(path.basename(fp)) || /^\./.test(path.basename(fp)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404'); }
    const ext = path.extname(fp);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN' });
    fs.createReadStream(fp).pipe(res);
  } catch (e) { console.error(e); json(res, 500, { error: 'server' }); }
}).listen(PORT, () => console.log('Bareeq clinic on :' + PORT + (ADMIN_PASSWORD ? '' : ' (ADMIN_PASSWORD not set: admin disabled)')));
