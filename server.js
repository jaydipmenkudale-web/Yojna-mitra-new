require('dotenv').config();
const express = require('express'), path = require('path'), fs = require('fs');
const PDFDocument = require('pdfkit');
const { schemes, evaluate, sanitize } = require('./engine');
const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/login.html', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const GKEY = process.env.GEMINI_API_KEY, GMODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const AKEY = process.env.ANTHROPIC_API_KEY, AMODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const KEY = GKEY || AKEY; // whichever key is set enables the AI features (Gemini preferred)
const FONT = path.join(__dirname, 'fonts', 'NotoSansDevanagari-Regular.ttf');
const LOG = path.join(__dirname, 'data', 'applications.jsonl');

// tiny in-memory rate limiter for LLM endpoints (20 req / min / IP)
const hits = new Map();
const limit = (req, res, next) => {
  const k = req.ip, now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < 60000);
  if (a.length >= 20) return res.status(429).json({ error: 'rate_limited' });
  a.push(now); hits.set(k, a); next();
};
async function claude(prompt, max = 500) {
  if (!KEY) return null;
  try {
    if (GKEY) { // Google Gemini
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GMODEL}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': GKEY },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: max, temperature: 0.3 } })
      });
      const j = await r.json();
      if (!r.ok) console.error('Gemini error:', j.error?.message || r.status);
      return j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') ?? null;
    }
    const r = await fetch('https://api.anthropic.com/v1/messages', { // Anthropic
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': AKEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: AMODEL, max_tokens: max, messages: [{ role: 'user', content: prompt }] })
    });
    const j = await r.json();
    return j.content?.[0]?.text ?? null;
  } catch (e) { console.error('AI call failed:', e.message); return null; }
}

app.get('/api/health', (_, res) => res.json({ ok: true, ai: !!KEY, schemes: schemes.length }));
app.get('/api/schemes', (_, res) => res.json(schemes.map(({ id, name, en, benefit, docs, sources, checklistNote }) => ({ id, name, en, benefit, docs, sources, checklistNote }))));

// Eligibility: deterministic rules engine
app.post('/api/evaluate', (req, res) => res.json({ results: evaluate(sanitize(req.body.profile)) }));

// LLM extraction of facts from free Marathi/Hindi/English speech
app.post('/api/extract', limit, async (req, res) => {
  const text = String(req.body.text || '').slice(0, 600), key = String(req.body.currentKey || '');
  const out = await claude(`Extract facts about an Indian rural citizen from this Marathi/Hindi/English text. Return ONLY a JSON object, omit unknown keys: age(number), female(bool), widow(bool), farmer(bool), land(acres number), income(annual rupees number), ration("पिवळे"|"केशरी"|"पांढरे"|"नाही"), kutcha(bool), noLpg(bool), taxpayer(bool). The question just asked was about: ${key}. Text: """${text}"""`, 300);
  let facts = {};
  try { facts = sanitize(JSON.parse(out.match(/\{[\s\S]*\}/)[0])); } catch {}
  res.json({ facts, ai: !!out });
});

// LLM advice / Q&A grounded on the engine's output
app.post('/api/advice', limit, async (req, res) => {
  const profile = sanitize(req.body.profile), q = String(req.body.question || '').slice(0, 400);
  const status = evaluate(profile).map(r => `${r.name}=${r.status}`).join('; ');
  const task = q ? `प्रश्न: ${q}\n३ वाक्यांत उत्तर द्या.` : 'कोणत्या योजना मिळतील, कोणती आधी घ्यावी आणि कुठे जावे ते ४ वाक्यांत सांगा.';
  const text = await claude(`तुम्ही 'योजना मित्र' आहात, ग्रामीण महाराष्ट्रातील नागरिकाला साध्या मराठीत मदत करता. फक्त खालील माहितीवरून उत्तर द्या, नवीन योजना/रक्कम बनवू नका.\nप्रोफाइल: ${JSON.stringify(profile)}\nपात्रता: ${status}\n${task}`, 500);
  res.json({ text, ai: !!text });
});

