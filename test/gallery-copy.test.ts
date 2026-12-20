import assert from 'node:assert/strict';
import { test } from 'node:test';

import { galleryCopyText, iconClipboardText } from '../src/gallery/gallery-copy';

test('copies the ID, the exported IconName reference, or the configured JSX component', () => {
  const names = { 'arrow-left': 'ArrowLeft' };
  assert.equal(galleryCopyText('arrow-left', 'name', names, 'AppIcon'), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'constant', names), 'IconName.ArrowLeft');
  assert.equal(galleryCopyText('arrow-left', 'component', names, 'AppIcon'), '<AppIcon iconName={IconName.ArrowLeft} />');
});

test('uses valid references for Unicode identifiers and quoted custom keys', () => {
  assert.equal(galleryCopyText('accent', 'constant', { accent: 'Étoile' }), 'IconName.Étoile');
  assert.equal(galleryCopyText('custom', 'constant', { custom: '1-custom' }), 'IconName["1-custom"]');
  assert.equal(galleryCopyText('custom', 'component', { custom: '1-custom' }, 'Icon'),
    '<Icon iconName={IconName["1-custom"]} />');
});

test('copies the ID if the requested snippet requires missing or invalid exports', () => {
  assert.equal(galleryCopyText('toString', 'constant', {}), 'toString');
  assert.equal(galleryCopyText('arrow-left', 'constant'), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'constant', { check: 'Check' }), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'component', { 'arrow-left': 'ArrowLeft' }), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'component', { 'arrow-left': 'ArrowLeft' }, 'bad-name'), 'arrow-left');
});

test('copy requests accept only active IDs and derive the clipboard value from the snapshot', () => {
  const data = {
    font: 'test', state: { codepoints: { check: 1 }, batches: { removed: 1 } },
    copyMode: 'constant' as const, iconNamesById: { check: 'Check', removed: 'Removed' }
  };
  assert.equal(iconClipboardText(data, 'check'), 'IconName.Check');

  for (const id of ['removed', 'IconName.Check', '__proto__', 'toString', ['check'], null, undefined]) {
    assert.throws(() => { iconClipboardText(data, id); }, /Unknown icon/);
  }
});
