import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadPreview, orderedIconIds } from '../src/gallery/GalleryApp/useGallery';
import { browserGalleryHost } from '../src/gallery/browser-host';

test('gallery loading skips absent fonts and discards superseded responses', async () => {
  const data = { font: 'icons', state: { codepoints: {}, batches: {} }, copyMode: 'name' as const };
  const host = { ...browserGalleryHost, loadGallery: async () => { return data; } };
  const controller = new AbortController();
  assert.deepEqual(await loadPreview(host, controller.signal), { data, face: undefined });
  const slow = loadPreview(host, controller.signal);
  controller.abort();
  await assert.rejects(slow, { name: 'AbortError' });
  const failed = { ...host, loadGallery: async () => { throw new Error('offline'); } };
  await assert.rejects(loadPreview(failed, new AbortController().signal), /offline/);
});

test('preview waits for the current font and rejects a cancelled font load', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'FontFace');
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, 'FontFace', original);
    } else {
      Reflect.deleteProperty(globalThis, 'FontFace');
    }
  });

  const controller = new AbortController();
  let cancel = false;
  class PreviewFont {
    constructor(readonly family: string, readonly source: string) {}

    async load() {
      if (cancel) {
        controller.abort();
      }

      return this;
    }
  }

  Object.defineProperty(globalThis, 'FontFace', { value: PreviewFont, configurable: true });
  const data = {
    font: 'project', fontUrl: '/api/fonts/abc.woff2', copyMode: 'name' as const,
    state: { codepoints: { check: 1 }, batches: { check: 1 } }
  };
  const host = { ...browserGalleryHost, loadGallery: async () => { return data; } };
  const preview = await loadPreview(host, controller.signal);
  assert.equal(preview.data.font, 'project');
  assert.deepEqual(preview.face, new PreviewFont('re-svg-abc', 'url("/api/fonts/abc.woff2")'));
  cancel = true;
  await assert.rejects(loadPreview(host, controller.signal), { name: 'AbortError' });
});

test('browser host sends config versions, upload data, and cancellation to the server', async t => {
  const calls: Array<{ path: string; options?: RequestInit }> = [];
  const file = { path: 'custom.json', contents: '{}', version: 'original' };
  t.mock.method(globalThis, 'fetch', async (path: string, options?: RequestInit) => {
    calls.push({ path, options });
    return new Response(JSON.stringify(path === '/api/config' ? file : { rows: [], imported: true }));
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
  assert.equal((await browserGalleryHost.importIcons(uploads, 'version')).imported, true);
  assert.equal(new Headers(calls[3].options?.headers).get('If-Match'), 'version');
  assert.equal(calls[3].path, '/api/import');
  await browserGalleryHost.loadGallery(abort.signal);
  assert.equal(calls[4].path, '/api/gallery');
  assert.equal(calls[4].options?.signal, abort.signal);
});

test('browser host reports server conflicts while retaining row validation responses', async t => {
  t.mock.method(globalThis, 'fetch', async () => { return new Response(JSON.stringify({ error: 'Config changed on disk' }), { status: 409 }); });
  await assert.rejects(browserGalleryHost.saveConfig('{}', 'stale'), /Config changed on disk/);
  t.mock.method(globalThis, 'fetch', async () => { return new Response(JSON.stringify({ rows: [{ error: 'Duplicate name' }] }), { status: 409 }); });
  assert.deepEqual(await browserGalleryHost.importIcons([], 'stale'), { rows: [{ error: 'Duplicate name' }] });
});

test('gallery orders active IDs by newest batch then name and ignores removed icons', () => {
  const state = {
    codepoints: { star: 4, check: 3, bolt: 2, arrow: 1 },
    batches: { removed: 3, check: 2, bolt: 2, star: 1 }
  };
  assert.deepEqual(orderedIconIds(state), ['bolt', 'check', 'star', 'arrow']);
  assert.deepEqual(orderedIconIds({ codepoints: {}, batches: {} }), []);
});

test('browser copies configured JSX and reports the value only after a successful write', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, 'navigator', original);
    } else {
      Reflect.deleteProperty(globalThis, 'navigator');
    }
  });

  const written: string[] = [];
  const clipboard = { writeText: async (text: string) => { written.push(text); } };
  Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true });
  const data = {
    font: 'test', state: { codepoints: { check: 1 }, batches: {} },
    copyMode: 'component' as const, componentName: 'AppIcon', iconNamesById: { check: 'Check' }
  };
  const expected = '<AppIcon iconName={IconName.Check} />';
  assert.equal(await browserGalleryHost.copyIcon('check', data), expected);
  await assert.rejects(browserGalleryHost.copyIcon('removed', data), /Unknown icon/);
  assert.deepEqual(written, [expected]);
  clipboard.writeText = async () => { throw new Error('denied'); };
  await assert.rejects(browserGalleryHost.copyIcon('check', data), /denied/);
});
