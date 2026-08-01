// Static guard: fails the suite if any adapter/domain source introduces a
// signing, transaction, custody or seed-phrase related method. This is a
// regression guard for the "no signing anywhere" acceptance rule, not a
// runtime check.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(dirname, '..');
// Scoped to the code paths that actually talk to wallets/providers. UI copy
// elsewhere (e.g. the privacy panel) legitimately *mentions* "seed phrase"
// or "private key" while explaining that neither is ever requested/stored.
const scannedDirs = ['adapters', 'domain', 'storage'].map((d) => path.join(srcRoot, d));

const bannedPatterns = [
  /eth_sign\b/i,
  /personal_sign/i,
  /eth_signTypedData/i,
  /eth_sendTransaction/i,
  /signTransaction/i,
  /signMessage/i,
  /seed\s*phrase/i,
  /mnemonic/i,
  /private\s*key/i,
  /wallet_requestPermissions/i,
];

const collectSourceFiles = (dir) => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'node_modules' ? [] : collectSourceFiles(fullPath);
    }
    if (/\.(js|jsx)$/.test(entry.name) && !entry.name.endsWith('.test.js') && !entry.name.endsWith('.test.jsx')) {
      return [fullPath];
    }
    return [];
  });
};

describe('prohibited signing/transaction methods', () => {
  it('never appear anywhere in the application source', () => {
    const files = scannedDirs.flatMap((dir) => collectSourceFiles(dir));
    const offenders = [];

    files.forEach((file) => {
      const content = fs.readFileSync(file, 'utf8');
      bannedPatterns.forEach((pattern) => {
        if (pattern.test(content)) {
          offenders.push(`${path.relative(srcRoot, file)} matches ${pattern}`);
        }
      });
    });

    expect(offenders).toEqual([]);
  });
});
