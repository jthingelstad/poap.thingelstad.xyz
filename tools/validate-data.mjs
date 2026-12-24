// The data contract (poap-archive DESIGN.md section 2): every reference
// resolves, counts match the export's own record, and artwork keys are unique.
// Runs in CI and as a Node test, with no network and no archive.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { mediaPrefixes } from './delivery-plan.mjs';

const readData = async (name) =>
  JSON.parse(await fs.readFile(`data/${name}.json`, 'utf8'));

// Links in the data go straight into href, so each must be a web address:
// anything else (javascript:, data:, a bare path) fails the contract. A field
// may be absent; it may not be some other kind of value.
const webUrl = /^https?:\/\//;
function assertWebUrl(value, label) {
  if (value === null || value === undefined) return;
  assert.ok(
    typeof value === 'string' && webUrl.test(value),
    `${label} is not an http(s) URL: ${JSON.stringify(value)}`,
  );
}

async function chapterUrls(dir = 'content/chapters') {
  const found = [];
  for (const name of (await fs.readdir(dir)).sort()) {
    if (!name.endsWith('.md')) continue;
    const text = await fs.readFile(`${dir}/${name}`, 'utf8');
    const front = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
    const url = front.match(/^url:\s*(.*)$/m)?.[1];
    if (url !== undefined)
      found.push([
        `${dir}/${name}`,
        url.trim().replace(/^(["'])(.*)\1$/, '$2'),
      ]);
  }
  return found;
}

// `read` and `chapters` are replaceable so a test can hand in broken data.
export async function validateData({
  read = readData,
  chapters = chapterUrls,
} = {}) {
  const [
    drops,
    tokens,
    people,
    mints,
    events,
    writing,
    series,
    layout,
    artwork,
    meta,
  ] = await Promise.all(
    [
      'drops',
      'tokens',
      'people',
      'mints',
      'events',
      'writing',
      'series',
      'layout',
      'artwork',
      'export',
    ].map(read),
  );
  const media = await read('media');
  const dropIds = new Set(drops.map((d) => d.id));
  const addresses = new Set(people.map((p) => p.address));
  assert.equal(drops.length, meta.counts.drops);
  assert.equal(tokens.length, meta.counts.tokens);
  assert.equal(people.length, meta.counts.people);
  assert.equal(mints.length, meta.counts.mints);
  assert.equal(events.length, meta.counts.events);
  assert.equal(writing.items.length, meta.counts.writing);
  assert.equal(writing.advice.length, meta.counts.advice);
  assert.ok(
    events.every((e) => e.kind !== 'moment'),
    'POAP Moments are left out of the time capsule',
  );
  assert.equal(artwork.length, meta.counts.artwork);
  assert.equal(dropIds.size, drops.length, 'drop ids are unique');
  assert.equal(addresses.size, people.length, 'addresses are unique');
  // An address is a path segment (/people/<address>/).
  for (const p of people) {
    assert.match(
      String(p.address),
      /^0x[0-9a-f]{40}$/,
      `person address ${JSON.stringify(p.address)}`,
    );
    assertWebUrl(p.avatar, `avatar for ${p.address}`);
  }
  for (const d of drops) {
    assertWebUrl(d.url, `url for drop ${d.id}`);
    for (const post of d.posts ?? [])
      assertWebUrl(post.url, `post url for drop ${d.id}`);
  }
  for (const t of tokens) {
    assertWebUrl(t.drop.url, `drop url for token ${t.id}`);
    assertWebUrl(t.post?.url, `post url for token ${t.id}`);
  }
  for (const e of events) assertWebUrl(e.url, `url for event ${e.date}`);
  for (const w of writing.items) assertWebUrl(w.url, `url for "${w.title}"`);
  for (const [file, url] of await chapters())
    assertWebUrl(url, `url in ${file}`);
  for (const d of drops) {
    assert.ok(
      d.series && series.some((s) => s.slug === d.series),
      `series for ${d.id}`,
    );
    assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/, `event date for ${d.id}`);
    assert.ok(d.artwork, `artwork for ${d.id}`);
  }
  const artworkKeys = new Set(artwork.map((a) => a.key));
  assert.equal(artworkKeys.size, artwork.length, 'artwork keys are unique');
  for (const a of artwork) {
    assert.ok(
      mediaPrefixes.some((prefix) => a.key.startsWith(prefix)),
      a.key,
    );
    assert.match(a.sha256, /^[a-f0-9]{64}$/);
  }
  for (const t of tokens) {
    assert.ok(
      t.drop.artwork && artworkKeys.has(t.drop.artwork),
      `artwork for token ${t.id}`,
    );
    assert.equal(t.own_drop, dropIds.has(t.drop.id));
  }
  for (const m of mints) {
    assert.ok(dropIds.has(m.drop), `mint drop ${m.drop}`);
    assert.ok(addresses.has(m.person), `mint person ${m.person}`);
  }
  for (const p of people)
    for (const h of p.drops)
      assert.ok(dropIds.has(h.id), `${p.address} holds ${h.id}`);
  for (const s of series)
    for (const id of s.drops) assert.ok(dropIds.has(id), `series ${s.slug}`);
  assert.equal(Object.keys(layout.drops).length, drops.length);
  assert.equal(Object.keys(layout.people).length, people.length);
  assert.ok(Array.isArray(media.rasterWidths) && media.rasterWidths.length);
  return {
    drops: drops.length,
    tokens: tokens.length,
    people: people.length,
    mints: mints.length,
  };
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split('/').at(-1))
)
  console.log('Data contract validated:', JSON.stringify(await validateData()));
