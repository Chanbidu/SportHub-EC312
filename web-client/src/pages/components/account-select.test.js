import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingOption, nextEnabledOption } from './account-select.js';

test('keyboard navigation skips disabled choices and wraps in either direction', () => {
  const options = [{ disabled: true }, {}, { disabled: true }, {}];
  assert.equal(nextEnabledOption(options, 0), 1);
  assert.equal(nextEnabledOption(options, 4), 1);
  assert.equal(nextEnabledOption(options, -1, -1), 3);
  assert.equal(nextEnabledOption(options, 2, -1), 1);
  assert.equal(nextEnabledOption([{ disabled: true }], 0), -1);
  assert.equal(nextEnabledOption([], 0), -1);
});
test('Vietnamese typeahead ignores accents and unavailable choices', () => {
  const options = [{ label: 'Đồng bộ', disabled: true }, { label: 'Tiếng Việt' }, { label: 'Đồng ý' }, { label: 'English' }];
  assert.equal(matchingOption(options, 'dong'), 2);
  assert.equal(matchingOption(options, 'TIENG VIE'), 1);
  assert.equal(matchingOption(options, 'en'), 3);
  assert.equal(matchingOption(options, 'missing'), -1);
});
