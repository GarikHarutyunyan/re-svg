import assert from 'node:assert/strict';
import { test } from 'node:test';

import { browserGalleryHost } from '../src/gallery/browser-host';

test('browser host sends config versions, upload data, and cancellation to the server', async t => {
  const calls: Array<{ path: string; options?: RequestInit }> = [];
  const file = { path: 'custom.json', contents: '{}', version: 'original' };
  t.mock.method(globalThis, 'fetch', async (path: string, options?: RequestInit) => {
    calls.push({ path, options });
    return new Response(JSON.stringify(path === '/api/config' ? file : { rows: [], revision: 'next' }));
  });
  const abort = new AbortController();
  assert.deepEqual(await browserGalleryHost.loadConfig(abort.signal), file);
  assert.equal(calls[0].options?.signal, abort.signal);
  await browserGalleryHost.saveConfig('{ }', 'original');
  assert.deepEqual(JSON.parse(String(calls[1].options?.body)), { contents: '{ }', version: 'original' });
  const uploads = [{ name: 'check', original: 'check.svg', svg: '<svg/>' }];
  await browserGalleryHost.reviewUploads(uploads, abort.signal);
  assert.equal(calls[2].options?.signal, abort.signal);
  assert.deepEqual(JSON.parse(String(calls[2].options?.body)), uploads);
  assert.equal((await browserGalleryHost.importIcons(uploads)).revision, 'next');
  assert.equal(calls[3].path, '/api/import');
});

test('browser host reports server conflicts while retaining row validation responses', async t => {
  t.mock.method(globalThis, 'fetch', async () => { return new Response(JSON.stringify({ error: 'Config changed on disk' }), { status: 409 }); });
  await assert.rejects(browserGalleryHost.saveConfig('{}', 'stale'), /Config changed on disk/);
  t.mock.method(globalThis, 'fetch', async () => { return new Response(JSON.stringify({ rows: [{ error: 'Duplicate name' }] }), { status: 409 }); });
  assert.deepEqual(await browserGalleryHost.importIcons([]), { rows: [{ error: 'Duplicate name' }] });
});
