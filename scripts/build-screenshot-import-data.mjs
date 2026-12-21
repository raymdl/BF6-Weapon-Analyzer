// Builds vendor/screenshot-import/import-data.json, the screenshot reader's lookup data, from the site's own data:
// weapons (id, name, rpm, mag), each weapon's attachment choices (slot, id, points) as the loadout sidebar offers them,
// iron-sight costs, and the sidebar's display names. Iron sights stay out of the choices: the
// reader takes them by cost where no optic shares it, and the icon script adds their icons itself.
// Also each choice's tile label (the short name an in-game tile shows on hover, "CRYO", "20 FAST"), from the research
// repo's latest attachment mapping and description files (--research <folder>, default the sibling checkout).
// Also each weapon's rails and the slots on them (mounts), for the reader's empty-slot labels.
// Usage: node scripts/build-screenshot-import-data.mjs [--check]   (run before scripts/build-screenshot-import-icons.py)
// frosty-check-all.py runs both. --check writes nothing and exits 1 when the committed file differs; the sight labels
// are the icon script's and are left to its own --check.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as L from '../sim/loadout.js';

const root = new URL('../', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const W = read('data/weapons.json'), A = read('data/attachments.json'), AM = read('data/ammo.json');
const site = { ...A, ...AM };
const SLOTS = ['muzzle', 'barrel', 'grip', 'laser', 'light', 'ammo', 'mag', 'ergo', 'sight', 'accessory'];  // accessory: the Optic Accessory
const isIron = a => a.id === 'iron' || a.category === 'iron';

// points as the sidebar shows them (ui/loadout.js renderAttachmentSection)
function points(w, slot, a) {
  if (slot === 'sight') return A.WEAPON_ATTS[w.id]?.sightPoints?.[a.id] ?? L.getAttPts(a, w);
  if (slot === 'ammo') return AM.WEAPON_AMMO?.[w.id]?.ammo?.[a.id] ?? 0;
  return L.getAttPts(a, w);
}

// tile labels: site choice -> its AD_* asset (mapping uiLink) -> that asset's label
const at = process.argv.indexOf('--research');
const research = at > 0 ? process.argv[at + 1] : fileURLToPath(new URL('../BF6 Frosty Research/', root));
const latest = prefix => { const dir = research.replace(/[\/]?$/, '/') + 'reference-data/provenance/';
  const f = readdirSync(dir).filter(n => n.startsWith(prefix) && n.endsWith('.json')).sort().at(-1);
  if (!f) throw new Error(`no ${prefix}*.json in ${dir}`); console.log(`labels from ${f}`); return [f.slice(prefix.length, -5), JSON.parse(readFileSync(dir + f, 'utf8'))]; };
const [dDate, desc] = latest('frosty-attachment-descriptions-'), [mDate, mapping] = latest('frosty-site-attachment-mapping-');
// a half-updated research checkout: the two files must come from the same build
if (dDate !== mDate) console.warn(`WARNING: descriptions ${dDate} and mapping ${mDate} differ: check both are from the current build`);
const adLabel = new Map(desc.attachments.filter(a => a.label?.text).map(a => [a.asset.toLowerCase(), a.label.text]));
const labelOf = new Map();
for (const c of mapping.choices) {
  const texts = new Set(c.sources.flatMap(s => s.uiLink?.assets ?? []).map(a => adLabel.get(a.toLowerCase())).filter(Boolean));
  if (texts.size === 1) labelOf.set(`${c.weapon}|${c.slot}|${c.attachment}`, [...texts][0]);  // two labels: leave it out
}

// mounts: each physical rail the weapon has and the slots on it ({ bottom: ['grip'], right: ['laser', 'light'] }),
// from the compatibility generator's slots. The game labels an empty rail by it (UNDERBARREL, RIGHT ACCESSORY), and
// the reader sets those slots to None. A weapon offering a grip, laser or light with no rail recorded stops the build.
const out = { weapons: [], choices: {}, iron: {}, names: {}, labels: {}, mounts: {} };
for (const w of W) {
  out.weapons.push({ id: w.id, name: w.name, rpm: w.rpm, mag: w.mag });
  const rail = A.WEAPON_ATTS[w.id]?.slots?.rail?.accepts ?? [];
  const choices = [];
  for (const slot of SLOTS) {
    const list = rail.includes(slot)
      ? L.availableAttachments(w, 'rail', site).filter(a => a.type === slot)
      : L.availableAttachments(w, slot, site);
    for (const a of list) {
      if (a.id === 'none') continue;
      const pts = points(w, slot, a);
      out.names[`${w.id}|${slot}|${a.id}`] = L.attDisplayName(a, w.id);
      const lb = labelOf.get(`${w.id}|${slot}|${a.id}`); if (lb) out.labels[`${w.id}|${slot}|${a.id}`] = lb;
      if (slot === 'sight' && a.id === 'iron') out.iron[w.id] = pts;
      if (slot === 'sight' && isIron(a)) continue;
      choices.push([slot, a.id, pts]);
    }
  }
  out.choices[w.id] = choices;
  const mounts = {};
  for (const [key, def] of Object.entries(A.WEAPON_ATTS[w.id]?.slots ?? {})) {
    const offered = def.accepts.filter(t => choices.some(([sl]) => sl === t));
    if (!offered.length) continue;
    if (!def.mount) throw new Error(`${w.id}: slot ${key} offers ${offered.join('/')} but has no mount (rerun scripts/frosty-attachment-compatibility.py)`);
    (mounts[def.mount] ??= []).push(...offered);
  }
  out.mounts[w.id] = mounts;
}

const file = fileURLToPath(new URL('vendor/screenshot-import/import-data.json', root));
if (process.argv.includes('--check')) {
  const kept = JSON.parse(readFileSync(file, 'utf8'));
  kept.labels = Object.fromEntries(Object.entries(kept.labels).filter(([k]) => k.split('|')[1] !== 'sight'));
  // compared without order: the file follows the sidebar's order as it was when written, and the reader looks up by key
  const plain = v => Array.isArray(v) ? v.map(plain).map(x => JSON.stringify(x)).sort()
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, plain(v[k])])) : v;
  const stale = Object.keys(out).filter(k => JSON.stringify(plain(out[k])) !== JSON.stringify(plain(kept[k])));
  console.log(stale.length ? `import-data.json is older than the site data: ${stale.join(', ')} differ` : 'import-data.json matches the site data');
  process.exit(stale.length ? 1 : 0);
}
writeFileSync(file, JSON.stringify(out));
console.log(`${out.weapons.length} weapons, ${Object.values(out.choices).reduce((n, c) => n + c.length, 0)} choices, ${Object.keys(out.labels).length} tile labels -> ${file}`);
console.log('sight labels: 0 until scripts/build-screenshot-import-icons.py runs (it adds them)');
