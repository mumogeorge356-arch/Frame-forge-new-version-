'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const { completeChat, resolveProvider, AGNES_DEFAULT_BASE_URL, AGNES_DEFAULT_MODEL } = require('../../providers');
const { searchPixabay, clearPixabayCache } = require('../../pixabay');

const message = [{ role: 'user', content: 'Write one sentence.' }];
const response = (payload, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => payload });

test('AI is optional: no provider configured fails clearly without making a request', async () => {
  let called = false;
  await assert.rejects(
    completeChat(message, { env: {}, fetchImpl: async () => { called = true; } }),
    error => error.status === 503 && /No AI provider is configured/.test(error.message),
  );
  assert.equal(called, false);
});

test('OpenAI-compatible providers use only their own server-side key and model settings', async () => {
  let requested;
  const result = await completeChat(message, {
    env: {
      FRAMEFORGE_AI_PROVIDER: 'openai-compatible',
      FRAMEFORGE_AI_BASE_URL: 'https://api.example.test/v1/',
      FRAMEFORGE_AI_API_KEY: 'custom-test-key',
      FRAMEFORGE_AI_MODEL: 'test-model',
      PIXABAY_API_KEY: 'unrelated-test-key',
    },
    fetchImpl: async (url, options) => {
      requested = { url: String(url), options };
      return response({ choices: [{ message: { role: 'assistant', content: 'Independent response.' } }] });
    },
  });
  assert.equal(result.content, 'Independent response.');
  assert.equal(requested.url, 'https://api.example.test/v1/chat/completions');
  assert.equal(requested.options.headers.Authorization, 'Bearer custom-test-key');
  assert.equal(JSON.parse(requested.options.body).model, 'test-model');
});

test('Agnes is an optional OpenAI-compatible provider with its own key and defaults', async () => {
  assert.deepEqual(resolveProvider({ FRAMEFORGE_AI_PROVIDER: 'agnes', AGNES_API_KEY: 'agnes-test-key' }), {
    name: 'Agnes AI',
    baseUrl: AGNES_DEFAULT_BASE_URL,
    apiKey: 'agnes-test-key',
    model: AGNES_DEFAULT_MODEL,
  });
  let requested;
  await completeChat(message, {
    env: { FRAMEFORGE_AI_PROVIDER: 'agnes', AGNES_API_KEY: 'agnes-test-key' },
    fetchImpl: async (url, options) => {
      requested = { url: String(url), options };
      return response({ choices: [{ message: { role: 'assistant', content: 'Agnes test response.' } }] });
    },
  });
  assert.equal(requested.url, `${AGNES_DEFAULT_BASE_URL}/chat/completions`);
  assert.equal(requested.options.headers.Authorization, 'Bearer agnes-test-key');
});

test('Pixabay searches photos independently of any AI provider', async () => {
  clearPixabayCache();
  let requestUrl;
  const result = await searchPixabay('sunset', 'photos', {
    env: { PIXABAY_API_KEY: 'pixabay-test-key', FRAMEFORGE_AI_PROVIDER: 'none' },
    fetchImpl: async url => {
      requestUrl = new URL(String(url));
      return response({ hits: [{
        id: 101,
        tags: 'sunset sky',
        pageURL: 'https://pixabay.com/photos/sunset-101/',
        largeImageURL: 'https://cdn.pixabay.com/photo/sunset.jpg',
        imageWidth: 1280,
        imageHeight: 720,
      }] });
    },
  });
  assert.equal(requestUrl.pathname, '/api/');
  assert.equal(requestUrl.searchParams.get('image_type'), 'photo');
  assert.equal(requestUrl.searchParams.get('safesearch'), 'true');
  assert.equal(result.mediaType, 'photos');
  assert.equal(result.items[0].previewURL, 'https://cdn.pixabay.com/photo/sunset.jpg');
});

