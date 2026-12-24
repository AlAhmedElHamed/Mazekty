// Pages, settings, updates and the live connection. Runs last and starts everything.

const PRO_VIEWS = ['studio', 'sync'];
const tabs = { library: 'songs', sync: 'phone' };

// ---------- Pages ----------

function openView(view, tab) {
  if (PRO_VIEWS.includes(view) && !requirePro(() => openView(view, tab))) return;
  showNow(false);
  $$('.view').forEach(v => { v.hidden = v.id !== `view-${view}`; });
  $$('#nav button').forEach(b => {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (tab) tabs[view] = tab;
  if (tabs[view]) showTab(view, tabs[view]);
  if (view === 'sync') openTransfer(tabs.sync);
  if (view === 'home') updateComposer();
  if (view === 'home' && !tasks.size) urlInput.focus({ preventScroll: true });
  $('#stage').scrollTop = 0;
}

// ---------- Settings ----------

function setLanguage(lang) {
  state.lang = LANGUAGES[lang] ? lang : 'ar';
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  $('#langSelect').value = state.lang;
  applyTexts();
  renderComposer();
  tasks.forEach(({ item }) => renderTask(item));
  renderQueue();
  renderScheduled(scheduled);
  renderLibrary();
  renderAppleTexts();
  drawStudio();
  setPro(state.isPro, state.licenseId);
  showCookies();
  showUpdate();
}

function setLook({ mode, accent }) {
  const root = document.documentElement;
  if (mode) root.dataset.theme = mode;
  if (accent) root.dataset.accent = accent;
  $$('#themePicker button').forEach(b => mark(b, b.dataset.themeMode === root.dataset.theme));
  $$('#accentPicker button').forEach(b => mark(b, b.dataset.accentName === root.dataset.accent));
  drawSeek();
  function mark(button, on) {
    button.setAttribute('aria-checked', on);
    button.tabIndex = on ? 0 : -1;
  }
}

function applyConfig(config) {
  state.config = config;
  state.folder = config.download_folder || '';
  state.prefs = { ...config.ui_prefs };
  $('#folderPath').textContent = state.folder;
  $('#soundToggle').checked = state.prefs.sound !== false;
  $('#moodEnglish').checked = state.prefs.mood_english === true;
  // The first design had other colours; both of its warm and default ones became mango.
  const accent = $(`[data-accent-name="${CSS.escape(config.theme_accent || '')}"]`) ? config.theme_accent : 'mango';
  setLook({ mode: ['dark', 'oled', 'light'].includes(config.theme_mode) ? config.theme_mode : 'dark', accent });
  setVolume(state.prefs.volume ?? 100);
  state.isPro = config.is_pro === true;
  state.licenseId = config.license_id;
  setLanguage(config.language);
  applyUsbSettings(config.usb_sync || {});
}

const saveConfig = changes => post('/api/config', changes).catch(fail);

function openFolder() {
  post('/api/open-folder').catch(fail);
}

async function changeFolder() {
  try {
    const { folder } = await post('/api/select-folder');
    if (!folder) return;
    state.folder = folder;
    $('#folderPath').textContent = folder;
    loadLibrary();
  } catch (err) {
    fail(err);
  }
}

// ---------- YouTube cookies ----------

let cookiesOn = false;

function showCookies() {
  const status = $('#cookiesStatus');
  status.textContent = t(cookiesOn ? 'cookies_on' : 'cookies_off');
  status.classList.toggle('on', cookiesOn);
  $('#btnCookiesDelete').hidden = !cookiesOn;
}

async function loadCookies() {
  cookiesOn = (await api('/api/cookies/status').catch(() => ({}))).enabled === true;
  showCookies();
}

async function sendCookies(name, value) {
  const form = new FormData();
  form.append(name, value);
  await api('/api/cookies/upload', { method: 'POST', form });
  notify(t('cookies_on'), 'success');
  await loadCookies();
}

// ---------- Updates ----------

const update = { step: 'idle', version: '', percent: 0 };

function showUpdate() {
  const ready = update.step !== 'idle' && update.step !== 'latest' && update.step !== 'unreachable';
  $('#updateBanner').hidden = !ready || update.dismissed === true;
  $('#updateTitle').textContent = update.step === 'ready' ? t('upd_ready') : t('upd_available', { v: update.version });
  $('#updateHint').textContent = {
    checking: t('upd_checking'), latest: t('upd_latest'), unreachable: t('upd_check_failed'),
    available: t('upd_available', { v: update.version }), ready: t('upd_ready')
  }[update.step] || '';
  $$('.js-update').forEach(b => {
    b.hidden = !ready;
    b.disabled = update.step === 'downloading' || update.step === 'restarting';
    b.textContent = update.step === 'downloading' ? t('upd_downloading', { p: Math.round(update.percent) })
      : t(update.step === 'ready' || update.step === 'restarting' ? 'btn_restart' : 'btn_update_now');
  });
}

function setUpdate(changes) {
  Object.assign(update, changes);
  showUpdate();
}

async function checkUpdate() {
  if (['downloading', 'ready', 'restarting'].includes(update.step)) return;
  try {
    const data = await api('/api/update/check');
    $('#versionLabel').textContent = `v${data.current_version}`;
    setUpdate(data.update_available ? { step: 'available', version: data.latest_version, dismissed: false }
      : { step: data.latest_version ? 'latest' : 'unreachable' });
  } catch {
    setUpdate({ step: 'unreachable' });
  }
}

async function runUpdate() {
  try {
    if (update.step === 'ready') {
      setUpdate({ step: 'restarting' });
      await post('/api/update/apply');
    } else {
      setUpdate({ step: 'downloading', percent: 0 });
      await post('/api/update/download');
    }
  } catch (err) {
    updateFailed(err.message);
  }
}

function updateFailed(why) {
  setUpdate({ step: 'available' });
  notify(t('upd_failed', { why }), 'error');
}

// ---------- Live connection ----------

let scheduled = [];

const events = {
  init_state(m) {
    queuePaused = m.is_paused === true;
    setQueue(m.items || []);
    scheduled = m.scheduled || [];
    renderScheduled(scheduled);
  },
  scheduled(m) { scheduled = m.items; renderScheduled(scheduled); },
  playlists_changed(m) { setPlaylists(m.playlists); },
  queue_paused() { queuePaused = true; },
  queue_resumed() { queuePaused = false; },
  items_queued(m) { m.items.forEach(renderTask); },
  item_started(m) { updateTask(m.item_id, { status: 'downloading', title: m.title, percent: 0 }); },
  progress(m) { updateTask(m.item_id, { status: m.status, percent: m.percent, speed: m.speed }); },
  item_completed(m) { finished(m, { status: 'completed', title: m.title, file: m.file }); },
  item_skipped(m) { finished(m, { status: 'skipped', existing_file: m.existing_file }); },
  item_error(m) { updateTask(m.item_id, { status: 'error', error: m.error }); playSound('error'); },
  item_cancelled(m) { updateTask(m.item_id, { status: 'cancelled' }); },
  items_cleared(m) { m.cleared_ids.forEach(removeTask); },
  stats_reset() { setQueue([]); },
  update_available(m) { setUpdate({ step: 'available', version: m.latest_version }); },
  update_progress(m) { setUpdate({ step: 'downloading', percent: m.percent }); },
  update_downloaded() { setUpdate({ step: 'ready', dismissed: false }); },
  update_error(m) { updateFailed(m.error); }
};

let refreshTimer = null;

function finished(m, changes) {
  updateTask(m.item_id, changes);
  if (changes.status === 'completed') playSound('success');
  clearTimeout(refreshTimer); // A playlist finishes many songs at once: read the folder once.
  refreshTimer = setTimeout(loadLibrary, 600);
}

function removeTask(id) {
  tasks.get(id)?.node.remove();
  tasks.delete(id);
}

function connect() {
  const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  let alive;
  socket.onopen = () => {
    $('#offlineBar').hidden = true;
    alive = setInterval(() => socket.send('ping'), 25000);
  };
  socket.onmessage = e => {
    if (e.data === 'pong') return;
    const message = JSON.parse(e.data);
    if (!events[message.event]) return;
    events[message.event](message);
    if (message.event !== 'progress' && !message.event.startsWith('update_')) renderQueue();
  };
  socket.onclose = () => {
    clearInterval(alive);
    $('#offlineBar').hidden = false;
    setTimeout(connect, 2000);
  };
}

// ---------- Start ----------

function initSettings() {
  fillSelect($('#langSelect'), Object.entries(LANGUAGES));
  $('#langSelect').addEventListener('change', e => { setLanguage(e.target.value); saveConfig({ language: state.lang }); });
  $('#soundToggle').addEventListener('change', e => { savePrefs({ sound: e.target.checked }); playSound('success'); });
  $('#themePicker').addEventListener('click', e => {
    const mode = e.target.dataset.themeMode;
    if (mode) { setLook({ mode }); saveConfig({ theme_mode: mode }); }
  });
  $('#accentPicker').addEventListener('click', e => {
    const accent = e.target.dataset.accentName;
    if (accent) { setLook({ accent }); saveConfig({ theme_accent: accent }); }
  });
  $$('.js-open-folder').forEach(b => b.addEventListener('click', openFolder));
  $('#btnChangeFolder').addEventListener('click', changeFolder);
  $('#btnEnterSerial').addEventListener('click', () => askSerial(t('license_dialog_desc')));

  $('#btnCookiesFile').addEventListener('click', () => $('#cookiesFile').click());
  $('#cookiesFile').addEventListener('change', e => {
    if (e.target.files[0]) sendCookies('file', e.target.files[0]).catch(fail);
    e.target.value = '';
  });
  $('#btnCookiesPaste').addEventListener('click', () => askText({
    title: t('setting_cookies_title'), multiline: true, okLabel: t('btn_save_tags'), submit: text => sendCookies('raw_text', text)
  }));
  $('#btnCookiesDelete').addEventListener('click', async () => {
    if (!await askConfirm({ title: t('btn_delete'), text: t('cookies_delete_text'), okLabel: t('btn_delete') })) return;
    await post('/api/cookies/delete').catch(fail);
    loadCookies();
  });

  $('#btnCheckUpdate').addEventListener('click', () => { setUpdate({ step: 'checking' }); checkUpdate(); });
  $('#btnUpdateDismiss').addEventListener('click', () => setUpdate({ dismissed: true }));
  $$('.js-update').forEach(b => b.addEventListener('click', runUpdate));
}

async function start() {
  $('#nav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) openView(b.dataset.view); });
  $$('[data-tabs]').forEach(bar => bar.addEventListener('click', e => {
    if (e.target.dataset.tab) openView(bar.dataset.tabs, e.target.dataset.tab);
  }));
  initSettings();
  initDownload();
  initVoice();
  initLibrary();
  initPlayer();
  initTransfer();

  applyConfig(await api('/api/config').catch(() => ({})));
  placeDownloads();
  openView('home');
  connect();
  loadLibrary();
  loadPlaylists();
  loadCookies();
  followRunningLibraryJob();
  setTimeout(checkUpdate, 3000);
}

start();
