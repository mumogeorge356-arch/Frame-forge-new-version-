'use strict';

function configError(message) {
  return Object.assign(new Error(message), { status: 503 });
}

function normalizeBaseUrl(value) {
  let url;
  try { url = new URL(String(value || '')); }
  catch { throw configError('The selected AI provider needs a valid HTTPS base URL.'); }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.search || url.hash) {
    throw configError('The selected AI provider needs a valid HTTPS base URL.');
  }
  return url.toString().replace(/\/+$/, '');
}

async function completeChat({ baseUrl, apiKey, model, messages, fetchImpl = globalThis.fetch }) {
  if (!apiKey) throw configError('The selected AI provider API key is not configured.');
  if (!model) throw configError('The selected AI provider model is not configured.');
  if (typeof fetchImpl !== 'function') throw configError('This runtime does not provide HTTP requests.');

  const endpoint = `${normalizeBaseUrl(baseUrl)}/chat/completions`;
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ model, messages, stream: false }),
      signal: AbortSignal.timeout(35_000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') throw Object.assign(new Error('The selected AI provider timed out.'), { status: 504 });
    throw Object.assign(new Error('The selected AI provider could not be reached.'), { status: 502 });
  }

  let payload;
  try { payload = await response.json(); }
  catch { throw Object.assign(new Error('The selected AI provider returned an unreadable response.'), { status: 502 }); }
  if (!response.ok || payload?.error) {
    throw Object.assign(new Error(`The selected AI provider returned HTTP ${response.status}.`), {
      status: response.status === 429 ? 429 : 502,
    });
  }
  const message = payload?.choices?.[0]?.message;
  if (!message || (typeof message.content !== 'string' && !Array.isArray(message.content))) {
    throw Object.assign(new Error('The selected AI provider returned no usable text.'), { status: 502 });
  }
  return message;
}

module.exports = { completeChat, normalizeBaseUrl };
