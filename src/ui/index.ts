import { bindShaderEditor } from './shader-editor';
import { createRail, type RailSpec } from './rail';
import { attachViewportInput } from './navigation';
import { materialDefaults, materialValue } from '../materials';
import {
  DEFAULT_PARAMS,
  SCENES,
  type UIActions,
  type UIView,
  type ParamKey,
  type SceneId,
  type RoutingMode,
  type MaterialId,
  type MaterialKey,
  type SceneState,
} from '../contracts';
import './style.css';

const parameters: RailSpec[] = [
  ['exposure', 'Exposure', 0.2, 2.5],
  ['roughness', 'Roughness', 0, 1],
  ['metalness', 'Metalness', 0, 1],
  ['wetness', 'Wetness', 0, 1],
  ['lightWarmth', 'Warmth', 0, 1],
  ['fog', 'Fog density', 0, 1],
  ['bloom', 'Bloom', 0, 1],
];
const shortNames = ['Shrine', 'Reactor', 'Alpine', 'Lab'];
const modes: [RoutingMode, string][] = [
  ['prefer_on_device', 'Auto hybrid'],
  ['only_on_device', 'On-device'],
  ['only_in_cloud', 'Cloud'],
];
const button = (id: string, label: string, shortcut = '') =>
  `<button type="button" data-act="${id}">${label}${shortcut ? ` <kbd>${shortcut}</kbd>` : ''}</button>`;

