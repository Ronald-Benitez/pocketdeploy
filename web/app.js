const state = {
  builds: [],
  devices: [],
  projects: [],
  projectId: null,
  deviceError: null,
  selectedSerial: null,
  config: null,
};

const elements = {
  serverUrl: document.getElementById('server-url'),
  projectSelect: document.getElementById('project-select'),
  builds: document.getElementById('builds'),
  buildsCount: document.getElementById('builds-count'),
  devices: document.getElementById('devices'),
  devicesCount: document.getElementById('devices-count'),
  refresh: document.getElementById('refresh'),
  modal: document.getElementById('modal'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  modalClose: document.getElementById('modal-close'),
  toast: document.getElementById('toast'),
};

const projectQuery = (prefix = '?') =>
  state.projectId ? `${prefix}project=${encodeURIComponent(state.projectId)}` : '';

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
  return date.toLocaleString();
};

const basename = (value) => String(value || '').split(/[\\/]/).pop();

const button = (label, action, options = {}) =>
  `<button class="button ${options.variant || ''}" type="button" data-action="${action}"${
    options.disabled ? ' disabled' : ''
  }${options.title ? ` title="${escapeHtml(options.title)}"` : ''}>${escapeHtml(label)}</button>`;

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.ok === false) {
    const details = payload?.error || {};
    const error = new Error(details.message || `HTTP ${response.status}`);
    error.code = details.code || `HTTP_${response.status}`;
    error.detail = details.detail || null;
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

const toast = (message) => {
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 3200);
};

const openModal = (title, html) => {
  elements.modalTitle.textContent = title;
  elements.modalBody.innerHTML = html;
  elements.modal.hidden = false;
  elements.modalClose.focus();
};

const closeModal = () => {
  elements.modal.hidden = true;
  elements.modalBody.innerHTML = '';
};

const renderChecks = (checks) => {
  if (!Array.isArray(checks) || checks.length === 0) return '';
  return `<div class="check-list">${checks
    .map(
      (check) => `<div class="check ${escapeHtml(check.status)}">
        <div class="check-head"><span>${escapeHtml(check.label)}</span><span>${escapeHtml(
          check.status.toUpperCase()
        )}</span></div>
        <div class="check-detail">${escapeHtml(check.detail || '')}</div>
        ${
          check.recommendation
            ? `<div class="check-detail">→ ${escapeHtml(check.recommendation)}</div>`
            : ''
        }
      </div>`
    )
    .join('')}</div>`;
};

const renderDiagnosis = (diagnosis) => {
  if (!diagnosis) return '';
  return `<div class="check-list"><div class="check fail">
    <div class="check-head"><span>${escapeHtml(diagnosis.title || diagnosis.code)}</span><span>${escapeHtml(
      diagnosis.code || 'ERROR'
    )}</span></div>
    ${diagnosis.detail ? `<div class="check-detail">${escapeHtml(diagnosis.detail)}</div>` : ''}
    ${
      diagnosis.recommendation
        ? `<div class="check-detail">→ ${escapeHtml(diagnosis.recommendation)}</div>`
        : ''
    }
    ${
      diagnosis.steps?.length
        ? `<div class="check-detail">${diagnosis.steps
            .map((step) => `• ${escapeHtml(step)}`)
            .join('<br>')}</div>`
        : ''
    }
  </div></div>`;
};

const showError = (error) => {
  const checks = error.payload?.data?.checks;
  const diagnosis = error.payload?.data?.diagnosis;
  openModal(
    'Error',
    `<p><strong>${escapeHtml(error.code || 'ERROR')}</strong></p>
     <p class="hint">${escapeHtml(error.message || 'Error desconocido.')}</p>
     ${error.detail ? `<pre>${escapeHtml(error.detail)}</pre>` : ''}
     ${renderDiagnosis(diagnosis)}
     ${renderChecks(checks)}`
  );
};

const selectedDevice = () => {
  const ready = state.devices.filter((device) => device.state === 'device');
  return ready.find((device) => device.serial === state.selectedSerial) || ready[0] || null;
};

