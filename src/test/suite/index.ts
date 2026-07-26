import * as path from 'path';
import Mocha from 'mocha';
import { glob } from 'glob';

/**
 * Called by @vscode/test-electron inside the spawned VS Code instance.
 * Discovers every *.test.ts (compiled to *.test.js) under this
 * directory and runs them with mocha's BDD interface.
 */
export async function run(): Promise<void> {
  const mocha = new Mocha({ ui: 'bdd', color: true, timeout: 20000 });
  const testsRoot = path.resolve(__dirname);

  const files = await glob('**/*.test.js', { cwd: testsRoot });
  files.forEach((f) => mocha.addFile(path.resolve(testsRoot, f)));

  return new Promise((resolve, reject) => {
    try {
      mocha.run((failures) => {
        if (failures > 0) {
          reject(new Error(`${failures} test(s) failed.`));
        } else {
          resolve();
        }
      });
    } catch (err) {
      reject(err);
    }
  });
}
