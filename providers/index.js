'use strict';

const { completeChat: completeOpenAICompatible } = require('./openai-compatible');

const AGNES_DEFAULT_BASE_URL = 'https://apihub.agnes-ai.com/v1';
const AGNES_DEFAULT_MODEL = 'agnes-2.5-flash';

function missing(message) {
  return Object.assign(new Error(message), { status: 503 });
}

function resolveProvider(env = process.env) {
  const selected = String(env.FRAMEFORGE_AI_PROVIDER || 'none').trim().toLowerCase();
  if (selected === '' || selected === 'none' || selected === 'disabled') return null;

  if (selected === 'openai') {
    return {
      name: 'OpenAI',
      baseUrl: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL,
    };
  }

  if (selected === 'openai-compatible') {
    return {
      name: 'OpenAI-compatible provider',
      baseUrl: env.FRAMEFORGE_AI_BASE_URL,
      apiKey: env.FRAMEFORGE_AI_API_KEY,
      model: env.FRAMEFORGE_AI_MODEL,
    };
  }

  if (selected === 'agnes') {
    return {
      name: 'Agnes AI',
      baseUrl: env.AGNES_API_BASE_URL || AGNES_DEFAULT_BASE_URL,
      apiKey: env.AGNES_API_KEY,
      model: env.AGNES_MODEL || AGNES_DEFAULT_MODEL,
    };
  }

  throw missing('FRAMEFORGE_AI_PROVIDER must be none, openai, openai-compatible, or agnes.');
}

async function completeChat(messages, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw Object.assign(new Error('A non-empty message list is required.'), { status: 400 });
  }
  const provider = resolveProvider(env);
  if (!provider) {
    throw missing('No AI provider is configured. Add an independent provider key and select FRAMEFORGE_AI_PROVIDER.');
  }
  if (!provider.apiKey) throw missing(`${provider.name} is selected, but its API key is not configured.`);
  if (!provider.model) throw missing(`${provider.name} is selected, but its model is not configured.`);

  try {
    return await completeOpenAICompatible({ ...provider, messages, fetchImpl });
  } catch (error) {
    if (error.status) throw error;
    throw Object.assign(new Error(`${provider.name} could not complete the request.`), { status: 502 });
  }
}

module.exports = {
  AGNES_DEFAULT_BASE_URL,
  AGNES_DEFAULT_MODEL,
  completeChat,
  resolveProvider,
};