const renderBuilds = () => {
  const device = selectedDevice();
  elements.buildsCount.textContent = `${state.builds.length} build(s)`;

  if (state.builds.length === 0) {
    elements.builds.innerHTML = `<p class="empty">No hay builds registrados.
      <br><code>pocketdeploy add &lt;apk&gt;</code></p>`;
    return;
  }

  elements.builds.innerHTML = state.builds
    .map((build) => {
      const title = `${build.label || build.package || 'Build'} · ${build.versionName || '—'}`;
      const installTitle = device
        ? `Instalar en ${device.serial}`
        : 'Conecta un dispositivo por USB';
      return `<article class="build-card" data-build-id="${escapeHtml(build.id)}">
        <div class="build-head">
          <div>
            <div class="build-title">${escapeHtml(title)}</div>
            <div class="build-sub">${escapeHtml(build.package || '—')} · ${escapeHtml(build.abi)}</div>
          </div>
          <span class="badge strong">vc${escapeHtml(build.versionCode ?? '—')}</span>
        </div>
        <div class="badges">
          <span class="badge">${escapeHtml(build.abi)}</span>
          <span class="badge">${escapeHtml(formatBytes(build.size))}</span>
          <span class="badge">${escapeHtml(build.channel || '—')}</span>
          <span class="badge">${escapeHtml(formatDate(build.createdAt))}</span>
        </div>
        <div class="build-meta">
          <span>ID <strong>${escapeHtml(build.id)}</strong></span>
          <span>Archivo <strong>${escapeHtml(basename(build.path))}</strong></span>
          <span>SHA-256 <strong>${escapeHtml((build.sha256 || '').slice(0, 12))}…</strong></span>
        </div>
        ${build.notes ? `<p class="hint">${escapeHtml(build.notes)}</p>` : ''}
        <div class="build-actions">
          ${button('Instalar', 'install', {
            disabled: !device,
            title: installTitle,
          })}
          ${
            device?.miui
              ? button('Instalar (auto)', 'install-auto', {
                  variant: 'secondary',
                  disabled: !device,
                  title: 'Pulsa el diálogo visible de MIUI si aparece',
                })
              : ''
          }
          <a class="button secondary" href="/apk/${encodeURIComponent(build.id)}${projectQuery()}">Descargar</a>
          ${button('QR', 'qr', { variant: 'ghost' })}
        </div>
      </article>`;
    })
    .join('');
};

const renderDevices = () => {
  elements.devicesCount.textContent = `${state.devices.length} conectado(s)`;

  if (state.deviceError) {
    elements.devices.innerHTML = `<p class="empty"><strong>${escapeHtml(
      state.deviceError.code || 'ERROR'
    )}</strong><br>${escapeHtml(state.deviceError.message || 'No se pudieron leer los dispositivos.')}
      <br><button class="button secondary" type="button" data-action="refresh-devices">Reintentar</button></p>`;
    return;
  }

  if (state.devices.length === 0) {
    elements.devices.innerHTML = `<p class="empty">No hay dispositivos conectados.
      <br>Activa la depuración USB y conecta el teléfono.
      <br><button class="button secondary" type="button" data-action="refresh-devices">Reintentar</button></p>`;
    return;
  }

  elements.devices.innerHTML = state.devices
    .map((device) => {
      const ready = device.state === 'device';
      const selected = ready && device.serial === state.selectedSerial;
      const app = device.app
        ? `${device.app.versionName || '—'} (vc${device.app.versionCode ?? '—'})`
        : '—';
      return `<article class="device-card ${selected ? 'selected' : ''}" data-serial="${escapeHtml(
        device.serial
      )}">
        <div class="device-head">
          <div>
            <div class="device-title">${escapeHtml(device.model || 'Dispositivo')} · ${escapeHtml(
              device.serial
            )}</div>
            <div class="device-sub">${escapeHtml(device.manufacturer || '')} ${
              device.android ? `· Android ${escapeHtml(device.android)}` : ''
            }</div>
          </div>
          <span class="badge ${ready ? 'strong' : ''}">${escapeHtml(device.state)}</span>
        </div>
        <div class="badges">
          <span class="badge">${escapeHtml(device.abi || '—')}</span>
          ${device.miui ? `<span class="badge">MIUI ${escapeHtml(device.miui)}</span>` : ''}
          <span class="badge">app ${escapeHtml(app)}</span>
        </div>
        ${
          ready
            ? `<div class="device-actions">
                ${button('Doctor', 'doctor', { variant: 'secondary' })}
                ${button('Captura', 'screenshot', { variant: 'secondary' })}
                ${button('Logs', 'logs', { variant: 'secondary' })}
                ${button('Lanzar', 'launch', { variant: 'secondary' })}
              </div>`
            : `<p class="hint">Estado ${escapeHtml(device.state)}. Revisa la autorización de depuración.</p>`
        }
      </article>`;
    })
    .join('');
};

