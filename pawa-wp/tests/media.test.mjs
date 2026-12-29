import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PawaWpClient } from '../src/client.mjs';
import { callTool } from '../src/tools.mjs';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const dir = mkdtempSync(join(tmpdir(), 'pawa-wp-media-'));
test.after(() => rmSync(dir, {recursive: true, force: true}));
const file = (name, bytes) => { const p = join(dir, name); writeFileSync(p, bytes); return p; };
const json = (data, status = 201) => new Response(JSON.stringify(data), {status, headers: {'Content-Type': 'application/json'}});
const media = {id: 901, media_type: 'image', mime_type: 'image/png', source_url: 'https://docs.cosmopawa.com/wp-content/uploads/shot.png', author: 99};
function fixture(handler, options = {}) {
  const calls = [];
  const client = new PawaWpClient({username: 'test', password: 'synthetic-secret', allowWrites: true, ...options,
    fetchImpl: async (url, init) => { const u = new URL(url); calls.push({u, init}); return handler(u, init); }});
  return {client, calls};
}
test('uploads PNG bytes to the media route and verifies read-back', async () => {
  const {client, calls} = fixture((u, init) => json(media, init.method === 'POST' ? 201 : 200));
  const result = await client.uploadMedia({path: file('shot.png', PNG)});
  const post = calls[0];
  assert.equal(post.u.href, 'https://docs.cosmopawa.com/wp-json/wp/v2/media');
  assert.equal(post.init.headers['Content-Type'], 'image/png');
  assert.equal(post.init.headers['Content-Disposition'], 'attachment; filename="shot.png"');
  assert.deepEqual(Buffer.from(post.init.body), PNG);
  assert.equal(calls[1].u.pathname, '/wp-json/wp/v2/media/901');
  assert.deepEqual(result, {id: 901, mime_type: 'image/png', source_url: media.source_url, verified: true});
});
test('JPEG is sent as image/jpeg', async () => {
  const {client, calls} = fixture(() => json({...media, mime_type: 'image/jpeg'}));
  await client.uploadMedia({path: file('photo.jpg', JPEG)});
  assert.equal(calls[0].init.headers['Content-Type'], 'image/jpeg');
});
test('upload is blocked while writes are disabled', async () => {
  const {client, calls} = fixture(() => json(media), {allowWrites: false});
  await assert.rejects(client.uploadMedia({path: file('off.png', PNG)}), e => e.code === 'WRITES_DISABLED');
  assert.equal(calls.length, 0);
});
test('non-images, disguised files, unsafe names and relative paths never leave the machine', async () => {
  const {client, calls} = fixture(() => json(media));
  for (const path of [file('secrets.json', Buffer.from('{}')), file('disguised.png', Buffer.from('token=abc')),
    file('wrong.jpg', PNG), file('bad name;.png', PNG), 'shot.png', join(dir, 'missing.png')]) {
    await assert.rejects(client.uploadMedia({path}), e => e.code === 'FILE_INVALID', path);
  }
  assert.equal(calls.length, 0);
});
test('ambiguous upload is not retried', async () => {
  const {client, calls} = fixture(() => { throw new Error('synthetic-secret'); });
  await assert.rejects(client.uploadMedia({path: file('once.png', PNG)}), e => e.code === 'WRITE_UNCERTAIN' && !e.message.includes('synthetic-secret'));
  assert.equal(calls.length, 1);
});
test('failed read-back names the media ID and does not repeat the upload', async () => {
  const {client, calls} = fixture((u, init) => init.method === 'POST' ? json(media) : json({}, 404));
  await assert.rejects(client.uploadMedia({path: file('rb.png', PNG)}), e => e.code === 'READBACK_FAILED' && e.message.includes('901'));
  assert.equal(calls.filter(c => c.init.method === 'POST').length, 1);
});
test('wp_upload_media is exposed as a write tool taking only a path', async () => {
  let seen;
  const result = await callTool({async uploadMedia(args) { seen = args; return {id: 1}; }}, 'wp_upload_media', {path: 'C:\\x.png'});
  assert.equal(result.isError, undefined);
  assert.deepEqual(seen, {path: 'C:\\x.png'});
});
