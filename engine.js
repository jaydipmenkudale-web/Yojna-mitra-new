// Declarative eligibility engine: true = met, false = failed, null = unknown
const schemes = require('./schemes.json');
const ev = (r, P) => {
  if (r.any) { const x = r.any.map(a => ev(a, P)); return x.includes(true) ? true : x.every(v => v === false) ? false : null; }
  const v = P[r.f]; if (v === undefined || v === null) return null;
  switch (r.op) {
    case 'eq': return v === r.v; case 'lte': return v <= r.v; case 'gte': return v >= r.v;
    case 'between': return v >= r.v[0] && v <= r.v[1]; case 'in': return r.v.includes(v);
  } return null;
};
const ORDER = { yes: 0, maybe: 1, no: 2 };
function evaluate(P) {
  return schemes.map(s => {
    const reasons = s.rules.map(r => ({ label: r.label, ok: ev(r, P) }));
    const status = reasons.some(r => r.ok === false) ? 'no' : reasons.some(r => r.ok === null) ? 'maybe' : 'yes';
    const score = Math.round(reasons.filter(r => r.ok === true).length / reasons.length * 100);
    return { id: s.id, name: s.name, en: s.en, benefit: s.benefit, docs: s.docs, sources: s.sources || [], checklistNote: s.checklistNote || null, status, score, reasons };
  }).sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.score - a.score);
}
// Whitelist of profile fields and their types (used to sanitise any client/LLM input)
const FIELDS = { age: 'number', land: 'number', income: 'number', female: 'boolean', farmer: 'boolean', widow: 'boolean', kutcha: 'boolean', noLpg: 'boolean', taxpayer: 'boolean', ration: 'string' };
const RATION = ['पिवळे', 'केशरी', 'पांढरे', 'नाही'];
function sanitize(o = {}) {
  const out = {};
  for (const k in FIELDS) {
    const v = o[k];
    if (typeof v === FIELDS[k] && !(typeof v === 'number' && !Number.isFinite(v))) out[k] = v;
  }
  if (out.ration && !RATION.includes(out.ration)) delete out.ration;
  if (out.age !== undefined && (out.age < 0 || out.age > 120)) delete out.age;
  return out;
}
module.exports = { schemes, evaluate, sanitize };

