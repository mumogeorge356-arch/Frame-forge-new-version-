'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeMcpResponse, extractImageResult } = require('../../z-image-mcp');

test('decodes JSON-RPC message carried as Streamable HTTP SSE', () => {
  const raw = 'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"ok"}],"isError":false}}\n\n';
  assert.equal(decodeMcpResponse(raw, 'text/event-stream').result.content[0].text, 'ok');
});

test('extracts Gradio image URL and output seed from tool text', () => {
  const result = extractImageResult({ result: { isError: false, content: [{ type: 'text', text: "[[{'image': {'path': '/tmp/image.png', 'url': 'https://tongyi-mai-z-image-turbo.hf.space/gradio_api/file=/tmp/gradio/test/image.png'} }], '81431', 81431]" }] } });
  assert.equal(result.imageUrl, 'https://tongyi-mai-z-image-turbo.hf.space/gradio_api/file=/tmp/gradio/test/image.png');
  assert.equal(result.seed, 81431);
});

test('rejects unsafe or missing image result URLs', () => {
  assert.throws(() => extractImageResult({ result: { content: [{ type: 'text', text: "https://evil.example/gradio_api/file=/tmp/image.png" }] } }), /without returning a supported image file/);
  assert.throws(() => extractImageResult({ result: { content: [] } }), /without returning a supported image file/);
});

test('converts MCP tool errors and JSON-RPC errors into useful failures', () => {
  assert.throws(() => decodeMcpResponse('event: message\ndata: {"jsonrpc":"2.0","id":1,"error":{"code":-32000,"message":"GPU queue full"}}\n\n', 'text/event-stream'), /GPU queue full/);
  assert.throws(() => extractImageResult({ result: { isError: true, content: [{ type: 'text', text: 'shared GPU busy' }] } }), /shared GPU busy/);
});