const installBuild = async (build, options = {}) => {
  const device = selectedDevice();
  if (!device) {
    toast('Conecta y selecciona un dispositivo.');
    return;
  }
  const autoAccept = Boolean(options.autoAccept);

  openModal(
    'Instalar build',
    `<p>Instalando <strong>${escapeHtml(build.versionName || build.id)}</strong> en
     <strong>${escapeHtml(device.serial)}</strong>…</p>
     <p class="hint">${
       autoAccept
         ? 'Auto-aceptado activo: PocketDeploy pulsará el diálogo visible de MIUI. Mantén la pantalla desbloqueada.'
         : 'Si MIUI pide confirmación, revisa la pantalla del teléfono o usa Instalar (auto).'
     }</p>`
  );

  try {
    const payload = await api(`/api/devices/${encodeURIComponent(device.serial)}/install`, {
      method: 'POST',
      body: JSON.stringify({ buildId: build.id, project: state.projectId, autoAccept }),
    });
    closeModal();
    const install = payload.data?.install;
    const verification = install?.verification;
    if (verification && verification.verified === false) {
      openModal(
        'Instalación con aviso',
        `<p class="hint">adb reportó éxito, pero la verificación del paquete falló (${escapeHtml(
          verification.reason || 'desconocida'
        )}).</p>
         <p>Esperado: vc${escapeHtml(verification.expectedVersionCode ?? '—')} · instalado: vc${escapeHtml(
           verification.versionCode ?? '—'
         )}</p>`
      );
    } else {
      toast(install?.ok ? 'Instalado.' : 'La instalación terminó.');
    }
    await load();
  } catch (error) {
    showError(error);
  }
};

const showQR = (build) => {
  openModal(
    'QR de descarga',
    `<div class="qr-wrap">
      <img src="/qr/${encodeURIComponent(build.id)}.svg" alt="QR para descargar ${
        escapeHtml(build.versionName || build.id)
      }">
      <p class="hint">Escanea con el teléfono personal. La descarga queda autenticada por el token.</p>
      <p class="url-box">${escapeHtml(build.versionName || '—')} · ${escapeHtml(
        build.abi
      )} · vc${escapeHtml(build.versionCode ?? '—')}</p>
      <a class="button" href="/apk/${encodeURIComponent(build.id)}">Descargar en este equipo</a>
    </div>`
  );
};

const runDoctor = async (serial) => {
  openModal('Doctor', `<p>Comprobando ${escapeHtml(serial)}…</p>`);
  try {
    const payload = await api(`/api/devices/${encodeURIComponent(serial)}/doctor`, {
      method: 'POST',
      body: JSON.stringify({ project: state.projectId }),
    });
    openModal(
      `Doctor · ${serial}`,
      renderChecks(payload.data?.checks) || '<p class="empty">Sin comprobaciones.</p>'
    );
  } catch (error) {
    showError(error);
  }
};

