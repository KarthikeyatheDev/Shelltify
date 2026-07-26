import * as path from 'path';
import { runTests } from '@vscode/test-electron';

/**
 * Entry point for `npm run test:integration`. Launches a real,
 * throwaway VS Code instance with this extension installed and runs
 * everything under src/test/suite/ inside it — the only way to
 * exercise actual Shell Integration events, terminal creation, and
 * command registration end-to-end.
 */
async function main(): Promise<void> {
  try {
    const extensionDevelopmentPath = path.resolve(__dirname, '../../');
    const extensionTestsPath = path.resolve(__dirname, './suite/index');

    await runTests({ extensionDevelopmentPath, extensionTestsPath });
  } catch (err) {
    console.error('Failed to run integration tests.', err);
    process.exit(1);
  }
}

void main();
