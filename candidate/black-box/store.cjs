#!/usr/bin/env node
// Tiny persistent store for the handover. Data lives in handover.json (on disk).
// Usage: node candidate/black-box/store.cjs <summary|facts|outdated|check|actions|find <text>|add-note "<text>"|render>
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'handover.json');
const load = () => JSON.parse(fs.readFileSync(FILE, 'utf8'));
const save = (d) => { d.meta.updated = new Date().toISOString().slice(0, 10); fs.writeFileSync(FILE, JSON.stringify(d, null, 2)); };

function render(d) {
  const L = [`# ${d.meta.title}`, '', `_Updated ${d.meta.updated}. ${d.meta.trustRule}_`, '', '## Verified facts'];
  d.verifiedFacts.forEach((f) => L.push(`- **${f.id}** ${f.fact} _(evidence: ${f.evidence})_`));
  L.push('', '## Outdated / false claims (do NOT repeat)');
  d.outdatedOrFalse.forEach((x) => L.push(`- **${x.id} [${x.status}]** "${x.claim}" (${x.source}). **Truth:** ${x.truth} _(verified by: ${x.verifiedBy})_`));
  L.push('', '## Needs a source check');
  d.needsSourceCheck.forEach((n) => L.push(`- **${n.id}** ${n.claim} Why: ${n.why} Run: \`${n.command}\``));
  L.push('', '## What changed in the workcell');
  d.workcellChanges.forEach((c) => L.push(`- ${c}`));
  L.push('', '## Key files');
  d.keyFiles.forEach((k) => L.push(`- \`${k.path}\`: ${k.why}`));
  L.push('', '## Next actions');
  d.nextActions.forEach((a, i) => L.push(`${i + 1}. ${a}`));
  if (d.notes.length) { L.push('', '## Added notes'); d.notes.forEach((n) => L.push(`- ${n.date}: ${n.text}`)); }
  return L.join('\n') + '\n';
}

const [cmd, ...rest] = process.argv.slice(2);
const d = load();
switch (cmd) {
  case 'facts': d.verifiedFacts.forEach((f) => console.log(`${f.id}: ${f.fact}\n    evidence: ${f.evidence}`)); break;
  case 'outdated': d.outdatedOrFalse.forEach((x) => console.log(`${x.id} [${x.status}] "${x.claim}"\n    truth: ${x.truth}\n    source: ${x.source}`)); break;
  case 'check': d.needsSourceCheck.forEach((n) => console.log(`${n.id}: ${n.claim}\n    run: ${n.command}`)); break;
  case 'actions': d.nextActions.forEach((a, i) => console.log(`${i + 1}. ${a}`)); break;
  case 'find': {
    const q = rest.join(' ').toLowerCase();
    const hits = JSON.stringify(d).toLowerCase().includes(q) ? [...d.verifiedFacts, ...d.outdatedOrFalse, ...d.needsSourceCheck].filter((x) => JSON.stringify(x).toLowerCase().includes(q)) : [];
    console.log(hits.length ? JSON.stringify(hits, null, 2) : 'no match');
    break;
  }
  case 'add-note': d.notes.push({ date: new Date().toISOString().slice(0, 10), text: rest.join(' ') }); save(d); fs.writeFileSync(path.join(__dirname, 'handover.md'), render(load())); console.log('saved'); break;
  case 'render': fs.writeFileSync(path.join(__dirname, 'handover.md'), render(d)); console.log('handover.md written'); break;
  default: console.log(render(d));
}