test('Pixabay searches videos independently of any AI provider', async () => {
  clearPixabayCache();
  let requestUrl;
  const result = await searchPixabay('ocean', 'videos', {
    env: { PIXABAY_API_KEY: 'pixabay-test-key' },
    fetchImpl: async url => {
      requestUrl = new URL(String(url));
      return response({ hits: [{
        id: 202,
        tags: 'ocean waves',
        pageURL: 'https://pixabay.com/videos/ocean-202/',
        duration: 12,
        videos: { medium: { url: 'https://cdn.pixabay.com/video/ocean.mp4', thumbnail: 'https://cdn.pixabay.com/video/ocean.jpg', width: 640, height: 360 } },
      }] });
    },
  });
  assert.equal(requestUrl.pathname, '/api/videos/');
  assert.equal(requestUrl.searchParams.get('safesearch'), 'true');
  assert.equal(result.mediaType, 'videos');
  assert.equal(result.items[0].videoURL, 'https://cdn.pixabay.com/video/ocean.mp4');
});

test('missing Pixabay key is independent of AI provider configuration', async () => {
  await assert.rejects(
    searchPixabay('birds', 'photos', { env: { FRAMEFORGE_AI_PROVIDER: 'agnes', AGNES_API_KEY: 'agnes-test-key' } }),
    error => error.status === 503 && /PIXABAY_API_KEY/.test(error.message),
  );
});

test('authenticated Pixabay API route works while AI is disabled', async () => {
  const { generateKeyPairSync, sign } = crypto;
  const keyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicPem = keyPair.publicKey.export({ type: 'spki', format: 'pem' });
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'RS256', kid: 'frameforge-unit-test-key', typ: 'JWT' });
  const claims = encode({
    aud: 'gjoe-video-editor',
    iss: 'https://securetoken.google.com/gjoe-video-editor',
    sub: 'unit-test-user',
    iat: now,
    exp: now + 300,
    auth_time: now,
  });
  const signingInput = `${header}.${claims}`;
  const token = `${signingInput}.${sign('RSA-SHA256', Buffer.from(signingInput), keyPair.privateKey).toString('base64url')}`;
  const originalFetch = globalThis.fetch;
  const previousProvider = process.env.FRAMEFORGE_AI_PROVIDER;
  const previousPixabayKey = process.env.PIXABAY_API_KEY;
  process.env.FRAMEFORGE_AI_PROVIDER = 'none';
  process.env.PIXABAY_API_KEY = 'pixabay-integration-test-key';
  clearPixabayCache();
  globalThis.fetch = async (input, options) => {
    const url = String(input);
    if (url === 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com') {
      return { ok: true, status: 200, headers: { get: () => 'public, max-age=300' }, json: async () => ({ 'frameforge-unit-test-key': publicPem }) };
    }
    if (url.startsWith('https://pixabay.com/api/')) {
      return response({ hits: [{
        id: 303,
        tags: 'api integration photo',
        pageURL: 'https://pixabay.com/photos/integration-303/',
        largeImageURL: 'https://cdn.pixabay.com/photo/integration.jpg',
      }] });
    }
    return originalFetch(input, options);
  };

  const handleRequest = require('../../server');
  const server = http.createServer(handleRequest);
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    const query = `api-integration-${Date.now()}`;
    const result = await originalFetch(`http://127.0.0.1:${address.port}/api/pixabay/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query, mediaType: 'photos' }),
    });
    assert.equal(result.status, 200);
    const payload = await result.json();
    assert.equal(payload.mediaType, 'photos');
    assert.equal(payload.items[0].pageURL, 'https://pixabay.com/photos/integration-303/');
  } finally {
    await new Promise(resolve => server.close(resolve));
    globalThis.fetch = originalFetch;
    if (previousProvider === undefined) delete process.env.FRAMEFORGE_AI_PROVIDER;
    else process.env.FRAMEFORGE_AI_PROVIDER = previousProvider;
    if (previousPixabayKey === undefined) delete process.env.PIXABAY_API_KEY;
    else process.env.PIXABAY_API_KEY = previousPixabayKey;
    clearPixabayCache();
  }
});
