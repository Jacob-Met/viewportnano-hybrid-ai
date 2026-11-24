import type { UIActions } from '../contracts';

export function bindShaderEditor(
  panel: HTMLElement,
  apply: UIActions['shader'],
  signal: AbortSignal
) {
  const editor = panel.querySelector('textarea')!;
  const gutter = panel.querySelector('pre')!;
  const output = panel.querySelector('output')!;
  const jump = panel.querySelector<HTMLButtonElement>('.error-jump')!;
  const compileButton = panel.querySelector<HTMLButtonElement>('[data-act="compile"]')!;
  compileButton.title = 'Compile shader (Ctrl / Cmd + Enter)';
  compileButton.setAttribute('aria-keyshortcuts', 'Control+Enter Meta+Enter');
  let errorLines: number[] = [];
  let active = 0;
  const refreshGutter = () => {
    const count = editor.value.split('\n').length;
    const numbers = Array.from({ length: count }, (_, i) => String(i + 1));
    if (!errorLines.length) gutter.textContent = numbers.join('\n');
    else {
      const lines = document.createDocumentFragment();
      for (let i = 0; i < count; i++) {
        const node = document.createElement('span');
        node.textContent = numbers[i] + (i + 1 < count ? '\n' : '');
        if (errorLines.includes(i + 1)) node.className = 'bad-line';
        lines.append(node);
      }
      gutter.replaceChildren(lines);
    }
    gutter.scrollTop = editor.scrollTop;
  };
  const clearDiagnostics = () => {
    errorLines = [];
    active = 0;
    jump.hidden = true;
    output.textContent = '';
    editor.removeAttribute('aria-invalid');
  };
  function activate(index: number) {
    if (!errorLines.length) return;
    active = (index + errorLines.length) % errorLines.length;
    const line = errorLines[active]!;
    const sourceLines = editor.value.split('\n');
    const start = sourceLines
      .slice(0, line - 1)
      .reduce((n, previous) => n + previous.length + 1, 0);
    editor.focus({ preventScroll: true });
    editor.setSelectionRange(start, start + sourceLines[line - 1]!.length);
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight);
    const y = (line - 1) * lineHeight;
    if (y < editor.scrollTop || y + lineHeight > editor.scrollTop + editor.clientHeight)
      editor.scrollTop = Math.max(0, y - editor.clientHeight * 0.4);
    jump.textContent = 'Line ' + line;
    jump.hidden = false;
  }
  function compile() {
    const result = apply(editor.value);
    clearDiagnostics();
    if (result.ok) output.textContent = 'Compiled';
    else {
      output.textContent = result.log;
      editor.setAttribute('aria-invalid', 'true');
      const count = editor.value.split('\n').length;
      const found = Array.from(result.log.matchAll(/ERROR:\s*\d+:(\d+):/gi), (m) => Number(m[1]));
      if (result.line) found.unshift(result.line);
      errorLines = Array.from(new Set(found.filter((n) => n >= 1 && n <= count)));
      activate(0);
    }
    refreshGutter();
  }
  jump.addEventListener('click', () => activate(active), { signal });
  editor.addEventListener(
    'input',
    () => {
      clearDiagnostics();
      refreshGutter();
    },
    { signal }
  );
  editor.addEventListener(
    'scroll',
    () => {
      gutter.scrollTop = editor.scrollTop;
    },
    { signal }
  );
  panel.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (!e.repeat) compile();
      } else if (e.key === 'F8' && errorLines.length) {
        e.preventDefault();
        activate(active + (e.shiftKey ? -1 : 1));
      }
    },
    { signal }
  );
  return {
    compile,
    setSource(source: string) {
      if (source === editor.value) return;
      editor.value = source;
      clearDiagnostics();
      refreshGutter();
    },
  };
}
