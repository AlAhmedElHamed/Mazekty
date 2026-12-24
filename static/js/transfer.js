// Moving songs out: phone over Wi-Fi, flash drive, cable and Apple Music.

const USB_LIBRARY = 'library';

function openTransfer(tab) {
  if (tab === 'phone') loadPhone();
  if (tab === 'usb') { renderUsbSources(); loadDrives(); followRunningCopy(); followRunningMoods(); }
  if (tab === 'cable') { loadDevices(); followRunningAndroid(); }
}

// ---------- Phone ----------

let mobileUrl = '';

async function loadPhone(ip) {
  const box = $('#qrBox');
  try {
    const data = await api(`/api/mobile/info${ip ? `?ip=${encodeURIComponent(ip)}` : ''}`);
    mobileUrl = data.mobile_url;
    fillSelect($('#syncIpSelect'), data.available_ips.map(x => [x, x]), data.local_ip);
    box.replaceChildren();
    new QRCode(box, { text: mobileUrl, width: 512, height: 512, colorDark: '#10262b', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    box.removeAttribute('title'); // The library puts the address in a tooltip.
  } catch {
    box.replaceChildren(el('p', {}, t('qr_error')));
  }
}

// ---------- Flash drive ----------

let usbSettings = {};
let usbFolder = ''; // A folder picked by hand
const USB_OPTIONS = { mirror: '#usbMirror', audio: '#usbAudio', videos: '#usbVideos', m3u: '#usbM3u', order: '#usbOrder', skip: '#usbSkip' };

function saveUsb(changes) {
  Object.assign(usbSettings, changes);
  post('/api/config', { usb_sync: usbSettings }).catch(() => {});
}

function applyUsbSettings(saved) {
  usbSettings = { ...saved };
  for (const [key, id] of Object.entries(USB_OPTIONS)) if (typeof saved[key] === 'boolean') $(id).checked = saved[key];
  if (saved.folder) $('#usbFolderName').value = saved.folder;
  renderUsbSources();
}

const chosenSources = () => $$('#usbSourceList input:checked').map(b => b.value);

// One tick box per playlist, then one for the whole library.
function sourceRows(chosen) {
  const row = (value, name, files, count) => el('label.check', {}, el('input', { type: 'checkbox', value, checked: chosen.has(value) }),
    mosaic(files), el('span.song-text', {}, el('strong', { dir: 'auto' }, name), el('span', {}, t('count_songs', { n: count }))));
  return [
    ...state.playlists.map(pl => row(pl.id, pl.name, tracksOf(pl), pl.tracks.length)),
    row(USB_LIBRARY, t('car_usb_all_library'), state.library.filter(f => !f.is_video), state.library.length)
  ];
}

function renderUsbSources() {
  $('#usbSourceList').replaceChildren(...sourceRows(new Set(usbSettings.sources || state.playlists.map(p => p.id))));
}

function sendToUsb(playlistId) {
  saveUsb({ sources: [playlistId] });
  openView('sync', 'usb');
}

async function loadDrives() {
  const select = $('#usbDriveSelect');
  try {
    const { drives } = await api('/api/sync/usb-drives');
    const options = drives.map(d => [d.path, `${d.name}${d.name.includes(d.letter) ? '' : ` (${d.letter})`} • ${t('usb_free', { gb: d.free_gb })}`]);
    if (usbFolder) options.unshift([usbFolder, usbFolder]);
    fillSelect(select, options.length ? options : [['', t('usb_no_drive')]]);
    await loadDriveSpace();
  } catch (err) {
    fail(err);
  }
}

const mb = bytes => (bytes / 1048576).toFixed(1);

function usbNote(text, isError = false) {
  const note = $('#usbFeedback');
  note.hidden = !text;
  note.className = `note${isError ? ' error' : ''}`;
  note.textContent = text;
}

function shortList(names, max = 5) {
  const shown = names.slice(0, max).join(state.lang === 'ar' ? '، ' : ', ');
  return names.length > max ? `${shown} ${t('usb_and_more', { n: names.length - max })}` : shown;
}

function usbBusy(busy) {
  $('#btnUsbSync').disabled = busy;
  $('#btnSortMoods').disabled = busy;
  $('#btnUsbCancel').hidden = !busy;
  $('#btnUsbCancel').disabled = false;
  $('#usbProgress').hidden = !busy;
}

function describeResult(r) {
  return [
    t(r.cancelled ? 'usb_cancelled' : 'usb_done', { ...r, mb: mb(r.copied_bytes) }),
    r.elsewhere && t('usb_elsewhere', { n: r.elsewhere }),
    r.failed.length && t('usb_failed_files', { n: r.failed.length, names: shortList(r.failed.map(f => `${f.name} (${f.error})`)) }),
    r.missing.length && t('usb_missing_files', { n: r.missing.length, names: shortList(r.missing) }),
    r.orphans.length && t('usb_orphans', { names: shortList(r.orphans) })
  ].filter(Boolean).join('\n');
}

let following = false;

async function followCopy() {
  if (following) return;
  following = true;
  usbBusy(true);
  try {
    for (;;) {
      const job = await api('/api/sync/usb-drive/status');
      if (job.state === 'running') {
        $('#usbProgressBar').value = job.total_bytes ? job.done_bytes / job.total_bytes : 0;
        $('#usbProgressText').textContent = job.total_files
          ? t('usb_copying', { done: Math.min(job.done_files + 1, job.total_files), total: job.total_files, mb: mb(job.done_bytes), total_mb: mb(job.total_bytes), file: job.current })
          : t('usb_checking');
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      if (job.state === 'error') throw new Error(job.message);
      if (job.result) {
        usbNote(describeResult(job.result), job.result.failed.length > 0);
        playSound(job.result.failed.length ? 'error' : 'success');
      }
      return;
    }
  } finally {
    following = false;
    usbBusy(false);
    loadDrives();
  }
}

async function followRunningCopy() {
  const job = await api('/api/sync/usb-drive/status').catch(() => ({}));
  if (job.state === 'running') followCopy().catch(err => usbNote(err.message, true));
}

async function copyToUsb() {
  const sources = chosenSources();
  const drive = $('#usbDriveSelect').value;
  if (!drive) return usbNote(t('usb_pick_drive'), true);
  if (!sources.length) return usbNote(t('usb_pick_source'), true);
  usbNote('');
  const button = $('#btnUsbSync');
  button.disabled = true;
  const request = {
    drive_path: drive,
    folder_name: $('#usbFolderName').value.trim() || 'Mazekty',
    include_library: sources.includes(USB_LIBRARY),
    playlist_ids: sources.filter(id => id !== USB_LIBRARY),
    include_audio: $('#usbAudio').checked,
    include_videos: $('#usbVideos').checked,
    create_m3u: $('#usbM3u').checked,
    preserve_order: $('#usbOrder').checked,
    mirror: $('#usbMirror').checked,
    skip_existing: $('#usbSkip').checked
  };
  try {
    const plan = await post('/api/sync/usb-drive/plan', request);
    if (!plan.fits) throw new Error(t('usb_no_space', { need: mb(plan.copy_bytes), free: mb(plan.free_bytes + plan.delete_bytes) }));
    if (plan.delete > 0) {
      const names = plan.delete_names.slice(0, 10).map(n => `• ${n}`);
      if (plan.delete > 10) names.push(t('usb_and_more', { n: plan.delete - 10 }));
      const yes = await askConfirm({ title: t('usb_delete_title'), text: [t('usb_confirm_delete', { n: plan.delete }), ...names].join('\n'), okLabel: t('btn_continue') });
      if (!yes) return;
    }
    await post('/api/sync/usb-drive', { ...request, confirm_deletes: plan.delete > 0 });
    await followCopy();
  } catch (err) {
    playSound('error');
    usbNote(err.message, true);
  } finally {
    button.disabled = false;
  }
}

// ---------- Cable and Apple Music ----------

async function loadDevices() {
  const list = $('#devicesList');
  try {
    const { devices } = await api('/api/sync/devices');
    if (!devices.length) {
      return list.replaceChildren(emptyState('cable', t('cable_none'), t('cable_hint')));
    }
    list.replaceChildren(...devices.map(d => el('div.device', {},
      el('span.tool-icon', {}, icon('phone')),
      el('span.song-text', {}, el('strong', { dir: 'auto' }, d.name), el('span', {}, d.platform === 'ios' ? 'iPhone / iPad' : 'Android')),
      d.platform !== 'ios' ? el('button.btn.small.primary', { type: 'button', onclick: () => chooseForAndroid(d) }, t('btn_send_songs'))
        : state.config.os_name === 'macOS' ? el('button.btn.small.primary', { type: 'button', onclick: e => syncIphone(e.currentTarget) }, t('btn_send_songs'))
          : el('button.btn.small', { type: 'button', onclick: () => openView('sync', 'phone') }, t('btn_use_qr')),
      d.platform === 'ios' && state.config.os_name !== 'macOS' && el('p.muted', {}, t('iphone_mac_only')))));
  } catch (err) {
    fail(err);
  }
}

function syncIphone(button) {
  withBusy(button, async () => {
    const data = await post('/api/sync/trigger-ios');
    if (data.success === false) throw new Error(data.message);
    notify(t('finder_opened'), 'success');
  });
}

function androidNote(text, isError = false) {
  const note = $('#androidFeedback');
  note.hidden = !text;
  note.className = `note${isError ? ' error' : ''}`;
  note.textContent = text;
}

function chooseForAndroid(device) {
  const list = el('div.checks', {}, ...sourceRows(new Set(state.prefs.android || state.playlists.map(p => p.id))));
  const videos = el('input', { type: 'checkbox', checked: state.prefs.android_videos === true });
  openDialog({
    title: t('android_title', { name: device.name }), text: t('android_sub'), okLabel: t('btn_send_songs'),
    body: el('div.panel-body', {}, list, el('label.switch', {}, videos, el('span', {}, t('car_usb_include_videos')))),
    submit: async () => {
      const sources = $$('input:checked', list).map(b => b.value);
      if (!sources.length) throw new Error(t('usb_pick_source'));
      savePrefs({ android: sources, android_videos: videos.checked });
      await post('/api/sync/android', {
        device_id: device.id, playlist_ids: sources.filter(id => id !== USB_LIBRARY),
        include_library: sources.includes(USB_LIBRARY), include_videos: videos.checked
      });
      androidNote('');
      followAndroid().catch(err => { playSound('error'); androidNote(err.message, true); });
    }
  });
}

let followingAndroid = false;

async function followAndroid() {
  if (followingAndroid) return;
  followingAndroid = true;
  $('#btnAndroidCancel').disabled = false;
  $('#androidProgress').hidden = false;
  try {
    for (;;) {
      const job = await api('/api/sync/android/status');
      if (job.state === 'running') {
        $('#androidProgressBar').value = job.total_bytes ? job.done_bytes / job.total_bytes : 0;
        $('#androidProgressText').textContent = job.total_files
          ? t('usb_copying', { done: Math.min(job.done_files + 1, job.total_files), total: job.total_files, mb: mb(job.done_bytes), total_mb: mb(job.total_bytes), file: job.current })
          : t('usb_checking');
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      if (job.state === 'error') throw new Error(job.message);
      if (job.result) {
        const r = job.result;
        androidNote([
          t(r.cancelled ? 'android_cancelled' : 'android_done', { ...r, mb: mb(r.copied_bytes) }),
          r.failed.length && t('usb_failed_files', { n: r.failed.length, names: shortList(r.failed.map(f => `${f.name} (${f.error})`)) }),
          r.missing.length && t('usb_missing_files', { n: r.missing.length, names: shortList(r.missing) })
        ].filter(Boolean).join('\n'), r.failed.length > 0);
        playSound(r.failed.length ? 'error' : 'success');
      }
      return;
    }
  } finally {
    followingAndroid = false;
    $('#androidProgress').hidden = true;
  }
}

async function followRunningAndroid() {
  const job = await api('/api/sync/android/status').catch(() => ({}));
  if (job.state === 'running') followAndroid().catch(err => androidNote(err.message, true));
}

// Only a Mac has the Music app; elsewhere the songs are copied to the computer's Music folder.
function renderAppleTexts() {
  const mac = state.config.os_name === 'macOS';
  $('#appleTitle').textContent = t(mac ? 'apple_title' : 'folder_title');
  $('#appleSub').textContent = t(mac ? 'apple_sub' : 'folder_sub');
  $('#appleNameLabel').textContent = t(mac ? 'playlist_name_label' : 'folder_name_label');
  setButton($('#btnAppleAll'), mac ? 'music' : 'folder', t(mac ? 'btn_sync_all_playlist' : 'btn_copy_all'));
}

async function addAllToApple(button) {
  const name = $('#applePlaylist').value.trim() || 'Mazekty';
  const n = state.library.filter(f => !f.is_video).length;
  const mac = state.config.os_name === 'macOS';
  if (!await askConfirm({ title: t(mac ? 'apple_title' : 'folder_title'), text: t(mac ? 'apple_confirm' : 'folder_confirm', { n, name }), okLabel: t('btn_continue'), danger: false })) return;
  withBusy(button, async () => {
    const data = await post('/api/sync/apple-music-all', { playlist_name: name });
    if (data.total && !data.added_count) throw new Error(t(mac ? 'apple_failed' : 'folder_failed'));
    notify(t(mac ? 'apple_added' : 'folder_added', { n: data.added_count, name: data.playlist }), 'success');
  });
}

function initTransfer() {
  initMoods();
  $('#syncIpSelect').addEventListener('change', e => loadPhone(e.target.value));
  $('#btnCopyMobileUrl').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(mobileUrl);
      notify(t('link_copied'), 'success');
    } catch {
      openDialog({ title: t('btn_copy_link'), body: el('input.input', { type: 'text', value: mobileUrl, readOnly: true, dir: 'ltr' }) });
    }
  });

  $('#usbSourceList').addEventListener('change', () => saveUsb({ sources: chosenSources() }));
  for (const [key, id] of Object.entries(USB_OPTIONS)) $(id).addEventListener('change', e => saveUsb({ [key]: e.target.checked }));
  $('#usbFolderName').addEventListener('change', e => saveUsb({ folder: e.target.value.trim() }));
  $('#btnRefreshUsb').addEventListener('click', e => withBusy(e.currentTarget, loadDrives));
  $('#btnBrowseUsb').addEventListener('click', async () => {
    const { folder } = await post('/api/select-folder?save=false').catch(() => ({}));
    if (!folder) return;
    usbFolder = folder;
    await loadDrives();
    $('#usbDriveSelect').value = folder;
    moodNote('');
    loadDriveSpace();
  });
  $('#btnUsbSync').addEventListener('click', copyToUsb);
  $('#btnUsbCancel').addEventListener('click', e => { e.currentTarget.disabled = true; post('/api/sync/usb-drive/cancel').catch(fail); });

  $('#btnRefreshDevices').addEventListener('click', e => withBusy(e.currentTarget, loadDevices));
  $('#btnAndroidCancel').addEventListener('click', e => { e.currentTarget.disabled = true; post('/api/sync/android/cancel').catch(fail); });
  $('#btnAppleAll').addEventListener('click', e => addAllToApple(e.currentTarget));
}
