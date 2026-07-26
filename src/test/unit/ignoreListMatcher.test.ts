import * as assert from 'assert';
import { isCommandIgnored } from '../../utils/ignoreListMatcher';

describe('isCommandIgnored', () => {
  it('matches an exact command string', () => {
    assert.strictEqual(isCommandIgnored('npm run dev', ['npm run dev']), true);
    assert.strictEqual(isCommandIgnored('npm run dev', ['npm run build']), false);
  });

  it('trims whitespace before comparing', () => {
    assert.strictEqual(isCommandIgnored('  npm run dev  ', ['npm run dev']), true);
    assert.strictEqual(isCommandIgnored('npm run dev', ['  npm run dev  ']), true);
  });

  it('matches a /regex/ pattern', () => {
    assert.strictEqual(isCommandIgnored('docker compose up -d', ['/^docker compose up/']), true);
    assert.strictEqual(isCommandIgnored('docker compose build', ['/^docker compose up/']), false);
  });

  it('respects regex flags', () => {
    assert.strictEqual(isCommandIgnored('NPM RUN DEV', ['/^npm run dev$/i']), true);
    assert.strictEqual(isCommandIgnored('NPM RUN DEV', ['/^npm run dev$/']), false);
  });

  it('checks every pattern in the list, not just the first', () => {
    const patterns = ['tail -f', '/^python .*\\.py$/', 'docker compose up'];
    assert.strictEqual(isCommandIgnored('python app.py', patterns), true);
    assert.strictEqual(isCommandIgnored('docker compose up', patterns), true);
    assert.strictEqual(isCommandIgnored('npm install', patterns), false);
  });

  it('skips an invalid regex pattern instead of throwing', () => {
    assert.doesNotThrow(() => isCommandIgnored('anything', ['/(unclosed/']));
    assert.strictEqual(isCommandIgnored('anything', ['/(unclosed/']), false);
  });

  it('returns false for an empty ignore list', () => {
    assert.strictEqual(isCommandIgnored('npm install', []), false);
  });

  it('ignores blank entries in the pattern list', () => {
    assert.strictEqual(isCommandIgnored('npm install', ['', '   ']), false);
  });
});
