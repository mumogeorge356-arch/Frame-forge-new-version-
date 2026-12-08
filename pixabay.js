'use strict';

const MAX_RESULTS = 5;
const CACHE_MS = 24 * 60 * 60 * 1000;
const cache = new Map();

function fail(message, status) {
  return Object.assign(new Error(message), { status });
}

function validPixabayLink(value, host) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === host || url.hostname.endsWith(`.${host}`))
      ? url.toString()
      : '';
  } catch { return ''; }
}

async function searchPixabay(query, mediaType, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const apiKey = env.PIXABAY_API_KEY;
  if (!apiKey) throw fail('Pixabay search is not configured. Add PIXABAY_API_KEY in the server environment.', 503);
  const cleaned = String(query || '').replace(/[\r\n]/g, ' ').trim().slice(0, 100);
  if (!cleaned) throw fail('Provide a short Pixabay search phrase.', 400);
  if (!['photos', 'videos'].includes(mediaType)) throw fail('Choose photos or videos for Pixabay search.', 400);

  const cacheKey = `${mediaType}:${cleaned.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  cache.delete(cacheKey);

  const endpoint = mediaType === 'videos' ? 'https://pixabay.com/api/videos/' : 'https://pixabay.com/api/';
  const url = new URL(endpoint);
  url.searchParams.set('key', apiKey);
  url.searchParams.set('q', cleaned);
  url.searchParams.set('safesearch', 'true');
  url.searchParams.set('per_page', String(MAX_RESULTS));
  if (mediaType === 'photos') url.searchParams.set('image_type', 'photo');

  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') throw fail('Pixabay search timed out. Try again.', 504);
    throw fail('Pixabay could not be reached. Try again.', 502);
  }
  if (!response.ok) {
    throw fail(response.status === 429 ? 'Pixabay rate limit reached. Try again later.' : `Pixabay returned HTTP ${response.status}.`, response.status === 429 ? 429 : 502);
  }

  let data;
  try { data = await response.json(); }
  catch { throw fail('Pixabay returned an unreadable response.', 502); }
  if (!Array.isArray(data?.hits)) throw fail('Pixabay returned an unexpected search result.', 502);

  const expiresAt = Date.now() + CACHE_MS;
  const items = data.hits.slice(0, MAX_RESULTS).map(hit => {
    const base = {
      id: Number(hit.id) || 0,
      tags: String(hit.tags || (mediaType === 'videos' ? 'Video' : 'Photo')).slice(0, 160),
      pageURL: validPixabayLink(hit.pageURL, 'pixabay.com'),
    };
    if (mediaType === 'photos') {
      const qualityURL = hit.fullHDURL || hit.imageURL || hit.largeImageURL || hit.webformatURL || hit.previewURL;
      return {
        ...base,
        previewURL: validPixabayLink(qualityURL, 'pixabay.com') || validPixabayLink(qualityURL, 'cdn.pixabay.com'),
        width: Number(hit.imageWidth || hit.webformatWidth) || 0,
        height: Number(hit.imageHeight || hit.webformatHeight) || 0,
      };
    }
    const streams = hit.videos || {};
    const stream = [streams.large, streams.medium, streams.small, streams.tiny].find(item => item?.url);
    return {
      ...base,
      videoURL: validPixabayLink(stream?.url, 'cdn.pixabay.com'),
      thumbnailURL: validPixabayLink(stream?.thumbnail, 'cdn.pixabay.com'),
      duration: Number(hit.duration) || 0,
      width: Number(stream?.width) || 0,
      height: Number(stream?.height) || 0,
    };
  }).filter(item => item.pageURL && (mediaType === 'photos' ? item.previewURL : item.videoURL));

  const result = { mediaType, items, expiresAt };
  cache.set(cacheKey, { result, expiresAt });
  return result;
}

function clearPixabayCache() { cache.clear(); }

module.exports = { searchPixabay, clearPixabayCache };