// Downloadable bilingual scheme document checklist.
app.get('/api/checklist/:id', (req, res) => {
  const scheme = schemes.find(item => item.id === req.params.id);
  if (!scheme) return res.status(404).json({ error: 'unknown scheme' });
  const lang = req.query.lang === 'en' ? 'en' : 'mr';
  const text = value => typeof value === 'string' ? value : (value && value[lang]) || '';
  const labels = lang === 'en'
    ? { title: 'Required document checklist', purpose: 'Purpose', where: 'Where to get it', note: 'Note', required: 'Required', conditional: 'If applicable', optional: 'Optional', recommended: 'Keep ready', sources: 'Official sources', reminder: 'Check the latest requirements with the implementing office before applying.' }
    : { title: 'लागणारी कागदपत्रे', purpose: 'कशासाठी', where: 'कुठे मिळेल', note: 'टीप', required: 'आवश्यक', conditional: 'लागू असल्यास', optional: 'पर्यायी', recommended: 'सोबत ठेवा', sources: 'अधिकृत स्रोत', reminder: 'अर्ज करण्यापूर्वी संबंधित कार्यालयाकडून अद्ययावत कागदपत्रांची पुष्टी करा.' };
  const pdf = new PDFDocument({ size: 'A4', margin: 44 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="yojna-mitra-${scheme.id}-${lang}-checklist.pdf"`);
  pdf.pipe(res);
  const font = fs.existsSync(FONT) ? (pdf.registerFont('M', FONT), 'M') : 'Helvetica';
  pdf.font(font).fillColor('#17324f').fontSize(18).text(`${text(scheme.name)} — ${labels.title}`, { width: 505 });
  pdf.moveDown(0.35).fontSize(10).fillColor('#526779').text(scheme.en || '', { width: 505 });
  pdf.moveDown(0.5).fontSize(10).fillColor('#263b4c').text(text(scheme.checklistNote), { width: 505 });
  pdf.moveDown(0.6);
  scheme.docs.forEach((item, index) => {
    if (pdf.y > 680) pdf.addPage();
    const type = labels[item.required] || labels.required;
    pdf.font(font).fontSize(12).fillColor('#17324f').text(`☐ ${index + 1}. ${text(item.name)} — ${type}`, { width: 505 });
    pdf.fontSize(10).fillColor('#293e50').text(`${labels.purpose}: ${text(item.purpose)}`, { indent: 18, width: 487 });
    pdf.text(`${labels.where}: ${text(item.where)}`, { indent: 18, width: 487 });
    if (text(item.note)) pdf.text(`${labels.note}: ${text(item.note)}`, { indent: 18, width: 487 });
    pdf.moveDown(0.55);
  });
  if (pdf.y > 680) pdf.addPage();
  pdf.moveDown(0.4).fontSize(12).fillColor('#17324f').text(labels.sources);
  (scheme.sources || []).forEach(source => {
    const url = source.url || '';
    pdf.fontSize(9).fillColor('#1b6a8d').text(`• ${text(source.label)}: ${url}`, { width: 505, link: url });
  });
  pdf.moveDown(0.8).fontSize(9).fillColor('#657889').text(labels.reminder, { width: 505 });
  pdf.end();
});
// Auto-filled PDF application form (Devanagari-capable)
app.post('/api/form', (req, res) => {
  const s = schemes.find(x => x.id === req.body.schemeId);
  if (!s) return res.status(404).json({ error: 'unknown scheme' });
  const en = req.body.lang === 'en';
  const fields = (Array.isArray(req.body.fields) ? req.body.fields : []).slice(0, 30).map(f => [String(f[0]).slice(0, 60), String(f[1]).slice(0, 120)]);
  fs.appendFile(LOG, JSON.stringify({ t: new Date().toISOString(), scheme: s.id }) + '\n', () => {}); // no personal data stored
  const d = new PDFDocument({ size: 'A4', margin: 50 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="yojna-mitra-${s.id}.pdf"`);
  d.pipe(res);
  const F = fs.existsSync(FONT) ? (d.registerFont('M', FONT), 'M') : 'Helvetica';
  d.rect(0, 0, 595, 90).fill('#0a2342');
  d.fillColor('#fff').font(F).fontSize(20).text(en ? `Application – ${s.en}` : `अर्ज – ${s.name}`, 50, 28, { width: 500 });
  d.fontSize(11).text(`${s.en}   |   ${new Date().toLocaleDateString('en-IN')}`, 50, 62);
  let y = 120; d.fillColor('#000');
  fields.forEach(([k, v]) => {
    d.font(F).fontSize(12).fillColor('#444').text(k, 50, y, { width: 190 });
    d.fillColor('#000').fontSize(13).text(v, 250, y, { width: 290 });
    d.moveTo(245, y + 20).lineTo(545, y + 20).strokeColor('#aaa').stroke(); y += 34;
  });
  y += 12; d.fontSize(13).text(en ? 'Documents to attach' : 'जोडलेली कागदपत्रे', 50, y); y += 22;
  s.docs.forEach(item => {
    const name = typeof item.name === 'string' ? item.name : item.name?.mr || '';
    const where = typeof item.where === 'string' ? item.where : item.where?.mr || '';
    if (y > 720) { d.addPage(); y = 55; }
    d.font(F).fontSize(11).text(`☐ ${name}  (${where})`, 60, y, { width: 480 }); y += 24;
  });  d.fontSize(11).text(en ? 'I declare that the information above is true.' : 'मी जाहीर करतो/करते की वरील माहिती खरी आहे.', 50, y + 30);
  d.text(en ? 'Signature: ______________________' : 'सही: ______________________', 50, y + 70);
  d.end();
});

// Anonymous usage stats for panchayat / CSC operators
app.get('/api/stats', (_, res) => {
  const c = {};
  try { fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).forEach(l => { const s = JSON.parse(l).scheme; c[s] = (c[s] || 0) + 1; }); } catch {}
  res.json({ formsGenerated: Object.values(c).reduce((a, b) => a + b, 0), byScheme: c });
});

