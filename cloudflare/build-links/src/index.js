/**
 * Build links with their own preview text.
 *
 * A site link keeps the build after the `#`, which browsers never send, so every
 * one previews the same. A build link carries the same parameters after a `?`:
 * this Worker answers with preview tags for that build and sends the visitor on
 * to the site link. It reads the live site's data, so names follow game updates.
 *
 * Copy Link on the site also asks for a picture of the build (POST /picture). Only
 * that draws one, because the free plan draws few a day; any other link shows the
 * picture if it already exists and the site's general picture if not.
 */
import { attDisplayName, blankAtts, catalogRecord, resetAttsForWeapon } from '../../../sim/loadout.js';
import { createShareCodec } from '../../../sim/share-state.js';
// The site's data when this Worker was deployed.
import deployedFile from '../../../data/build-links.json';

const GENERIC = {
  title: 'BF6 Weapon Analyzer',
  description: 'Compare Battlefield 6 weapons and attachments: time to kill, damage, recoil and spread.',
};
const DATA_MAX_AGE_MS = 10 * 60 * 1000;
// The card has a layout for one build and for two.
const MAX_PICTURED_BUILDS = 2;
// A drawing not finished by then has failed.
const DRAW_LIMIT_MS = 30 * 1000;
// The free plan starts one drawing every 10 seconds.
const DRAW_RETRY_MS = 11 * 1000;
// How long a preview waits for a picture still being drawn.
const PICTURE_WAIT_MS = 8 * 1000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const generalPicture = site => `${site}assets/og-image.png`;

let cached = null;

const WEAPON_TABLES = ['WEAPON_ATTS', 'WEAPON_MAG', 'WEAPON_ERGO', 'WEAPON_ACCESSORY', 'WEAPON_AMMO'];

/** The site's data tables, with each weapon's own part parsed when first asked for. */
function siteTables({ catalogs, perWeapon }) {
  const parsed = {};
  const data = { ...catalogs };
  for (const table of WEAPON_TABLES) {
    data[table] = {};
    for (const id of Object.keys(perWeapon)) {
      Object.defineProperty(data[table], id, { get: () => (parsed[id] ??= JSON.parse(perWeapon[id]))[table] });
    }
  }
  return data;
}

function prepare(file, at) {
  const data = siteTables(file);
  const defaultAttsForWeapon = weapon => {
    const atts = blankAtts();
    resetAttsForWeapon(atts, weapon, data);
    return atts;
  };
  const codec = createShareCodec({ ...data, defaultAttsForWeapon });
  return { at, version: file.version, data, weapons: file.weapons, codec };
}

async function readSiteData(site) {
  if (cached && Date.now() - cached.at < DATA_MAX_AGE_MS) return cached;
  try {
    const reply = await fetch(`${site}data/build-links.json`, { signal: AbortSignal.timeout(3000) });
    if (!reply.ok) throw new Error(`Site data: ${reply.status}`);
    cached = prepare(await reply.json(), Date.now());
  } catch (error) {
    // Older names are better than none.
    if (!cached) throw error;
  }
  return cached;
}

function attachmentNames(weapon, atts, data) {
  const { rail } = atts;
  const picks = [
    ['sight', atts.sight], ['muzzle', atts.muzzle], ['barrel', atts.barrel], ['grip', atts.grip],
    rail ? [rail.type, rail.id] : ['laser', atts.laser],
    ['light', atts.light], ['ergo', atts.ergo], ['accessory', atts.accessory],
  ];
  const records = picks.filter(([, id]) => id && id !== 'none' && id !== 'iron')
    .map(([key, id]) => catalogRecord(data, key, id));
  if (atts.ammo !== 'standard') records.push(data.AMMO.find(ammo => ammo.id === atts.ammo));
  const names = records.filter(Boolean).map(record => attDisplayName(record, weapon.id).replace(/\*$/, ''));
  const mag = data.WEAPON_MAG[weapon.id]?.mags?.[atts.mag];
  if (mag) names.push(mag.name);
  return names.join(' · ');
}

/** The builds a link names, and the shortest link that names only them. */
function readBuilds(params, { weapons, codec }) {
  const state = { slots: Array.from({ length: 4 }, () => ({})), chart: {}, recoil: {} };
  codec.restoreFromHash(state, params, weapons);
  const slots = state.slots.filter(slot => slot.weapon);
  const plain = codec.encodeState({
    slots, comparing: slots.length > 1, slotCount: slots.length, chart: { mode: 'dmg' },
    recoil: { aim: 'ads', stance: 'stand', platform: 'pc', compensationLevel: 0 },
  });
  return { slots, plain };
}

function describe(slots, data) {
  if (!slots.length) return GENERIC;
  const line = ({ weapon, atts }) => attachmentNames(weapon, atts, data);
  return {
    title: slots.length > 1 ? slots.map(({ weapon }) => weapon.name).join(' vs ') : `${slots[0].weapon.name} build`,
    description: slots.length > 1
      ? slots.map(slot => `${slot.weapon.name}: ${line(slot)}`).join('\n')
      : line(slots[0]),
  };
}

