import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('Cloudflare 版と Render 版が、同じ版の土台を使っている', async () => {
  const read = (name) => readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
  const { dependencies } = JSON.parse(await read('package.json'));
  const [, version] = dependencies['party-box'].match(/#([0-9a-f]{40})$/);
  assert.match(await read('requirements.txt'), new RegExp(`party-box-framework\\.git@${version}\\n`));
});
