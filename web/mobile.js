const buildsElement = document.getElementById('builds');
const refreshButton = document.getElementById('refresh');
const toastElement = document.getElementById('toast');
const installButton = document.getElementById('install-pwa');
let deferredInstallPrompt = null;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const formatBytes = (bytes) => {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString();
};

const toast = (message) => {
  toastElement.textContent = message;
  toastElement.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    toastElement.hidden = true;
  }, 3000);
};

const api = async (path) => {
  const response = await fetch(path);
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.ok === false) {
    const error = new Error(payload?.error?.message || `HTTP ${response.status}`);
    error.code = payload?.error?.code || `HTTP_${response.status}`;
    error.detail = payload?.error?.detail || null;
    throw error;
  }
  return payload;
};

const render = (builds) => {
  if (builds.length === 0) {
    buildsElement.innerHTML = `<p class="empty">No hay builds publicadas todavía.</p>`;
    return;
  }

  buildsElement.innerHTML = builds
    .map((build) => {
      const title = `${build.label || build.package || 'Build'} · ${build.versionName || '—'}`;
      const recommended = build.abi === 'arm64-v8a' || build.abi === 'universal';
      return `<article class="build-card">
        <div class="build-head">
          <div>
            <div class="build-title">${escapeHtml(title)}</div>
            <div class="build-sub">${escapeHtml(build.package || '—')}</div>
          </div>
          <span class="badge ${recommended ? 'strong' : ''}">vc${escapeHtml(
            build.versionCode ?? '—'
          )}</span>
        </div>
        <div class="badges">
          <span class="badge">${escapeHtml(build.abi)}</span>
          <span class="badge">${escapeHtml(formatBytes(build.size))}</span>
          <span class="badge">${escapeHtml(formatDate(build.createdAt))}</span>
          ${recommended ? '<span class="badge strong">recomendado</span>' : ''}
        </div>
        ${build.notes ? `<p class="hint">${escapeHtml(build.notes)}</p>` : ''}
        <div class="build-actions">
          <a class="button" href="/apk/${encodeURIComponent(build.id)}${
            build.projectId ? `?project=${encodeURIComponent(build.projectId)}` : ''
          }">Descargar APK</a>
        </div>
      </article>`;
    })
    .join('');
};

const load = async () => {
  buildsElement.innerHTML = `<p class="empty">Cargando builds…</p>`;
  try {
    const payload = await api('/api/builds?limit=20');
    render(payload.data || []);
  } catch (error) {
    buildsElement.innerHTML = `<p class="empty"><strong>${escapeHtml(
      error.code || 'ERROR'
    )}</strong><br>${escapeHtml(error.message || 'No se pudieron cargar los builds.')}</p>`;
  }
};

refreshButton.addEventListener('click', load);

if (installButton) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.hidden = false;
  });
  installButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } finally {
      deferredInstallPrompt = null;
      installButton.hidden = true;
    }
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installButton.hidden = true;
    toast('App instalada.');
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}

load();
