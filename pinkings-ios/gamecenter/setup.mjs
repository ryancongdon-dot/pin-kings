// Sets up Game Center for Pin Kings in App Store Connect, so nobody has to type
// 35 awards into web forms. It reads the award list from the game
// (games/bowling/achievements.js) and the badge pictures from ./badges, then:
//
//   1. turns Game Center on for the app, if it is not on yet
//   2. creates every award that App Store Connect does not have yet
//   3. gives each one its English title, its two descriptions and its badge
//
// It is safe to run again: anything that already exists is left alone, apart
// from fixing a reference name, points or wording that no longer match the game.
// It never deletes anything and never submits anything for review.
//
//   node setup.mjs            show what would change, change nothing
//   node setup.mjs --apply    make the changes
//
// Needs Node 24 and these in the environment (the same values the upload uses):
//   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, IOS_BUNDLE_ID
import { createSign } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const Ach = createRequire(import.meta.url)(join(here, '..', '..', 'games', 'bowling', 'achievements.js'));
const APPLY = process.argv.includes('--apply');
const BASE = process.env.ASC_BASE_URL || 'https://api.appstoreconnect.apple.com';
const LOCALE = 'en-US';
const env = (k) => { const v = process.env[k]; if (!v) { console.error('Missing ' + k); process.exit(2); } return v; };
const KEY_ID = env('ASC_KEY_ID'), ISSUER = env('ASC_ISSUER_ID'), P8 = env('ASC_KEY_P8'), BUNDLE = env('IOS_BUNDLE_ID');

