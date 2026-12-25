export function fmtTime(value) {
  const total = Math.max(0, Math.round(Number(value) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function fmtDurationLong(totalSeconds) {
  const total = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  return `${m}min`;
}

export function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return char;
    }
  });
}

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function hashHue(text) {
  let hash = 0;
  const value = String(text || '');
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function vibrate(pattern = 8) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {
    /* ignora */
  }
}

let toastTimer = 0;
export function toast(message, options = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = String(message ?? '');
  el.classList.toggle('is-error', options.type === 'error');
  el.classList.add('is-on');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-on'), options.duration || 2600);
}

export function confirmAction(options = {}) {
  const dialog = document.getElementById('confirm-dialog');
  const titleEl = document.getElementById('confirm-title');
  const msgEl = document.getElementById('confirm-message');
  const cancelBtn = document.getElementById('confirm-cancel');
  const okBtn = document.getElementById('confirm-ok');
  if (!dialog) return Promise.resolve(window.confirm(options.message || 'Confirmar?'));
  titleEl.textContent = options.title || 'Confirmar';
  msgEl.textContent = options.message || '';
  okBtn.textContent = options.confirmLabel || 'Confirmar';
  okBtn.classList.toggle('is-danger', options.danger !== false);
  cancelBtn.textContent = options.cancelLabel || 'Cancelar';
  return new Promise((resolve) => {
    let result = false;
    const onClose = () => {
      cleanup();
      resolve(result);
    };
    const onOk = () => {
      result = true;
      dialog.close('ok');
    };
    const onCancel = () => {
      result = false;
      dialog.close('cancel');
    };
    const onBackdrop = (event) => {
      if (event.target === dialog) onCancel();
    };
    const cleanup = () => {
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('click', onBackdrop);
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
    };
    dialog.addEventListener('close', onClose, { once: true });
    dialog.addEventListener('click', onBackdrop);
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  });
}

export function askName(options = {}) {
  const dialog = document.getElementById('name-dialog');
  if (!dialog) return Promise.resolve(window.prompt(options.title || 'Nome') || null);
  const titleEl = document.getElementById('name-dialog-title');
  const hintEl = document.getElementById('name-dialog-hint');
  const input = document.getElementById('name-dialog-input');
  const cancelBtn = document.getElementById('name-dialog-cancel');
  const okBtn = document.getElementById('name-dialog-ok');
  titleEl.textContent = options.title || 'Nome';
  hintEl.textContent = options.hint || '';
  hintEl.hidden = !options.hint;
  input.value = options.value || '';
  input.placeholder = options.placeholder || '';
  input.maxLength = options.maxLength || 80;
  okBtn.textContent = options.confirmLabel || 'Salvar';
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };
    const submit = (event) => {
      event.preventDefault();
      const value = input.value.replace(/\s+/g, ' ').trim();
      if (!value) {
        input.focus();
        return;
      }
      dialog.close('ok');
      finish(value);
    };
    const cancel = () => {
      dialog.close('cancel');
      finish(null);
    };
    const onClose = () => finish(null);
    const onBackdrop = (event) => {
      if (event.target === dialog) cancel();
    };
    const cleanup = () => {
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('click', onBackdrop);
      okBtn.removeEventListener('click', submit);
      cancelBtn.removeEventListener('click', cancel);
    };
    dialog.addEventListener('close', onClose);
    dialog.addEventListener('click', onBackdrop);
    okBtn.addEventListener('click', submit);
    cancelBtn.addEventListener('click', cancel);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 30);
  });
}
