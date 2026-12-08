'use strict';

const MCP_URL = 'https://tongyi-mai-z-image-turbo.hf.space/gradio_api/mcp/';
const SPACE_ORIGIN = 'https://tongyi-mai-z-image-turbo.hf.space';
const MAX_MCP_RESPONSE = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function decodeMcpResponse(text, contentType = '') {
  if (/text\/event-stream/i.test(contentType) || /^\s*(?:event:|data:)/m.test(text)) {
    const messages = [];
    let data = [];
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      if (!line.trim() && data.length) {
        const payload = data.join('\n');
        try { messages.push(JSON.parse(payload)); } catch { /* ignore non-JSON SSE keepalives */ }
        data = [];
      }
    }
    if (data.length) {
      try { messages.push(JSON.parse(data.join('\n'))); } catch { /* ignore */ }
    }
    const result = messages.findLast(item => item?.result || item?.error);
    if (result?.error) throw new Error(result.error.message || 'The image service returned an MCP error.');
    if (!result) throw new Error('The image service returned an unreadable MCP response.');
    return result;
  }
  let result;
  try { result = JSON.parse(text); } catch { throw new Error('The image service returned an unreadable response.'); }
  if (result.error) throw new Error(result.error.message || 'The image service returned an MCP error.');
  return result;
}

function extractImageResult(mcpMessage) {
  const content = mcpMessage?.result?.content;
  if (!Array.isArray(content)) throw new Error('The image service returned no image.');
  if (mcpMessage.result.isError) throw new Error(content.map(item => item.text || '').join(' ').slice(0, 500) || 'Image generation failed.');
  for (const item of content) {
    if (item.type !== 'text' || typeof item.text !== 'string') continue;
    const text = item.text;
    try {
      const parsed = JSON.parse(text);
      const url = findImageUrl(parsed);
      if (url) return { imageUrl: url, seed: findSeed(parsed) };
    } catch { /* Gradio MCP currently serializes gallery tuples as Python repr text. */ }
    const match = text.match(/https:\/\/tongyi-mai-z-image-turbo\.hf\.space\/gradio_api\/file=[^\s'"\]}]+/);
    if (match) {
      const seed = text.match(/,\s*'?(\d{1,12})'?\s*,\s*(\d{1,12})\s*\]?\s*$/);
      return { imageUrl: match[0], seed: seed ? Number(seed[2]) : null };
    }
  }
  throw new Error('The image service completed without returning a supported image file.');
}

function findImageUrl(value) {
  if (typeof value === 'string') return value.startsWith(`${SPACE_ORIGIN}/gradio_api/file=`) ? value : null;
  if (Array.isArray(value)) { for (const child of value) { const found = findImageUrl(child); if (found) return found; } }
  else if (value && typeof value === 'object') { for (const child of Object.values(value)) { const found = findImageUrl(child); if (found) return found; } }
  return null;
}
function findSeed(value) {
  if (Array.isArray(value)) {
    for (const item of value) { const found = findSeed(item); if (found !== null) return found; }
  } else if (typeof value === 'number' && Number.isInteger(value) && value >= 0) return value;
  else if (value && typeof value === 'object') { for (const item of Object.values(value)) { const found = findSeed(item); if (found !== null) return found; } }
  return null;
}

async function postMcp(session, headers, payload, signal) {
  const response = await fetch(MCP_URL, { method: 'POST', headers, body: JSON.stringify(payload), signal });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    const body = (await response.text()).slice(0, 1500);
    const busy = /queue|busy|quota|gpu|capacity|sleeping|loading|rate.?limit|429|503/i.test(`${response.status} ${body}`);
    throw Object.assign(new Error(busy
      ? 'Z-Image Turbo is busy or unavailable on its shared free Space. Wait a little, then retry.'
      : `Z-Image Turbo request failed (${response.status}). Try again later.`), { status: response.status === 429 ? 503 : 502 });
  }
  const text = await response.text();
  if (text.length > MAX_MCP_RESPONSE) throw new Error('The image service response was too large.');
  if (session && !headers['Mcp-Session-Id']) headers['Mcp-Session-Id'] = session;
  const decoded = decodeMcpResponse(text, contentType);
  decoded._sessionId = response.headers.get('mcp-session-id') || response.headers.get('Mcp-Session-Id') || null;
  return decoded;
}

async function generateZImage(options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 240_000);
  try {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-03-26' };
    const token = process.env.HF_TOKEN || process.env.HUGGINGFACE_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;
    const init = await postMcp(null, headers, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'FrameForge Studio', version: '1.0.0' } } }, controller.signal);
    const session = init._sessionId || init.result?.sessionId || null;
    if (session) headers['Mcp-Session-Id'] = session;
    try { await postMcp(session, headers, { jsonrpc: '2.0', method: 'notifications/initialized', params: {} }, controller.signal); } catch { /* Gradio may return 202 with no body. */ }
    const message = await postMcp(session, headers, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'Z_Image_Turbo_generate', arguments: options } }, controller.signal);
    const { imageUrl, seed } = extractImageResult(message);
    const parsed = new URL(imageUrl);
    if (parsed.origin !== SPACE_ORIGIN || !parsed.pathname.startsWith('/gradio_api/file=')) throw new Error('The image service returned an unsafe file URL.');
    const imageResponse = await fetch(parsed, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: controller.signal });
    if (!imageResponse.ok) throw new Error('The generated image could not be retrieved from the Space. Retry generation.');
    const mime = (imageResponse.headers.get('content-type') || '').split(';')[0].toLowerCase();
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) throw new Error('The Space returned an unsupported image format.');
    const bytes = Buffer.from(await imageResponse.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('The generated image was empty or exceeded the 8 MB limit.');
    return { imageBytes: bytes, mimeType: mime, seed };
  } catch (error) {
    if (error.name === 'AbortError') throw Object.assign(new Error('Z-Image Turbo is taking longer than expected. The shared Space may be queued or waking up; retry in a moment.'), { status: 504 });
    throw error;
  } finally { clearTimeout(timer); }
}

module.exports = { decodeMcpResponse, extractImageResult, generateZImage };
