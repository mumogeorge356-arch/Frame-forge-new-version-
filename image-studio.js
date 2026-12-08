(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const engine = $('engine-select'), prompt = $('image-prompt'), generate = $('generate-image');
  const status = $('generation-status'), imagePreview = $('image-preview'), actions = $('result-actions');
  let currentImageUrl = null, lastRequest = null, busy = false;
  const setStatus = (text, error = false) => { status.textContent = text; status.classList.toggle('is-error', error); $('retry-image').hidden = !error || !lastRequest || busy; };
  const refresh = () => { generate.disabled = busy || engine.value !== 'z-image-turbo' || !prompt.value.trim() || !window.FrameforgeFirebase?.user; $('account-state').textContent = window.FrameforgeFirebase?.user?.email || 'Not signed in'; $('signin-box').hidden = Boolean(window.FrameforgeFirebase?.user); };
  engine.addEventListener('change', refresh); prompt.addEventListener('input', refresh);
  $('image-steps').addEventListener('input', e => { $('steps-output').value = e.target.value; $('steps-output').textContent = e.target.value; });
  $('image-shift').addEventListener('input', e => { const value = Number(e.target.value).toFixed(1); $('shift-output').value = value; $('shift-output').textContent = value; });
  $('random-seed').addEventListener('change', e => { $('seed-row').hidden = e.target.checked; });
  window.addEventListener('frameforge-auth-state', refresh);
  window.addEventListener('load', refresh);

  async function runGeneration(request = lastRequest) {
    if (!request || busy) return;
    if (!window.FrameforgeFirebase?.user) { $('signin-box').hidden = false; setStatus('Sign in to use the generation engine.', true); return; }
    busy = true; refresh(); generate.textContent = 'Connecting to Z-Image Turbo…';
    setStatus('Connecting to the public Hugging Face Space. It may be waking up or waiting in the shared free GPU queue; this can take a little while.');
    const timer = setTimeout(() => { if (busy) setStatus('Still waiting for the shared Space. Keep this page open; if it times out, your prompt and settings will remain ready for retry.'); }, 18000);
    try {
      const token = await window.FrameforgeFirebase.getIdToken();
      const response = await fetch('/api/images/generate', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(request) });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'Image generation failed. Please retry.'); }
      const mime = (response.headers.get('content-type') || '').split(';')[0].toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) throw new Error('The image service returned an unsupported result. Please retry.');
      const blob = await response.blob();
      if (!blob.size) throw new Error('The generated image was empty. Please retry.');
      if (currentImageUrl) URL.revokeObjectURL(currentImageUrl);
      currentImageUrl = URL.createObjectURL(blob);
      const img = document.createElement('img'); img.src = currentImageUrl; img.alt = request.prompt;
      img.addEventListener('error', () => setStatus('The image could not be previewed. Try generating again.', true), { once: true });
      imagePreview.replaceChildren(img);
      const extension = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
      const download = $('download-image'); download.href = currentImageUrl; download.download = `frameforge-z-image-${Date.now()}.${extension}`;
      const seed = response.headers.get('x-image-seed');
      $('result-seed').textContent = seed == null ? '' : `Seed ${seed}`;
      actions.hidden = false;
      setStatus('Image generated and previewed. Use “Save image” to download it to this device.');
    } catch (error) { setStatus(error.message || 'Generation failed. Your prompt is ready to retry.', true); }
    finally { clearTimeout(timer); busy = false; generate.textContent = 'Generate image'; refresh(); if (status.classList.contains('is-error') && lastRequest) $('retry-image').hidden = false; }
  }
  generate.addEventListener('click', () => {
    if (engine.value !== 'z-image-turbo') { setStatus('Choose an image engine first.', true); return; }
    const request = { prompt: prompt.value.trim(), resolution: $('image-resolution').value, steps: Number($('image-steps').value), shift: Number($('image-shift').value), random_seed: $('random-seed').checked, seed: Number($('image-seed').value) };
    if (!request.prompt) { setStatus('Enter a prompt for your image.', true); prompt.focus(); return; }
    lastRequest = request; runGeneration(request);
  });
  $('retry-image').addEventListener('click', () => runGeneration(lastRequest));
  $('clear-image').addEventListener('click', () => { if (currentImageUrl) URL.revokeObjectURL(currentImageUrl); currentImageUrl = null; imagePreview.innerHTML = '<div class="preview-empty"><span aria-hidden="true">✦</span><p>Your generated image will appear here.</p></div>'; actions.hidden = true; $('result-seed').textContent = ''; });
  $('signin-form').addEventListener('submit', async event => {
    event.preventDefault(); $('signin-error').textContent = '';
    try { await window.FrameforgeFirebase.signIn($('signin-email').value.trim(), $('signin-password').value); $('signin-password').value = ''; refresh(); }
    catch (error) { $('signin-error').textContent = error.message || 'Sign-in failed.'; }
  });
  window.FrameforgeImageStudio = { retry: () => runGeneration(lastRequest) };
  refresh();
})();
