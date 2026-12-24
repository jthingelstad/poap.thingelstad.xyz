import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { validateData } from '../tools/validate-data.mjs';

const read = async (name) =>
  JSON.parse(await fs.readFile(`data/${name}.json`, 'utf8'));
// The real data with one file changed by `edit`.
const withEdit = (file, edit) => async (name) => {
  const data = await read(name);
  if (name === file) edit(data);
  return data;
};

test('the data contract is complete and consistent', async () => {
  await validateData();
});

test('a link that is not http(s) fails the contract', async () => {
  for (const [file, edit] of [
    ['drops', (d) => (d.find((x) => x.url).url = 'javascript:alert(1)')],
    ['drops', (d) => (d.find((x) => x.posts?.length).posts[0].url = '/x')],
    ['tokens', (t) => (t.find((x) => x.post).post.url = 'data:text/html,x')],
    ['writing', (w) => (w.items[0].url = ' https://example.com/')],
    ['events', (e) => (e.find((x) => x.url).url = 7)],
  ])
    await assert.rejects(
      validateData({ read: withEdit(file, edit) }),
      /is not an http\(s\) URL/,
      file,
    );
  await assert.rejects(
    validateData({
      chapters: async () => [['content/chapters/x.md', 'javascript:void 0']],
    }),
    /url in content\/chapters\/x\.md is not an http/,
  );
});

test('an address that is not a lowercase 0x address fails the contract', async () => {
  for (const address of [
    '0x111ACCEBF9D70D9C06DE2D38F9392522E82ECF29',
    '../drops/1',
    '0x111accebf9d70d9c06de2d38f9392522e82ecf2',
  ])
    await assert.rejects(
      validateData({
        read: withEdit('people', (p) => (p[0].address = address)),
      }),
      /person address/,
      address,
    );
});