// ---- App Store Connect API: a signed token, good for a few minutes ----
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
let token = '', tokenAt = 0;
function auth() {
  const now = Math.floor(Date.now() / 1000);
  if (token && now - tokenAt < 600) return token;
  const head = b64({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' });
  const body = b64({ iss: ISSUER, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  const sig = createSign('SHA256').update(head + '.' + body).sign({ key: P8, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  tokenAt = now; token = head + '.' + body + '.' + sig;
  return token;
}
class ApiError extends Error { constructor(status, text, what) { super(what + ' -> HTTP ' + status + '\n' + text); this.status = status; } }
async function api(method, path, body) {
  const url = path.startsWith('http') ? path : BASE + path;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { method, headers: { Authorization: 'Bearer ' + auth(), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < 5) { await new Promise((r) => setTimeout(r, attempt * 3000)); continue; }
    if (!res.ok) throw new ApiError(res.status, text.slice(0, 1500), method + ' ' + path);
    return text ? JSON.parse(text) : null;
  }
}
const get = (p) => api('GET', p);
// a GET that answers null where App Store Connect says "there is none"
const maybe = async (p) => { try { const r = await get(p); return r && r.data ? r : null; } catch (e) { if (e.status === 404) return null; throw e; } };
async function all(path) {
  const out = [];
  for (let next = path; next;) { const r = await get(next); out.push(...(r.data || [])); next = r.links && r.links.next; }
  return out;
}
const rel = (type, id) => ({ data: { type, id } });

let changes = 0;
const log = (s) => console.log(s);
const would = (s) => { changes++; log((APPLY ? '  did: ' : '  would: ') + s); };

// ---- the app, and Game Center on it ----
const apps = await get('/v1/apps?filter[bundleId]=' + encodeURIComponent(BUNDLE) + '&fields[apps]=name,bundleId');
const app = (apps.data || []).find((a) => a.attributes.bundleId === BUNDLE);
if (!app) { console.error('No app with that bundle ID in App Store Connect.'); process.exit(1); }
log('App: ' + app.attributes.name);

let detail = await maybe('/v1/apps/' + app.id + '/gameCenterDetail');
if (!detail) {
  would('turn Game Center on for the app');
  if (APPLY) detail = await api('POST', '/v1/gameCenterDetails', { data: { type: 'gameCenterDetails', relationships: { app: rel('apps', app.id) } } });
} else log('Game Center is already on for the app.');
const detailId = detail && detail.data.id;

// ---- the awards ----
const have = {};
if (detailId) for (const a of await all('/v1/gameCenterDetails/' + detailId + '/gameCenterAchievementsV2?limit=200')) have[a.attributes.vendorIdentifier] = a;
log(Object.keys(have).length + ' awards in App Store Connect now, ' + Ach.LIST.length + ' in the game.');

async function createAward(attributes) {
  const data = { type: 'gameCenterAchievements', attributes, relationships: { gameCenterDetail: rel('gameCenterDetails', detailId), versions: { data: [{ type: 'gameCenterAchievementVersions', id: '${v1}' }] } } };
  try {
    return (await api('POST', '/v2/gameCenterAchievements', { data, included: [{ type: 'gameCenterAchievementVersions', id: '${v1}' }] })).data;
  } catch (e) {
    if (e.status !== 409 && e.status !== 422 && e.status !== 400) throw e;
    // some accounts want the award first and its first version after
    log('  (creating the award and its version in two steps: ' + e.message.split('\n')[0] + ')');
    data.relationships.versions.data = [];
    const made = (await api('POST', '/v2/gameCenterAchievements', { data })).data;
    await api('POST', '/v2/gameCenterAchievementVersions', { data: { type: 'gameCenterAchievementVersions', relationships: { achievement: rel('gameCenterAchievements', made.id) } } });
    return made;
  }
}
async function uploadBadge(file, locId, name) {
  const bytes = readFileSync(file);
  const img = (await api('POST', '/v2/gameCenterAchievementImages', { data: { type: 'gameCenterAchievementImages', attributes: { fileName: name + '.png', fileSize: bytes.length }, relationships: { localization: rel('gameCenterAchievementLocalizations', locId) } } })).data;
  for (const op of img.attributes.uploadOperations || []) {
    const headers = {}; (op.requestHeaders || []).forEach((h) => { headers[h.name] = h.value; });
    const res = await fetch(op.url, { method: op.method, headers, body: bytes.subarray(op.offset, op.offset + op.length) });
    if (!res.ok) throw new Error('Badge upload for ' + name + ' failed: HTTP ' + res.status);
  }
  await api('PATCH', '/v2/gameCenterAchievementImages/' + img.id, { data: { type: 'gameCenterAchievementImages', id: img.id, attributes: { uploaded: true } } });
}

let n = 0;
for (const a of Ach.LIST) {
  const vendorIdentifier = Ach.PREFIX + a.id;
  const want = { referenceName: a.name, points: a.pts, showBeforeEarned: !a.secret, repeatable: false };
  const text = { name: a.name, beforeEarnedDescription: a.todo, afterEarnedDescription: a.did };
  const badge = join(here, 'badges', a.id + '.png');
  if (!existsSync(badge)) { console.error('No badge picture for ' + a.id + '. Run make-badges.mjs.'); process.exit(1); }
  log('[' + (++n) + '/' + Ach.LIST.length + '] ' + a.name + '  (' + vendorIdentifier + ', ' + a.pts + ' points)');

  let award = have[vendorIdentifier];
  if (!award) {
    would('create the award');
    if (!APPLY) { would('add its ' + LOCALE + ' wording and badge'); continue; }
    award = await createAward(Object.assign({ vendorIdentifier }, want));
  } else {
    const diff = Object.keys(want).filter((k) => award.attributes[k] !== want[k]);
    if (diff.length) {
      would('update ' + diff.join(', '));
      if (APPLY) await api('PATCH', '/v2/gameCenterAchievements/' + award.id, { data: { type: 'gameCenterAchievements', id: award.id, attributes: Object.fromEntries(diff.map((k) => [k, want[k]])) } });
    }
  }

  // wording and badge hang off the award's newest version
  const versions = await all('/v2/gameCenterAchievements/' + award.id + '/versions?limit=50');
  versions.sort((x, y) => (y.attributes.version || 0) - (x.attributes.version || 0));
  let version = versions[0];
  if (!version) {
    would('add its first version');
    if (!APPLY) continue;
    version = (await api('POST', '/v2/gameCenterAchievementVersions', { data: { type: 'gameCenterAchievementVersions', relationships: { achievement: rel('gameCenterAchievements', award.id) } } })).data;
  }
  const locs = await all('/v2/gameCenterAchievementVersions/' + version.id + '/localizations?limit=50');
  let loc = locs.find((l) => l.attributes.locale === LOCALE);
  if (!loc) {
    would('add its ' + LOCALE + ' wording');
    if (!APPLY) { would('add its badge'); continue; }
    loc = (await api('POST', '/v2/gameCenterAchievementLocalizations', { data: { type: 'gameCenterAchievementLocalizations', attributes: Object.assign({ locale: LOCALE }, text), relationships: { version: rel('gameCenterAchievementVersions', version.id) } } })).data;
  } else {
    const diff = Object.keys(text).filter((k) => loc.attributes[k] !== text[k]);
    if (diff.length) {
      would('update ' + diff.join(', '));
      if (APPLY) await api('PATCH', '/v2/gameCenterAchievementLocalizations/' + loc.id, { data: { type: 'gameCenterAchievementLocalizations', id: loc.id, attributes: Object.fromEntries(diff.map((k) => [k, text[k]])) } });
    }
  }
  if (!(await maybe('/v2/gameCenterAchievementLocalizations/' + loc.id + '/image'))) {
    would('add its badge');
    if (APPLY) await uploadBadge(badge, loc.id, a.id);
  }
}

const extra = Object.keys(have).filter((id) => !Ach.LIST.some((a) => Ach.PREFIX + a.id === id));
if (extra.length) log('In App Store Connect but not in the game (left alone): ' + extra.join(', '));
log(changes ? (APPLY ? 'Done: ' + changes + ' changes made.' : changes + ' changes to make. Run again with --apply to make them.') : 'Everything is already set up. Nothing to change.');