/** Where the picture of these builds is kept, or null if they have no card. */
async function pictureName({ slots, plain }, { version }) {
  if (!slots.length || slots.length > MAX_PICTURED_BUILDS) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${version}|${plain}`));
  return `${[...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 32)}.png`;
}

/** 'ready', 'drawing' or null. A drawing in progress is an empty object that notes when it began. */
function pictureStatus(object) {
  if (!object) return null;
  const began = object.customMetadata?.drawingSince;
  if (!began) return 'ready';
  return Date.now() - Number(began) < DRAW_LIMIT_MS ? 'drawing' : null;
}

async function drawPicture(name, plain, env, site) {
  const shoot = () => env.BROWSER.quickAction('screenshot', {
    url: `${site}index.html?card=1#${plain}`,
    viewport: { width: 1200, height: 630 },
    waitForSelector: { selector: '.build-card', timeout: 10000 },
    // Drawing a card is not a visit to the site.
    rejectRequestPattern: ['/static\\.cloudflareinsights\\.com/'],
  });
  try {
    let reply = await shoot();
    if (reply.status === 429) {
      await sleep(DRAW_RETRY_MS);
      reply = await shoot();
    }
    if (!reply.ok) throw new Error(`${reply.status} ${(await reply.text()).slice(0, 200)}`);
    await env.PICTURES.put(name, await reply.arrayBuffer(), { httpMetadata: { contentType: 'image/png' } });
  } catch (error) {
    console.error('Picture not drawn:', error);
    await env.PICTURES.delete(name);
  }
}

/** POST /picture?<build>: Copy Link asking for the build's picture. */
async function requestPicture(request, url, env, ctx, site) {
  if (request.headers.get('Origin') !== new URL(site).origin) return new Response('Forbidden', { status: 403 });
  const siteData = await readSiteData(site);
  const builds = readBuilds(url.searchParams.toString(), siteData);
  const name = await pictureName(builds, siteData);
  if (name && !pictureStatus(await env.PICTURES.head(name))) {
    // A script could otherwise use up the day's drawings. The link still works, with the general picture.
    const { success } = await env.DRAW_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? '' });
    if (!success) return new Response('Too many pictures', { status: 429 });
    await env.PICTURES.put(name, '', { customMetadata: { drawingSince: String(Date.now()) } });
    ctx.waitUntil(drawPicture(name, builds.plain, env, site));
  }
  return new Response(null, { status: 202 });
}

/** GET /picture/<name>: the picture, waiting a little for one still being drawn. */
async function servePicture(name, env, site) {
  const giveUpAt = Date.now() + PICTURE_WAIT_MS;
  let status = pictureStatus(await env.PICTURES.head(name));
  while (status === 'drawing' && Date.now() < giveUpAt) {
    await sleep(500);
    status = pictureStatus(await env.PICTURES.head(name));
  }
  const picture = status === 'ready' ? await env.PICTURES.get(name) : null;
  if (!picture) {
    return new Response(null, { status: 302, headers: { Location: generalPicture(site), 'Cache-Control': 'no-store' } });
  }
  return new Response(picture.body, {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}

const escapeHtml = text => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

function page({ title, description, image }, shareUrl, target) {
  const [t, d, img, own, to] = [title, description, image, shareUrl, target].map(escapeHtml);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${t}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${d}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="BF6 Weapon Analyzer">
<meta property="og:url" content="${own}">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace(${JSON.stringify(target).replaceAll('<', '\\u003c')});</script>
<noscript><meta http-equiv="refresh" content="0;url=${to}"></noscript>
</head>
<body><a href="${to}">Open this build in the BF6 Weapon Analyzer</a></body>
</html>
`;
}

async function buildPage(url, env, site) {
  const params = url.searchParams.toString();
  // The link must open even when the preview cannot be written.
  const preview = { ...GENERIC, image: generalPicture(site) };
  try {
    const siteData = await readSiteData(site);
    const builds = readBuilds(params, siteData);
    Object.assign(preview, describe(builds.slots, siteData.data));
    const name = await pictureName(builds, siteData);
    if (name && pictureStatus(await env.PICTURES.head(name))) preview.image = `${url.origin}/picture/${name}`;
  } catch (error) {
    console.error('Preview fell back to the general text or picture:', error);
  }
  return new Response(page(preview, url.href, params ? `${site}#${params}` : site), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

// The first use of this code is its slowest, and the free plan allows a request only
// 10 ms of processing. Start-up has its own allowance, so preview one comparison here.
// `cached` stays out of date (at: 0), so the first request still reads the live data.
cached = prepare(deployedFile, 0);
const [first, second] = [cached.weapons[0], cached.weapons.at(-1)];
const warmUp = readBuilds(`w=${first.id}&a=S9M15B7G49L3A15&cmp=1&w2=${second.id}`, cached);
page({ ...describe(warmUp.slots, cached.data), image: '' }, '', '');

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const site = env.SITE_URL;
    if (request.method === 'POST' && url.pathname === '/picture') return requestPicture(request, url, env, ctx, site);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const picture = url.pathname.match(/^\/picture\/([0-9a-f]{32}\.png)$/);
    if (picture) return servePicture(picture[1], env, site);
    if (url.pathname !== '/') return new Response('Not found', { status: 404 });
    return buildPage(url, env, site);
  },
};
