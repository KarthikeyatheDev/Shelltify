import * as assert from 'assert';
import { formatDuration } from '../../utils/duration';

describe('formatDuration', () => {
  it('formats sub-minute durations as seconds', () => {
    assert.strictEqual(formatDuration(5000), '5 sec');
    assert.strictEqual(formatDuration(0), '0 sec');
    assert.strictEqual(formatDuration(59000), '59 sec');
  });

  it('formats minute-scale durations as "min sec"', () => {
    assert.strictEqual(formatDuration(83000), '1 min 23 sec');
    assert.strictEqual(formatDuration(60000), '1 min');
  });

  it('formats hour-scale durations as "hr min"', () => {
    assert.strictEqual(formatDuration(3665000), '1 hr 1 min');
    assert.strictEqual(formatDuration(3600000), '1 hr');
  });

  it('rounds to the nearest second', () => {
    assert.strictEqual(formatDuration(5499), '5 sec');
    assert.strictEqual(formatDuration(5501), '6 sec');
  });

  it('never returns a negative duration', () => {
    assert.strictEqual(formatDuration(-1000), '0 sec');
  });
});
