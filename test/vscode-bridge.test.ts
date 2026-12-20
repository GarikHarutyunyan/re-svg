import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createGalleryBridge } from '../extensions/vscode/webview/gallery-bridge';

test('webview bridge matches concurrent responses, errors and cancellation', async () => {
    const messages: Array<{ id: number; type: string; text?: string }> = [];
    const bridge = createGalleryBridge(message => { messages.push(message as typeof messages[number]); });
    const load = bridge.host.loadGallery();
    const copy = bridge.host.copyText('arrow-left');
    assert.deepEqual(messages.map(message => { return message.type; }), ['load', 'copy']);
    assert.equal(messages[1].text, 'arrow-left');
    bridge.receive(null);
    bridge.receive({ id: '0', result: {} });
    bridge.receive({ id: 999, result: {} });
    bridge.receive({ id: messages[1].id });
    await copy;
    const data = { font: 'test', state: { codepoints: {}, batches: {} }, copyMode: 'name' };
    bridge.receive({ id: messages[0].id, result: data });
    assert.deepEqual(await load, data);
    const failure = bridge.host.loadGallery();
    bridge.receive({ id: messages.at(-1)!.id, error: 'missing assets' });
    await assert.rejects(failure, /missing assets/);
    const abort = new AbortController();
    const cancelled = bridge.host.loadGallery(abort.signal);
    abort.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    const count = messages.length;
    await assert.rejects(bridge.host.loadGallery(abort.signal), { name: 'AbortError' });
    assert.equal(messages.length, count);
    bridge.receive({ id: messages.at(-1)!.id, result: data });
});

test('webview bridge reports timeouts and synchronous transport failures', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const bridge = createGalleryBridge(() => {});
    const request = bridge.host.loadGallery();
    t.mock.timers.tick(15000);
    await assert.rejects(request, /timed out/);
    const failed = createGalleryBridge(() => { throw new Error('transport closed'); });
    await assert.rejects(failed.host.copyText('check'), /transport closed/);
});