// Mobile-number accounts for the sign-in page. Passwords are stored as scrypt hashes.
const crypto = require('crypto');
const USERS = path.join(__dirname, 'data', 'users.json');
const sessions = new Map();
function readUsers() { try { return JSON.parse(fs.readFileSync(USERS, 'utf8')); } catch { return {}; } }
function writeUsers(users) { fs.mkdirSync(path.dirname(USERS), { recursive: true }); fs.writeFileSync(USERS, JSON.stringify(users, null, 2)); }
function validMobile(value) { return /^\d{10}$/.test(String(value || '')); }
function sessionUser(req) {
  const cookie = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('ym_session='));
  return cookie ? sessions.get(cookie.slice('ym_session='.length)) : null;
}
function setSession(res, mobile) {
  const token = crypto.randomBytes(32).toString('hex'); sessions.set(token, mobile);
  res.setHeader('Set-Cookie', `ym_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
}
app.get('/api/auth/me', (req, res) => res.json({ authenticated: !!sessionUser(req) }));
app.post('/api/auth/register', (req, res) => {
  const mobile = String(req.body.mobile || '').replace(/\D/g, ''), password = String(req.body.password || '');
  if (!validMobile(mobile)) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
  const users = readUsers();
  if (users[mobile]) return res.status(409).json({ error: 'An account with this mobile number already exists. Please log in.' });
  const salt = crypto.randomBytes(16).toString('hex');
  users[mobile] = { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex'), createdAt: new Date().toISOString() };
  writeUsers(users); setSession(res, mobile); res.status(201).json({ ok: true });
});
app.post('/api/auth/login', (req, res) => {
  const mobile = String(req.body.mobile || '').replace(/\D/g, ''), password = String(req.body.password || '');
  if (!validMobile(mobile) || !password) return res.status(400).json({ error: 'Enter your mobile number and password.' });
  const user = readUsers()[mobile];
  if (!user) return res.status(401).json({ error: 'No account found for this number. Register to get started.' });
  const actual = crypto.scryptSync(password, user.salt, 64), expected = Buffer.from(user.hash, 'hex');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return res.status(401).json({ error: 'That mobile number and password do not match.' });
  setSession(res, mobile); res.json({ ok: true });
});
app.post('/api/auth/logout', (req, res) => {
  const cookie = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('ym_session='));
  if (cookie) sessions.delete(cookie.slice('ym_session='.length));
  res.setHeader('Set-Cookie', 'ym_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); res.json({ ok: true });
});

app.listen(process.env.PORT || 3000, () => console.log(`योजना मित्र running → http://localhost:${process.env.PORT || 3000}  (AI: ${GKEY ? 'Gemini ' + GMODEL : AKEY ? 'Claude' : 'off, rule-based'})`));


