import assert from 'node:assert/strict';
import { test } from 'node:test';

import { copyIcon } from '../extensions/vscode/src/copy-icon';
import { createCopyFeedback } from '../src/gallery/GalleryApp/useGallery';
import { createGalleryBridge } from '../extensions/vscode/webview/gallery-bridge';

const data = {
    revision: 1, font: 'test', state: { codepoints: { 'arrow-left': 0xf101 }, batches: {} },
    copyMode: 'constant' as const, iconNamesById: { 'arrow-left': 'ArrowLeft' }
};

test('webview bridge matches concurrent responses, errors and cancellation', async () => {
    const messages: Array<{ id: string; type: string; iconId?: string }> = [];
    const bridge = createGalleryBridge(message => { messages.push(message as typeof messages[number]); });
    const load = bridge.host.loadGallery();
    const copy = bridge.host.copyIcon('arrow-left', data);
    assert.deepEqual(messages.map(message => { return message.type; }), ['snapshot', 'copy']);
    assert.deepEqual(messages[1], { type: 'copy', id: messages[1].id, revision: 1, iconId: 'arrow-left' });
    bridge.receive(null);
    bridge.receive({ id: '0', result: {} });
    bridge.receive({ id: 999, result: {} });
    bridge.receive({ id: messages[1].id, result: 'IconName.ArrowLeft' });
    assert.equal(await copy, 'IconName.ArrowLeft');
    bridge.receive({ id: messages[0].id, result: data });
    assert.deepEqual(await load, data);
    const unconfirmed = bridge.host.copyIcon('arrow-left', data);
    bridge.receive({ id: messages.at(-1)!.id });
    await assert.rejects(unconfirmed, /Missing clipboard confirmation/);
    const failure = bridge.host.loadGallery();
    assert.equal(messages.at(-1)!.type, 'load');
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

const createCopyBridge = (writeText: (text: string) => Promise<void>) => {
    const snapshot = { ...data, revision: 2, copyMode: 'name' as const };
    const bridge = createGalleryBridge(message => {
        const request = message as Record<string, unknown>;
        const { id } = request;
        copyIcon(snapshot, request, { writeText }).then(
            result => { bridge.receive({ id, result }); },
            error => { bridge.receive({ id, error: error.message }); }
        );
    });
    const messages: string[] = [];
    const feedback = createCopyFeedback(message => { messages.push(message); });

    return { host: bridge.host, snapshot, messages, feedback };
};

test('only the current preview can write to the clipboard', async () => {
    const written: string[] = [];
    const { host, snapshot, messages, feedback } = createCopyBridge(async text => { written.push(text); });

    // The previous preview stays visible until decoding succeeds, including after failure.
    await feedback.copy(host, 'arrow-left', data);
    assert.deepEqual(messages, ['The gallery changed. Refresh before copying.']);
    assert.deepEqual(written, []);

    await feedback.copy(host, 'arrow-left', snapshot);
    assert.deepEqual(written, ['arrow-left']);
    assert.equal(messages.at(-1), 'Copied arrow-left');
});

test('invalid icons and denied clipboard writes stay generic even if the wording matches', async () => {
    const { host, snapshot, messages, feedback } = createCopyBridge(async () => {
        throw new Error('The gallery changed. Refresh before copying.');
    });
    await feedback.copy(host, 'removed', snapshot);
    await feedback.copy(host, 'arrow-left', snapshot);
    assert.deepEqual(messages, ['Could not copy removed', 'Could not copy arrow-left']);
});

test('refresh preserves unrelated upload feedback', () => {
    const messages: string[] = [];
    const feedback = createCopyFeedback(message => { messages.push(message); });
    feedback.setFeedback('Upload failed');
    feedback.reset();
    assert.deepEqual(messages, ['Upload failed']);
});

test('a refresh or newer copy supersedes delayed clipboard feedback', async () => {
    const ids: string[] = [];
    const bridge = createGalleryBridge(request => { ids.push((request as { id: string }).id); });
    const messages: string[] = [];
    const feedback = createCopyFeedback(message => { messages.push(message); });
    const copy = () => { return feedback.copy(bridge.host, 'arrow-left', data); };
    const stale = { code: 'stale-copy' };

    const first = copy();
    bridge.receive({ id: ids[0], result: stale });
    await first;
    const pending = copy();
    feedback.reset();
    bridge.receive({ id: ids[1], result: stale });
    await pending;

    const older = copy();
    const latest = copy();
    bridge.receive({ id: ids[3], result: 'arrow-left' });
    await latest;
    bridge.receive({ id: ids[2], result: stale });
    await older;
    assert.deepEqual(messages, ['The gallery changed. Refresh before copying.', '', 'Copied arrow-left']);
});

test('a recreated webview ignores late responses from the previous bridge', async () => {
    const ids: string[] = [];
    const post = (message: unknown) => { ids.push((message as { id: string }).id); };
    const previous = createGalleryBridge(post);
    const first = previous.host.loadGallery();
    const current = createGalleryBridge(post);
    const second = current.host.loadGallery();

    current.receive({ id: ids[0], error: 'superseded' });
    current.receive({ id: ids[1], result: data });
    previous.receive({ id: ids[0], result: data });
    assert.deepEqual(await Promise.all([first, second]), [data, data]);
});

test('webview bridge reports timeouts and synchronous transport failures', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const bridge = createGalleryBridge(() => {});
    const request = bridge.host.loadGallery();
    t.mock.timers.tick(15000);
    await assert.rejects(request, /timed out/);
    const failed = createGalleryBridge(() => { throw new Error('transport closed'); });
    await assert.rejects(failed.host.copyIcon('arrow-left', data), /transport closed/);
});

test('repeated component copies confirm the icon ID separately from the clipboard text', async () => {
    const written: string[] = [];
    const confirmations: string[] = [];
    const snapshot = { ...data, copyMode: 'component' as const, componentName: 'Icon' };
    const host = {
        loadGallery: async () => { return snapshot; },
        copyIcon: async (iconId: string) => {
            const result = await copyIcon(snapshot, { revision: snapshot.revision, iconId }, {
                writeText: async text => { written.push(text); }
            });
            assert.equal(typeof result, 'string');
            return String(result);
        }
    };
    const feedback = createCopyFeedback((message, confirmation) => {
        confirmations.push(confirmation ? confirmation.sequence + '-' + confirmation.id : message);
    });
    await feedback.copy(host, 'arrow-left', snapshot);
    await feedback.copy(host, 'arrow-left', snapshot);
    await feedback.copy(host, 'missing', snapshot);
    const snippet = '<Icon iconName={IconName.ArrowLeft} />';
    assert.deepEqual(written, [snippet, snippet]);
    assert.deepEqual(confirmations, ['1-arrow-left', '2-arrow-left', 'Could not copy missing']);
});