export function createUI(root: HTMLElement, actions: UIActions): UIView {
  const events = new AbortController();
  const listener = { signal: events.signal };
  root.classList.add('vn');
  root.innerHTML = `
    <canvas class="stage" aria-label="Interactive 3D viewport"></canvas>
    <header class="topbar">
      <div class="brand"><i aria-hidden="true"><b></b><b></b><b></b></i><strong>Viewport<span>Nano</span></strong></div>
      <span class="workspace">LOOK DEVELOPMENT &nbsp;/&nbsp; STUDIO</span>
      <div class="toptools">
        <button type="button" class="air" data-act="offline" aria-pressed="false" title="Toggle Airplane Mode (O)"><i></i><span>Airplane mode</span></button>
        <button type="button" data-act="inspector" aria-expanded="false" aria-controls="vn-panel">Inspector</button>
        <button type="button" class="export-button" data-act="exports" aria-expanded="false" aria-controls="vn-export">Export <span aria-hidden="true"></span></button>
      </div>
    </header>
    <section class="scene-id"><div class="scene-kicker"><i></i> SCENE <b class="code">01</b> <span>/ 04</span></div><h1></h1><p></p><small class="orbit-hint">Drag to orbit <em>/</em> Scroll to dolly</small></section>
    <nav class="scenes" aria-label="Scene library">${SCENES.map((s, i) => `<button type="button" data-scene="${s.id}" title="${s.subtitle} (${i + 1})"><b>${s.code}</b><span>${shortNames[i]}</span></button>`).join('')}</nav>
    <div class="compareline" hidden role="slider" tabindex="0" aria-label="Before and after split" aria-valuemin="0" aria-valuemax="100"><span>BEFORE</span><b>‹ ›</b><small class="split-percent">50%</small><span>AFTER</span></div>
    <div class="viewtools">${button('compare', 'Compare', 'Space')}${button('shader', 'GLSL')}${button('undo', '↶')}${button('redo', '↷')}</div>
    <aside class="panel" id="vn-panel" hidden><div class="panelhead"><strong>Inspector</strong>${button('close', '×')}</div>
      <div class="material-scope" hidden><h2>Selected material</h2><div><strong></strong>${button('clear-selection', 'Scene controls')}</div></div>
      <h2 class="surface-heading">Surface &amp; lighting</h2><div class="material-rails"></div><h2 class="global-heading" hidden>Scene settings</h2><div class="rails"></div>
      <h2>Viewport</h2><div class="seg">${button('wire', 'Wireframe', 'W')}${button('rotate', 'Auto-orbit')}</div>
      <h2>Inference preference</h2><div class="seg routes">${modes.map(([v, label]) => `<button type="button" data-mode="${v}">${label}</button>`).join('')}</div><p class="route-policy"></p><p class="detail"></p><output class="route-proof" aria-label="Last edit source">No edit yet</output><p class="selection" hidden></p><h2>Render telemetry</h2><dl class="stats"><dt>Frame / CPU</dt><dd data-stat="time">—</dd><dt>Triangles</dt><dd data-stat="tris">—</dd><dt>Submitted frames</dt><dd data-stat="submitted">—</dd><dt>Render buffer</dt><dd data-stat="size">—</dd><dt>Quality</dt><dd data-stat="quality">—</dd></dl>
    </aside>
    <aside class="exports" id="vn-export" hidden><h2>Export scene</h2>${[
      ['glb', '3D model', '.glb'],
      ['png', 'Studio image', '.png'],
      ['html', 'Standalone viewer', '.html'],
    ]
      .map(
        ([f, label, ext]) =>
          `<button type="button" data-export="${f}">${label}<b>${ext}</b></button>`
      )
      .join('')}</aside>
    <section class="editor" hidden aria-label="GLSL editor"><div class="panelhead"><strong>GLSL editor</strong>${button('close', '×')}</div><label class="sr" for="vn-code">Shader source</label><div class="source"><pre aria-hidden="true"></pre><textarea id="vn-code" spellcheck="false" aria-describedby="vn-compile-log"></textarea></div><div class="compile"><div class="diagnostic"><button type="button" class="error-jump" hidden title="Go to shader error (F8, Shift + F8)" aria-keyshortcuts="F8 Shift+F8"></button><output id="vn-compile-log" aria-live="polite"></output></div>${button('compile', 'Compile shader')}</div></section>
    <div class="command"><output class="message" role="status" hidden></output><form><span class="prompt-icon" aria-hidden="true">›</span><input aria-label="Scene prompt" placeholder="Try ‘warmer light and wetter stone’" maxlength="2000" autocomplete="off"><button type="submit" aria-label="Apply scene prompt">Apply <b>↵</b></button></form></div>
    <footer><span class="backend"><i></i><b>Initializing</b></span><span class="metric"></span><span class="revision">REV 000</span></footer>`;
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const canvas = $<HTMLCanvasElement>('.stage');
  const editor = $<HTMLTextAreaElement>('.source textarea');
  const prompt = $<HTMLInputElement>('form input');
  const defaultPrompt = prompt.placeholder;
  const btn = (name: string) => $(`[data-act="${name}"]`);
  const press = (name: string, on: boolean) => btn(name).setAttribute('aria-pressed', String(on));
  for (const name of ['compare', 'wire', 'rotate']) press(name, false);
  btn('undo').title = 'Undo edit (Ctrl / ⌘ Z)';
  btn('redo').title = 'Redo edit (Ctrl / ⌘ Shift Z)';
  btn('undo').setAttribute('aria-label', 'Undo edit');
  btn('redo').setAttribute('aria-label', 'Redo edit');
  root
    .querySelectorAll('[data-act="close"]')
    .forEach((b) => b.setAttribute('aria-label', 'Close panel'));
  const panels = { inspector: $('.panel'), exports: $('.exports'), shader: $('.editor') };
  const close = () => {
    for (const [key, panel] of Object.entries(panels)) {
      panel.hidden = true;
      btn(key).setAttribute('aria-expanded', 'false');
    }
  };
  const show = (key: keyof typeof panels) => {
    const opening = panels[key].hidden;
    close();
    panels[key].hidden = !opening;
    btn(key).setAttribute('aria-expanded', String(opening));
    if (opening && key === 'shader') editor.focus();
  };
  let offline = false,
    comparing = false,
    wire = false,
    rotating = false,
    split = 0.5;
  let mode: RoutingMode = 'prefer_on_device';
  const divider = $('.compareline');
  const setSplit = (v: number) => {
    split = Math.max(0.02, Math.min(0.98, v));
    divider.style.left = split * 100 + '%';
    divider.setAttribute('aria-valuenow', String(Math.round(split * 100)));
    $('.split-percent').textContent = Math.round(split * 100) + '%';
    actions.split(split);
  };
  function setRouting(selected: RoutingMode, airplane: boolean) {
    offline = airplane;
    mode = airplane ? 'only_on_device' : selected;
    press('offline', offline);
    $('.route-policy').textContent=offline ? 'Airplane mode: no cloud requests.' : {
      prefer_on_device:'Exact edits compile locally. A resident model handles eligible edits; complex requests can go straight to cloud.',
      only_on_device:'Use a resident model or the local compiler. No cloud requests.',
      only_in_cloud:'Send prompt edits to Firebase AI Logic. If cloud is unavailable, the scene stays unchanged.',
    }[mode];
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
      button.disabled = offline && button.dataset.mode !== 'only_on_device';
    });
  }
  setRouting(mode, offline);
  const shaderEditor = bindShaderEditor(panels.shader, actions.shader, events.signal);
  function dispatch(name: string) {
    switch (name) {
      case 'inspector':
      case 'exports':
      case 'shader':
        show(name);
        break;
      case 'close':
        close();
        break;
      case 'clear-selection':
        actions.clearSelection?.();
        break;
      case 'offline':
        setRouting(offline ? 'prefer_on_device' : 'only_on_device', !offline);
        actions.offline(offline);
        break;
      case 'compare':
        comparing = !comparing;
        press(name, comparing);
        divider.hidden = !comparing;
        actions.compare(comparing);
        if (comparing) setSplit(split);
        break;
      case 'wire':
        wire = !wire;
        press(name, wire);
        actions.wireframe(wire);
        break;
      case 'rotate':
        rotating = !rotating;
        press(name, rotating);
        actions.autoRotate(rotating);
        break;
      case 'undo':
        actions.undo();
        break;
      case 'redo':
        actions.redo();
        break;
      case 'compile':
        shaderEditor.compile();
        break;
    }
  }
  root.addEventListener(
    'click',
    (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button');
      if (!b) {
        if (!panels.exports.hidden) close();
        return;
      }
      if (b.dataset.scene) actions.scene(b.dataset.scene as SceneId);
      else if (b.dataset.act) dispatch(b.dataset.act);
      else if (b.dataset.mode) {
        setRouting(b.dataset.mode as RoutingMode, offline);
        actions.mode(mode);
      } else if (b.dataset.export) {
        actions.export(b.dataset.export as 'html' | 'png' | 'glb');
        close();
      }
    },
    listener
  );
  let appliedSource = '';
  $('form').addEventListener(
    'submit',
    (e) => {
      e.preventDefault();
      const text = prompt.value.trim();
      if (!text) return;
      let command = text;
      const fence = String.fromCharCode(96).repeat(3);
      if (
        editor.value !== appliedSource &&
        /\b(fix|repair|typo)\b/i.test(text) &&
        !text.includes(fence)
      ) {
        command += '\n' + fence + 'glsl\n' + editor.value + '\n' + fence;
      }
      actions.prompt(command);
      prompt.value = '';
    },
    listener
  );
  const rails = new Map<ParamKey, (n: number) => void>();
  let materialTarget: MaterialId | null = null;
  let displayedState: SceneState | undefined;
  let selection: string | null = null;
  const isFactor = (key: ParamKey): key is MaterialKey =>
    key === 'roughness' || key === 'metalness';
  const paintRails = () => {
    if (!displayedState) return;
    for (const [key, paint] of rails) {
      paint(
        materialTarget && isFactor(key)
          ? materialValue(displayedState, materialTarget, key)
          : displayedState.params[key]
      );
    }
  };
  const paintSelection = () => {
    $('.selection').textContent = selection ? 'Selected · ' + selection : '';
    $('.selection').hidden = !selection || !!materialTarget;
  };
  for (const spec of parameters) {
    const key = spec[0];
    const { element, update } = createRail(
      spec,
      (changed, value, gesture) => {
        if (materialTarget && isFactor(changed))
          actions.material?.(materialTarget, changed, value, gesture);
        else actions.param(changed, value, gesture);
      },
      events.signal,
      () =>
        materialTarget && isFactor(key)
          ? materialDefaults(materialTarget)[key]
          : DEFAULT_PARAMS[key]
    );
    $(isFactor(key) ? '.material-rails' : '.rails').append(element);
    rails.set(spec[0], update);
  }
  divider.addEventListener(
    'pointerdown',
    (e) => {
      divider.setPointerCapture(e.pointerId);
    },
    listener
  );
  divider.addEventListener(
    'pointermove',
    (e) => {
      if (divider.hasPointerCapture(e.pointerId)) {
        const r = canvas.getBoundingClientRect();
        setSplit((e.clientX - r.left) / r.width);
      }
    },
    listener
  );
  divider.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setSplit(split + (e.key === 'ArrowLeft' ? -0.01 : 0.01));
      }
    },
    listener
  );
  attachViewportInput(
    canvas,
    { orbit: actions.orbit, zoom: actions.zoom, select: actions.select, begin: close },
    events.signal
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        close();
        return;
      }
      if ((e.target as Element)?.closest('textarea,input,[contenteditable]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch(e.shiftKey ? 'redo' : 'undo');
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.code === 'Space' && (e.target as Element)?.closest('button,[role="slider"]')) return;
      if (/^[1-4]$/.test(e.key)) actions.scene(SCENES[Number(e.key) - 1]!.id);
      else if (e.code === 'Space') {
        e.preventDefault();
        dispatch('compare');
      } else if (e.key.toLowerCase() === 'o') dispatch('offline');
      else if (e.key.toLowerCase() === 'w') dispatch('wire');
    },
    listener
  );
  let capabilityLabel = 'Initializing',
    messageTimer: ReturnType<typeof setTimeout> | undefined;
  return {
    canvas,
    setRouting,
    setMaterialTarget(id) {
      if (id === materialTarget) return;
      materialTarget = id;
      $('.material-scope').hidden = !id;
      $('.surface-heading').hidden = !!id;
      $('.global-heading').hidden = !id;
      $('.material-scope strong').textContent = id ? materialDefaults(id).label : '';
      prompt.placeholder = id ? 'Try ‘make this rougher’' : defaultPrompt;
      paintRails();
      paintSelection();
      if (id && panels.inspector.hidden) show('inspector');
    },
    updateState(state, revision) {
      const scene = SCENES.find((s) => s.id === state.scene)!;
      $('.code').textContent = scene.code;
      $('h1').textContent = scene.name;
      $('.scene-id p').textContent = scene.subtitle;
      root
        .querySelectorAll<HTMLElement>('[data-scene]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scene === scene.id)));
      displayedState = state;
      paintRails();
      $('.revision').textContent = 'REV ' + String(revision).padStart(3, '0');
    },
    updateTelemetry(m, ai) {
      const cadence = m.activity === 'idle' ? 'IDLE' : m.activity === 'paused' ? 'PAUSED' : Math.round(m.fps) + ' FPS';
      $('.metric').textContent = cadence + '  /  ' + m.drawCalls + ' DRAWS';
      $('.metric').title =
        m.renderer + ' · ' + m.cpuMs.toFixed(2) + ' ms CPU · ' + m.width + ' × ' + m.height;
      $('.backend b').textContent = ai
        ? ai.label + ' · ' + Math.round(ai.latencyMs) + ' ms' + (ai.costUSD === 0 ? ' · $0.00' : '')
        : capabilityLabel;
      const label = ai ? (ai.speculative ? 'PREVIEW  /  ' : 'LAST EDIT  /  ') + ai.label + '  ·  ' + Math.round(ai.latencyMs) + ' ms' : 'LAST EDIT  /  No prompt edit yet';
      const proof = $('.route-proof');
      if (proof.textContent !== label) proof.textContent = label;
      proof.dataset.backend = ai?.backend ?? '';
      $('.backend').classList.toggle('cloud', ai?.backend === 'firebase-cloud');
      if (!panels.inspector.hidden) {
        $('[data-stat="time"]').textContent =
          m.frameMs.toFixed(1) + ' / ' + m.cpuMs.toFixed(2) + ' ms';
        $('[data-stat="tris"]').textContent = m.triangles.toLocaleString('en-US');
        $('[data-stat="submitted"]').textContent = m.submittedFrames?.toLocaleString('en-US') ?? '—';
        $('[data-stat="size"]').textContent = m.width + ' × ' + m.height;
        $('[data-stat="quality"]').textContent = m.quality;
      }
    },
    setCapabilities(c) {
      capabilityLabel = c.label;
      $('.backend b').textContent = c.label;
      $('.detail').textContent = c.detail;
    },
    setStatus(message, busy = false) {
      const el = $('.message');
      clearTimeout(messageTimer);
      el.textContent = message;
      el.hidden = !message;
      $('form').setAttribute('aria-busy', String(busy));
      if (message && !busy)
        messageTimer = setTimeout(() => {
          el.hidden = true;
        }, 4500);
    },
    setShader(source) {
      appliedSource = source;
      shaderEditor.setSource(source);
    },
    setSelection(name) {
      selection = name;
      paintSelection();
    },
    dispose() {
      clearTimeout(messageTimer);
      events.abort();
      root.replaceChildren();
      root.classList.remove('vn');
    },
  };
}
