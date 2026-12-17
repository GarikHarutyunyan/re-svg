import assert from 'node:assert/strict';
import { test } from 'node:test';

import { galleryCopyText } from '../src/gallery/gallery-copy';

test('copies the ID, the exported IconName reference, or the configured JSX component', () => {
  const names = { ArrowLeft: 'arrow-left' };
  assert.equal(galleryCopyText('arrow-left', 'name', names, 'AppIcon'), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'constant', names), 'IconName.ArrowLeft');
  assert.equal(galleryCopyText('arrow-left', 'component', names, 'AppIcon'), '<AppIcon iconName={IconName.ArrowLeft} />');
});

test('uses valid references for Unicode identifiers and quoted custom keys', () => {
  assert.equal(galleryCopyText('accent', 'constant', { Étoile: 'accent' }), 'IconName.Étoile');
  assert.equal(galleryCopyText('custom', 'constant', { '1-custom': 'custom' }), 'IconName["1-custom"]');
  assert.equal(galleryCopyText('custom', 'component', { '1-custom': 'custom' }, 'Icon'),
    '<Icon iconName={IconName["1-custom"]} />');
});

test('copies the ID if the requested snippet requires missing or invalid exports', () => {
  assert.equal(galleryCopyText('arrow-left', 'constant'), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'constant', { Check: 'check' }), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'component', { ArrowLeft: 'arrow-left' }), 'arrow-left');
  assert.equal(galleryCopyText('arrow-left', 'component', { ArrowLeft: 'arrow-left' }, 'bad-name'), 'arrow-left');
});
