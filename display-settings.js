(() => {
  'use strict';

  const PREFS_KEY = 'frameforge.display.v1';
  const USER_KEY = 'frameforge.username';
  const DEFAULTS = Object.freeze({
    theme: 'system', accent: '#b69cff', accentMode: 'gradient', accentPrimary: '#b69cff', accentSecondary: '#55d6be', accentThird: '#ff8f70', accentThirdEnabled: false, accentThirdPosition: 50, gradientDirection: 'horizontal', gradientReverse: false, gradientIntensity: 100, customPresets: [], fontScale: 100, interfaceScale: 100,
    highContrast: false, reduceMotion: false, overlayEnabled: false,
    overlayLaunchOnStartup: false, overlayWidth: 260, overlayAlpha: 96,
    overlayPosition: 'top-left'
  });
  const allowedThemes = new Set(['system', 'light', 'dark']);
  const allowedPositions = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right']);
  let preferences = loadPreferences();
  let nativePlugin = null;
  let nativeStatus = null;
  let panel = null;

  function loadPreferences() {
    try {
      const stored = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      const value = { ...DEFAULTS, ...stored };
      value.theme = allowedThemes.has(value.theme) ? value.theme : DEFAULTS.theme;
      value.accent = /^#[0-9a-f]{6}$/i.test(value.accent) ? value.accent : DEFAULTS.accent;
      for (const key of ['accentPrimary','accentSecondary','accentThird']) value[key] = /^#[0-9a-f]{6}$/i.test(value[key]) ? value[key] : DEFAULTS[key];
      value.accentMode = value.accentMode === 'single' ? 'single' : 'gradient';
      value.gradientDirection = ['horizontal','vertical','diagonal'].includes(value.gradientDirection) ? value.gradientDirection : 'horizontal';
      value.accentThirdPosition = Math.min(90,Math.max(10,Number(value.accentThirdPosition)||50)); value.gradientIntensity=Math.min(100,Math.max(20,Number(value.gradientIntensity)||100));
      value.gradientReverse=Boolean(value.gradientReverse); value.accentThirdEnabled=Boolean(value.accentThirdEnabled); value.customPresets=Array.isArray(value.customPresets)?value.customPresets.filter(x=>x&&typeof x.name==='string').slice(0,20):[];
      value.fontScale = Math.min(130, Math.max(85, Number(value.fontScale) || DEFAULTS.fontScale));
      value.interfaceScale = Math.min(115, Math.max(85, Number(value.interfaceScale) || DEFAULTS.interfaceScale));
      value.overlayWidth = Math.min(360, Math.max(180, Number(value.overlayWidth) || DEFAULTS.overlayWidth));
      value.overlayAlpha = Math.min(100, Math.max(40, Number(value.overlayAlpha) || DEFAULTS.overlayAlpha));
      value.overlayPosition = allowedPositions.has(value.overlayPosition) ? value.overlayPosition : DEFAULTS.overlayPosition;
      for (const key of ['highContrast', 'reduceMotion', 'overlayEnabled', 'overlayLaunchOnStartup']) value[key] = Boolean(value[key]);
      return value;
    } catch { return { ...DEFAULTS }; }
  }

  function persistPreferences() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(preferences)); }
    catch { setStatus('Could not save preferences on this device. Check browser storage settings.', true); }
  }

  function setStatus(message, error = false) {
    const status = document.getElementById('settings-save-status');
    if (!status) return;
    status.textContent = message;
    status.style.color = error ? 'var(--danger)' : '';
  }

  function applyPreferences() {
    const root = document.documentElement;
    root.dataset.theme = allowedThemes.has(preferences.theme) ? preferences.theme : 'system';
    root.dataset.highContrast = String(Boolean(preferences.highContrast));
    root.dataset.reduceMotion = String(Boolean(preferences.reduceMotion));
    root.style.setProperty('--font-scale', String(Math.min(130, Math.max(85, Number(preferences.fontScale) || 100)) / 100));
    root.style.setProperty('--display-font-size', `${15 * Math.min(130, Math.max(85, Number(preferences.fontScale) || 100)) / 100}px`);
    root.style.setProperty('--interface-scale', String(Math.min(115, Math.max(85, Number(preferences.interfaceScale) || 100)) / 100));
    const accent = /^#[0-9a-f]{6}$/i.test(preferences.accent) ? preferences.accent : DEFAULTS.accent;
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-strong', `color-mix(in srgb, ${accent} 82%, white)`);
    const primary = preferences.accentPrimary || accent, secondary = preferences.accentSecondary || primary;
    const gradient = preferences.accentMode === 'single' ? primary : getGradient();
    root.style.setProperty('--accent-gradient', gradient);
    root.style.setProperty('--accent', preferences.accentMode === 'single' ? primary : `color-mix(in srgb, ${primary} ${preferences.gradientIntensity}%, ${secondary})`);
    root.style.setProperty('--accent-strong', `color-mix(in srgb, ${primary} 82%, white)`);
  }

  function syncGradientStudio() {
    const set=(id,v)=>{const e=document.getElementById(id);if(e)e.value=String(v)};
    set('accent-primary',preferences.accentPrimary);set('accent-secondary',preferences.accentSecondary);set('accent-third',preferences.accentThird);set('accent-third-position',preferences.accentThirdPosition);set('gradient-intensity',preferences.gradientIntensity);set('accent-hex',preferences.accentPrimary);set('accent-rgb',hexRgb(preferences.accentPrimary));
    const mode=document.querySelector(`input[name="accent-mode"][value="${preferences.accentMode}"]`);if(mode)mode.checked=true;
    const dir=document.querySelector(`input[name="gradient-direction"][value="${preferences.gradientDirection}"]`);if(dir)dir.checked=true;
    const rev=document.getElementById('gradient-reverse');if(rev)rev.checked=preferences.gradientReverse;const third=document.getElementById('accent-third-enabled');if(third)third.checked=preferences.accentThirdEnabled;
    for(const [id,text] of [['accent-third-position-value',`${preferences.accentThirdPosition}%`],['gradient-intensity-value',`${preferences.gradientIntensity}%`]]){const e=document.getElementById(id);if(e)e.textContent=text}
    const preview=document.getElementById('gradient-preview');if(preview)preview.style.background=preferences.accentMode==='single'?preferences.accentPrimary:getGradient();
    renderCustomPresets();
  }
  function hexRgb(hex){const n=parseInt(hex.slice(1),16);return `${n>>16}, ${(n>>8)&255}, ${n&255}`}
  function getGradient(){const c=preferences.gradientReverse?[preferences.accentSecondary,preferences.accentPrimary]:[preferences.accentPrimary,preferences.accentSecondary];if(preferences.accentThirdEnabled)c.splice(1,0,preferences.accentThird);const intensity=preferences.gradientIntensity;return `linear-gradient(${{horizontal:'90deg',vertical:'180deg',diagonal:'135deg'}[preferences.gradientDirection]}, ${c.map((color,i)=>`color-mix(in srgb, ${color} ${intensity}%, #171720) ${i===1&&preferences.accentThirdEnabled?preferences.accentThirdPosition:i===0?0:100}%`).join(', ')})`}
  function renderCustomPresets(){const box=document.getElementById('custom-presets');if(!box)return;box.replaceChildren(...preferences.customPresets.map(p=>{const b=document.createElement('button');b.type='button';b.className='preset-chip';b.textContent=p.name;b.dataset.preset=JSON.stringify(p);return b}))}
  function syncForm() {
    const set = (id, value) => { const el = document.getElementById(id); if (el) el.value = String(value); };
    const check = (id, value) => { const el = document.getElementById(id); if (el) el.checked = Boolean(value); };
    set('username-setting', localStorage.getItem(USER_KEY) || '');
    set('theme-setting', preferences.theme);
    set('accent-setting', preferences.accent);
    syncGradientStudio();
    set('font-scale', preferences.fontScale);
    set('ui-scale', preferences.interfaceScale);
    check('high-contrast-setting', preferences.highContrast);
    check('reduce-motion-setting', preferences.reduceMotion);
    set('overlay-width-setting', preferences.overlayWidth);
    set('overlay-opacity-setting', preferences.overlayAlpha);
    set('overlay-position-setting', preferences.overlayPosition);
    check('overlay-enabled-setting', preferences.overlayEnabled);
    check('overlay-startup-setting', preferences.overlayLaunchOnStartup);
    updateRangeLabels();
  }

  function updateRangeLabels() {
    const values = {
      'font-scale-value': `${document.getElementById('font-scale')?.value || preferences.fontScale}%`,
      'ui-scale-value': `${document.getElementById('ui-scale')?.value || preferences.interfaceScale}%`,
      'overlay-width-value': `${document.getElementById('overlay-width-setting')?.value || preferences.overlayWidth} dp`,
      'overlay-opacity-value': `${document.getElementById('overlay-opacity-setting')?.value || preferences.overlayAlpha}%`
    };
    for (const [id, value] of Object.entries(values)) {
      const output = document.getElementById(id);
      if (output) output.textContent = value;
    }
  }

  function getAndroidPlugin() {
    const cap = window.Capacitor;
    if (!cap || cap.isNativePlatform?.() !== true || cap.getPlatform?.() !== 'android') return null;
    try { return cap.registerPlugin?.('FrameForgeOverlay') || cap.Plugins?.FrameForgeOverlay || null; }
    catch (error) { console.warn('FrameForge Android overlay bridge is unavailable:', error); return null; }
  }

  function setOverlayFieldsEnabled(enabled) {
    ['overlay-enabled-setting', 'overlay-startup-setting', 'overlay-width-setting', 'overlay-opacity-setting', 'overlay-position-setting', 'overlay-minimize-setting', 'overlay-hide-setting', 'overlay-restore-setting'].forEach(id => {
      const control = document.getElementById(id);
      if (control) control.disabled = !enabled;
    });
  }

  function describeOverlayStatus() {
    const statusElement = document.getElementById('overlay-platform-status');
    const permissionButton = document.getElementById('overlay-permission-setting');
    const help = document.getElementById('overlay-permission-help');
    const enableSwitch = document.getElementById('overlay-enabled-setting');
    const startupSwitch = document.getElementById('overlay-startup-setting');
    const alwaysOnTop = document.getElementById('overlay-always-on-top');
    if (!statusElement) return;

    if (!nativePlugin) {
      statusElement.textContent = window.Capacitor?.isNativePlatform?.()
        ? 'Android overlay controls are unavailable because this app build has no registered native overlay bridge.'
        : 'Unavailable in a normal website. Browsers do not allow a page to appear over other apps.';
      if (permissionButton) permissionButton.hidden = true;
      if (alwaysOnTop) alwaysOnTop.hidden = true;
      setOverlayFieldsEnabled(false);
      if (help) help.textContent = 'Use the Android FrameForge app with native overlay support to request system permission and run a floating toolbar.';
      return;
    }
    if (!nativeStatus) {
      statusElement.textContent = 'Checking Android overlay permission…';
      setOverlayFieldsEnabled(false);
      return;
    }
    if (nativeStatus.supported === false) {
      statusElement.textContent = 'This Android version does not support the required system overlay permission.';
      if (permissionButton) permissionButton.hidden = true;
      if (alwaysOnTop) alwaysOnTop.hidden = true;
      setOverlayFieldsEnabled(false);
      return;
    }
    if (permissionButton) {
      permissionButton.hidden = false;
      permissionButton.disabled = false;
      permissionButton.textContent = nativeStatus.permissionGranted ? 'Manage Android overlay permission' : 'Open Android permission settings';
    }
    if (nativeStatus.permissionGranted) {
      statusElement.textContent = nativeStatus.enabled
        ? nativeStatus.visible === false ? 'Permission granted · floating toolbar is hidden.' : 'Permission granted · floating toolbar is active.'
        : 'Permission granted · floating toolbar is off.';
      if (help) help.textContent = 'To revoke access, open Android settings from this button and switch off “Display over other apps” for FrameForge. The toolbar will stop working when access is revoked.';
      setOverlayFieldsEnabled(true);
      if (enableSwitch) enableSwitch.checked = Boolean(nativeStatus.enabled);
      if (startupSwitch) startupSwitch.checked = Boolean(nativeStatus.launchOnStartup ?? preferences.overlayLaunchOnStartup);
      if (startupSwitch) startupSwitch.disabled = !nativeStatus.enabled;
      const visible = nativeStatus.visible !== false;
      for (const [id, disabled] of [['overlay-minimize-setting', !nativeStatus.enabled || !visible], ['overlay-hide-setting', !nativeStatus.enabled || !visible], ['overlay-restore-setting', !nativeStatus.enabled || visible]]) {
        const control = document.getElementById(id);
        if (control) control.disabled = disabled;
      }
      if (alwaysOnTop) alwaysOnTop.hidden = false;
      preferences.overlayEnabled = Boolean(nativeStatus.enabled);
      preferences.overlayLaunchOnStartup = Boolean(nativeStatus.launchOnStartup);
    } else {
      statusElement.textContent = 'Permission not granted · Android has not allowed FrameForge to draw over other apps.';
      if (help) help.textContent = 'Tap Open Android permission settings, choose FrameForge Studio, and allow “Display over other apps”. Return here and enable the toolbar. You can turn this permission off again in the same system screen.';
      setOverlayFieldsEnabled(false);
      if (enableSwitch) enableSwitch.checked = false;
      if (startupSwitch) startupSwitch.checked = false;
      if (alwaysOnTop) alwaysOnTop.hidden = true;
      preferences.overlayEnabled = false;
      preferences.overlayLaunchOnStartup = false;
    }
  }

  async function refreshNativeStatus() {
    nativePlugin = getAndroidPlugin();
    if (!nativePlugin) { nativeStatus = null; describeOverlayStatus(); return; }
    try { nativeStatus = await nativePlugin.getStatus(); }
    catch (error) {
      nativeStatus = null;
      const el = document.getElementById('overlay-platform-status');
      if (el) el.textContent = `Could not read Android overlay status: ${error?.message || 'native bridge error'}.`;
      setOverlayFieldsEnabled(false);
      return;
    }
    describeOverlayStatus();
  }

  async function updateOverlayOptions() {
    if (!nativePlugin || !nativeStatus?.permissionGranted) return;
    try {
      await nativePlugin.updateOptions({
        widthDp: Number(preferences.overlayWidth),
        alpha: Number(preferences.overlayAlpha) / 100,
        position: preferences.overlayPosition
      });
    } catch (error) { setStatus(`Toolbar setting could not be applied: ${error?.message || 'native error'}`, true); }
  }

  function closeSettings(returnFocus = true) {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.getElementById('settings-button')?.setAttribute('aria-expanded', 'false');
    if (returnFocus) document.getElementById('settings-button')?.focus();
  }

  function openSettings() {
    if (!panel) return;
    panel.hidden = false;
    document.getElementById('settings-button')?.setAttribute('aria-expanded', 'true');
    refreshNativeStatus();
    document.getElementById('theme-setting')?.focus({ preventScroll: true });
  }

  async function handleFullscreen() {
    const button = document.getElementById('fullscreen-setting');
    const native = getAndroidPlugin();
    try {
      const exiting = button?.textContent === 'Exit full screen' || Boolean(document.fullscreenElement);
      if (native?.setFullscreen) await native.setFullscreen({ enabled: !exiting });
      else if (exiting) await document.exitFullscreen?.();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else { setStatus('Full-screen mode is not supported by this browser.', true); return; }
      if (button) button.textContent = exiting ? 'Enter full screen' : 'Exit full screen';
    } catch (error) { setStatus(`Could not change screen mode: ${error?.message || 'request denied by platform'}`, true); }
  }

  async function saveAll() {
    const name = document.getElementById('username-setting')?.value.trim().slice(0, 30) || '';
    try {
      if (name) localStorage.setItem(USER_KEY, name);
      else localStorage.removeItem(USER_KEY);
      persistPreferences();
      applyPreferences();
      await nativePlugin?.setLaunchOnStartup?.({ enabled: Boolean(preferences.overlayLaunchOnStartup) });
      await updateOverlayOptions();
      setStatus('Preferences saved on this device.');
      window.dispatchEvent(new CustomEvent('frameforge-settings-saved'));
    } catch (error) { setStatus(`Could not save all preferences: ${error?.message || 'native bridge error'}`, true); }
  }

  async function restoreDefaults() {
    preferences = { ...DEFAULTS };
    syncForm();
    applyPreferences();
    persistPreferences();
    try {
      await nativePlugin?.setEnabled?.({ enabled: false });
      await nativePlugin?.setLaunchOnStartup?.({ enabled: false });
      nativeStatus = await nativePlugin?.getStatus?.() || nativeStatus;
    } catch (error) { setStatus(`Display defaults restored, but overlay could not be stopped: ${error?.message || 'native error'}`, true); }
    describeOverlayStatus();
    setStatus('Display defaults restored and saved.');
  }

  async function toggleOverlay(enabled) {
    if (!nativePlugin) { describeOverlayStatus(); return; }
    if (enabled && !nativeStatus?.permissionGranted) {
      const checkbox = document.getElementById('overlay-enabled-setting');
      if (checkbox) checkbox.checked = false;
      setStatus('Grant Android overlay permission first, then enable the toolbar.');
      try { await nativePlugin.openPermissionSettings(); }
      catch (error) { setStatus(`Could not open Android permission settings: ${error?.message || 'native error'}`, true); }
      return;
    }
    try {
      if (enabled) await updateOverlayOptions();
      await nativePlugin.setEnabled({ enabled });
      preferences.overlayEnabled = Boolean(enabled);
      persistPreferences();
      nativeStatus = await nativePlugin.getStatus();
      describeOverlayStatus();
      setStatus(enabled ? 'Floating toolbar enabled.' : 'Floating toolbar disabled.');
    } catch (error) {
      const checkbox = document.getElementById('overlay-enabled-setting');
      if (checkbox) checkbox.checked = Boolean(nativeStatus?.enabled);
      setStatus(`Could not ${enabled ? 'enable' : 'disable'} the overlay: ${error?.message || 'native error'}`, true);
    }
  }

  function bindSettings() {
    panel = document.getElementById('settings-panel');
    if (!panel) return;
    syncForm();
    document.getElementById('settings-button')?.addEventListener('click', openSettings);
    document.getElementById('close-settings')?.addEventListener('click', () => closeSettings());
    document.getElementById('save-settings')?.addEventListener('click', saveAll);
    document.getElementById('restore-settings')?.addEventListener('click', restoreDefaults);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel && !panel.hidden) closeSettings();
    });
    panel.querySelectorAll('.settings-nav a').forEach(link => link.addEventListener('click', () => {
      const section = document.querySelector(link.getAttribute('href'));
      if (section?.tagName === 'DETAILS') section.open = true;
      section?.scrollIntoView({ block: 'start', behavior: preferences.reduceMotion ? 'instant' : 'smooth' });
    }));
    document.getElementById('theme-setting')?.addEventListener('change', event => { preferences.theme = event.target.value; applyPreferences(); });
    document.getElementById('accent-setting')?.addEventListener('input', event => { preferences.accent = event.target.value; applyPreferences(); });
    const updateStudio=()=>{preferences.accent=preferences.accentPrimary;syncGradientStudio();applyPreferences()};
    ['accent-primary','accent-secondary','accent-third'].forEach(id=>document.getElementById(id)?.addEventListener('input',e=>{preferences[id.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=e.target.value;if(id==='accent-primary'){const h=document.getElementById('accent-hex'),r=document.getElementById('accent-rgb');if(h)h.value=e.target.value;if(r)r.value=hexRgb(e.target.value)}updateStudio()}));
    document.getElementById('accent-hex')?.addEventListener('change',e=>{if(/^#[0-9a-f]{6}$/i.test(e.target.value)){preferences.accentPrimary=e.target.value;document.getElementById('accent-primary').value=e.target.value;updateStudio()}else e.target.setCustomValidity('Enter a six-digit HEX colour.');});
    document.getElementById('accent-rgb')?.addEventListener('change',e=>{const m=e.target.value.match(/^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*$/);if(m&&m.slice(1).every(x=>+x<256)){preferences.accentPrimary='#'+m.slice(1).map(x=>(+x).toString(16).padStart(2,'0')).join('');document.getElementById('accent-primary').value=preferences.accentPrimary;document.getElementById('accent-hex').value=preferences.accentPrimary;updateStudio()}});
    document.querySelectorAll('input[name="accent-mode"]').forEach(e=>e.addEventListener('change',()=>{preferences.accentMode=e.value;updateStudio()}));document.querySelectorAll('input[name="gradient-direction"]').forEach(e=>e.addEventListener('change',()=>{preferences.gradientDirection=e.value;updateStudio()}));
    document.getElementById('gradient-reverse')?.addEventListener('change',e=>{preferences.gradientReverse=e.target.checked;updateStudio()});document.getElementById('accent-third-enabled')?.addEventListener('change',e=>{preferences.accentThirdEnabled=e.target.checked;updateStudio()});
    document.getElementById('accent-third-position')?.addEventListener('input',e=>{preferences.accentThirdPosition=+e.target.value;updateStudio()});document.getElementById('gradient-intensity')?.addEventListener('input',e=>{preferences.gradientIntensity=+e.target.value;updateStudio()});
    const wheel=document.getElementById('accent-wheel');if(wheel){const pick=(x,y)=>{const hue=((Math.atan2(y,x)*180/Math.PI+360)%360),sat=Math.min(1,Math.hypot(x,y));const color=`hsl(${hue} ${sat*100}% 70%)`;wheel.dataset.hue=String(Math.round(hue)%360);const hueOutput=document.getElementById('accent-wheel-hue');if(hueOutput)hueOutput.textContent=`Hue: ${Math.round(hue)%360}°`;const c=document.createElement('canvas').getContext('2d');c.fillStyle=color;preferences.accentPrimary=c.fillStyle;document.getElementById('accent-primary').value=preferences.accentPrimary;document.getElementById('accent-hex').value=preferences.accentPrimary;document.getElementById('accent-rgb').value=hexRgb(preferences.accentPrimary);const marker=wheel.querySelector('.accent-wheel-indicator');if(marker){marker.style.left=`${50+x*50}%`;marker.style.top=`${50-y*50}%`}updateStudio()};wheel.addEventListener('pointerdown',e=>{wheel.setPointerCapture(e.pointerId);const r=wheel.getBoundingClientRect();pick((e.clientX-r.left-r.width/2)/(r.width/2),(r.height/2-(e.clientY-r.top))/(r.height/2))});wheel.addEventListener('pointermove',e=>{if(e.buttons){const r=wheel.getBoundingClientRect();pick((e.clientX-r.left-r.width/2)/(r.width/2),(r.height/2-(e.clientY-r.top))/(r.height/2))}});wheel.addEventListener('keydown',e=>{if(['ArrowRight','ArrowUp','ArrowLeft','ArrowDown'].includes(e.key)){e.preventDefault();const h=(+(wheel.dataset.hue||0)+(e.key==='ArrowRight'||e.key==='ArrowUp'?1:-1)+360)%360;pick(Math.cos(h*Math.PI/180),Math.sin(h*Math.PI/180))}})}
    document.getElementById('gradient-preset')?.addEventListener('change',e=>{const map={aurora:['#7c5cff','#41e3b2'],sunset:['#ff6b6b','#ffc857'],ocean:['#168aad','#52b7e8'],royal:['#5429a8','#c6a7ff'],neon:['#00f5d4','#ff00e5'],emerald:['#087f5b','#9ef0a8'],lavender:['#9b7ede','#e0aaff'],fire:['#ff3d00','#ffb000']};const p=map[e.target.value];if(p){preferences.accentPrimary=p[0];preferences.accentSecondary=p[1];updateStudio()}});
    document.getElementById('save-custom-preset')?.addEventListener('click',()=>{const name=document.getElementById('custom-preset-name')?.value.trim();if(!name)return;preferences.customPresets=[...preferences.customPresets.filter(p=>p.name!==name),{name,accentPrimary:preferences.accentPrimary,accentSecondary:preferences.accentSecondary,accentThird:preferences.accentThird,accentThirdEnabled:preferences.accentThirdEnabled,gradientDirection:preferences.gradientDirection,gradientReverse:preferences.gradientReverse,gradientIntensity:preferences.gradientIntensity}].slice(-20);persistPreferences();renderCustomPresets()});
    document.getElementById('custom-presets')?.addEventListener('click',e=>{const b=e.target.closest('[data-preset]');if(!b)return;const p=JSON.parse(b.dataset.preset);Object.assign(preferences,p);syncGradientStudio();applyPreferences()});
    document.getElementById('font-scale')?.addEventListener('input', event => { preferences.fontScale = Number(event.target.value); updateRangeLabels(); applyPreferences(); });
    document.getElementById('ui-scale')?.addEventListener('input', event => { preferences.interfaceScale = Number(event.target.value); updateRangeLabels(); applyPreferences(); });
    document.getElementById('high-contrast-setting')?.addEventListener('change', event => { preferences.highContrast = event.target.checked; applyPreferences(); });
    document.getElementById('reduce-motion-setting')?.addEventListener('change', event => { preferences.reduceMotion = event.target.checked; applyPreferences(); });
    document.getElementById('fullscreen-setting')?.addEventListener('click', handleFullscreen);
    document.addEventListener('fullscreenchange', () => {
      const button = document.getElementById('fullscreen-setting');
      if (button && !getAndroidPlugin()) button.textContent = document.fullscreenElement ? 'Exit full screen' : 'Enter full screen';
    });

    document.getElementById('overlay-permission-setting')?.addEventListener('click', async () => {
      try { await nativePlugin?.openPermissionSettings(); }
      catch (error) { setStatus(`Could not open Android permission settings: ${error?.message || 'native error'}`, true); }
    });
    document.getElementById('overlay-enabled-setting')?.addEventListener('change', event => toggleOverlay(event.target.checked));
    document.getElementById('overlay-startup-setting')?.addEventListener('change', async event => {
      const enabled = event.target.checked;
      if (!nativeStatus?.permissionGranted) { event.target.checked = false; setStatus('Allow overlay permission before enabling launch on app startup.'); return; }
      try {
        await nativePlugin.setLaunchOnStartup({ enabled });
        preferences.overlayLaunchOnStartup = enabled;
        persistPreferences();
        nativeStatus = await nativePlugin.getStatus();
        describeOverlayStatus();
        setStatus(enabled ? 'Toolbar will be restored the next time FrameForge opens.' : 'Launch on app startup is off.');
      } catch (error) { event.target.checked = !enabled; setStatus(`Could not update startup preference: ${error?.message || 'native error'}`, true); }
    });
    for (const [id, key, scale] of [['overlay-width-setting', 'overlayWidth', 1], ['overlay-opacity-setting', 'overlayAlpha', 0.01]]) {
      document.getElementById(id)?.addEventListener('input', async event => {
        preferences[key] = Number(event.target.value);
        updateRangeLabels();
        persistPreferences();
        await updateOverlayOptions();
      });
    }
    document.getElementById('overlay-position-setting')?.addEventListener('change', async event => {
      preferences.overlayPosition = allowedPositions.has(event.target.value) ? event.target.value : DEFAULTS.overlayPosition;
      persistPreferences();
      await updateOverlayOptions();
    });
    document.getElementById('overlay-hide-setting')?.addEventListener('click', async () => {
      try { await nativePlugin?.setVisible({ visible: false }); nativeStatus = await nativePlugin.getStatus(); describeOverlayStatus(); setStatus('Toolbar hidden. Use Restore toolbar here or its notification.'); }
      catch (error) { setStatus(`Could not hide toolbar: ${error?.message || 'native error'}`, true); }
    });
    document.getElementById('overlay-restore-setting')?.addEventListener('click', async () => {
      try { await nativePlugin?.setVisible({ visible: true }); nativeStatus = await nativePlugin.getStatus(); describeOverlayStatus(); setStatus('Toolbar restored.'); }
      catch (error) { setStatus(`Could not restore toolbar: ${error?.message || 'native error'}`, true); }
    });
    document.getElementById('overlay-minimize-setting')?.addEventListener('click', async () => {
      try { await nativePlugin?.setMinimized({ minimized: true }); setStatus('Toolbar minimized to its floating icon. Tap the icon to expand it.'); }
      catch (error) { setStatus(`Could not minimize toolbar: ${error?.message || 'native error'}`, true); }
    });
  }

  window.addEventListener('frameforge-overlay-action', event => {
    const action = event.detail?.action;
    if (action === 'assistant') {
      if (location.pathname.endsWith('/index.html') || location.pathname === '/') {
        const composer = document.getElementById('story-command');
        composer?.focus(); composer?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else location.href = 'index.html#story-command';
    } else if (action === 'editor') location.href = 'editor.html';
  });

  applyPreferences();
  document.addEventListener('DOMContentLoaded', bindSettings, { once: true });
  window.addEventListener('focus', refreshNativeStatus);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshNativeStatus(); });
  window.addEventListener('frameforge-settings-saved', () => document.getElementById('username')?.replaceChildren(document.createTextNode(localStorage.getItem(USER_KEY) || 'Guest')));
  window.FrameforgeDisplaySettings = { refreshNativeStatus, getPreferences: () => ({ ...preferences }) };
})();