const runLogs = async (serial) => {
  openModal('Logs', `<p>Cargando logcat de ${escapeHtml(serial)}…</p>`);
  try {
    const payload = await api(`/api/devices/${encodeURIComponent(serial)}/logcat?lines=300`);
    openModal(
      `Logs · ${serial}`,
      `<pre>${escapeHtml(payload.data?.lines || payload.data?.stderr || 'Sin salida.')}</pre>`
    );
  } catch (error) {
    showError(error);
  }
};

const runLaunch = async (serial) => {
  try {
    await api(`/api/devices/${encodeURIComponent(serial)}/launch`, {
      method: 'POST',
      body: JSON.stringify({ project: state.projectId }),
    });
    toast('App lanzada.');
  } catch (error) {
    showError(error);
  }
};

const loadDevices = async () => {
  try {
    const payload = await api(`/api/devices${projectQuery()}`);
    state.devices = payload.data || [];
    state.deviceError = null;
  } catch (error) {
    state.devices = [];
    state.deviceError = { code: error.code, message: error.message, detail: error.detail };
  }

  const ready = state.devices.filter((device) => device.state === 'device');
  if (!ready.some((device) => device.serial === state.selectedSerial)) {
    state.selectedSerial = ready[0]?.serial || null;
  }
};

const renderProjects = () => {
  if (!elements.projectSelect) return;
  elements.projectSelect.innerHTML = state.projects
    .map(
      (project) =>
        `<option value="${escapeHtml(project.id)}"${
          project.id === state.projectId ? ' selected' : ''
        }>${escapeHtml(project.name || project.id)}</option>`
    )
    .join('');
  elements.projectSelect.hidden = state.projects.length === 0;
};

const load = async () => {
  try {
    const [config, projectsPayload] = await Promise.all([
      api('/api/config'),
      api('/api/projects'),
    ]);
    state.config = config;
    state.projects = projectsPayload.data || [];
    if (!state.projects.some((project) => project.id === state.projectId)) {
      state.projectId = state.projects[0]?.id || null;
    }
    renderProjects();

    const [builds] = await Promise.all([
      api(`/api/builds${projectQuery()}`),
    ]);
    state.builds = builds.data || [];
    elements.serverUrl.textContent = `${config.lanUrl} · v${config.version} · ${state.projects.length} proyecto(s)`;
    await loadDevices();
    renderBuilds();
    renderDevices();
  } catch (error) {
    showError(error);
  }
};

elements.builds.addEventListener('click', (event) => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  const card = event.target.closest('[data-build-id]');
  const build = state.builds.find((entry) => entry.id === card?.dataset.buildId);
  if (!build) return;
  if (action === 'install') installBuild(build);
  if (action === 'install-auto') installBuild(build, { autoAccept: true });
  if (action === 'qr') showQR(build);
});

elements.devices.addEventListener('click', (event) => {
  const actionButton = event.target.closest('[data-action]');
  const card = event.target.closest('[data-serial]');
  const serial = card?.dataset.serial;

  if (actionButton) {
    const action = actionButton.dataset.action;
    if (action === 'refresh-devices') {
      loadDevices().then(() => {
        renderBuilds();
        renderDevices();
      });
      return;
    }
    if (!serial) return;
    if (action === 'doctor') runDoctor(serial);
    if (action === 'screenshot') {
      window.open(`/api/devices/${encodeURIComponent(serial)}/screenshot`, '_blank');
    }
    if (action === 'logs') runLogs(serial);
    if (action === 'launch') runLaunch(serial);
    return;
  }

  if (serial) {
    state.selectedSerial = serial;
    renderBuilds();
    renderDevices();
  }
});

elements.refresh.addEventListener('click', load);
elements.projectSelect?.addEventListener('change', (event) => {
  state.projectId = event.target.value || null;
  state.selectedSerial = null;
  load();
});
elements.modalClose.addEventListener('click', closeModal);
elements.modal.addEventListener('click', (event) => {
  if (event.target === elements.modal) closeModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.modal.hidden) closeModal();
});

load();
