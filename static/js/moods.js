// The songs already on the flash drive: its space, and sorting them into one folder per mood.

const MOOD_TEXTS = {
  party: 'mood_party', love: 'mood_love', sad: 'mood_sad', calm: 'mood_calm',
  workout: 'mood_workout', faith: 'mood_faith', mixed: 'mood_mixed'
};
const MOODS = Object.keys(MOOD_TEXTS);
const moodName = (mood, lang = state.lang) => (I18N[lang] || I18N.en)[MOOD_TEXTS[mood]];
const gb = bytes => (bytes / 1073741824).toFixed(1);

let moodSongs = [];   // { path, name, mood, sure, placed, changed }
let moodFilter = '';  // '' for all, 'unsure', or a mood
let moodDrive = '';
let followingMoods = false;

const pickedDrive = () => $('#usbDriveSelect').value;

function moodNote(text, isError = false) {
  const note = $('#moodFeedback');
  note.hidden = !text;
  note.className = `note${isError ? ' error' : ''}`;
  note.textContent = text;
}

// ---------- Space ----------

async function loadDriveSpace() {
  const drive = pickedDrive();
  const box = $('#driveSpace');
  if (!drive) { box.hidden = true; return; }
  try {
    const info = await post('/api/sync/moods/overview', { drive_path: drive });
    if (drive !== pickedDrive()) return;
    renderDriveSpace(info);
  } catch (err) {
    if (drive !== pickedDrive()) return;
    box.hidden = true;
    moodNote(err.message, true);
  }
}

function renderDriveSpace(info) {
  const other = Math.max(0, info.used - info.song_bytes);
  const part = (kind, bytes) => el(`span.space-${kind}`, { style: `width:${info.total ? bytes / info.total * 100 : 0}%` });
  const label = (kind, key, bytes) => el('li', {}, el(`i.space-${kind}`), t(key, { gb: gb(bytes) }));
  $('#spaceText').textContent = t('usb_space', { used: gb(info.used), total: gb(info.total), free: gb(info.free) });
  $('#spaceBar').replaceChildren(part('songs', info.song_bytes), part('other', other));
  $('#spaceLegend').replaceChildren(
    label('songs', 'usb_space_songs', info.song_bytes), label('other', 'usb_space_other', other), label('free', 'usb_space_free', info.free));

  $('#driveSongs').textContent = info.songs ? t('usb_on_drive', { n: info.songs }) : t('usb_no_songs');
  $('#driveMoods').replaceChildren(...MOODS.filter(m => info.moods[m]).map(m => el('span.chip', {}, `${moodName(m)} ${info.moods[m]}`)));
  $('#moodFoldersLine').hidden = !info.in_folders;
  $('#moodFoldersText').textContent = t('mood_include', { n: info.in_folders });
  if (!info.in_folders) $('#moodFolders').checked = false;
  $('#btnSortMoods').disabled = !info.songs;
  $('#btnUndoMoods').hidden = !info.can_undo;
  $('#btnUndoMoods').dataset.count = info.can_undo;
  $('#driveSpace').hidden = false;
}

// ---------- Listening ----------

function moodsBusy(busy) {
  $('#moodProgress').hidden = !busy;
  $('#btnCancelMoods').hidden = !busy;
  $('#btnCancelMoods').disabled = false;
  for (const id of ['#btnSortMoods', '#btnUndoMoods', '#btnUsbSync', '#usbDriveSelect']) $(id).disabled = busy;
}

async function followMoodScan() {
  if (followingMoods) return;
  followingMoods = true;
  moodsBusy(true);
  try {
    for (;;) {
      const job = await api('/api/sync/moods/status');
      if (job.state === 'running') {
        $('#moodProgressBar').value = job.total ? job.done / job.total : 0;
        $('#moodProgressText').textContent = job.total
          ? t('mood_listening', { done: Math.min(job.done + 1, job.total), total: job.total, file: job.current }) : t('usb_checking');
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      if (job.state === 'error') throw new Error(job.message);
      if (job.state === 'cancelled') return moodNote(t('mood_stopped'));
      if (job.state === 'done') openMoodReview(job.result);
      return;
    }
  } finally {
    followingMoods = false;
    moodsBusy(false);
  }
}

async function sortByMood() {
  const drive = pickedDrive();
  if (!drive) return;
  moodNote('');
  try {
    await post('/api/sync/moods/scan', { drive_path: drive, include_folders: $('#moodFolders').checked });
    await followMoodScan();
  } catch (err) {
    moodNote(err.message, true);
  }
}

async function followRunningMoods() {
  const job = await api('/api/sync/moods/status').catch(() => ({}));
  if (job.state === 'running') followMoodScan().catch(err => moodNote(err.message, true));
}

// ---------- Review ----------

function openMoodReview({ drive_path, songs }) {
  moodDrive = drive_path;
  moodSongs = songs;
  moodFilter = songs.some(s => !s.sure) ? 'unsure' : '';
  $('#moodEnglishLine').hidden = state.lang === 'en';
  renderMoodFilters();
  renderMoodRows();
  showMoodReview(true);
}

function showMoodReview(open) {
  $('#moodReview').hidden = !open;
  $('#driveCard').hidden = open;
  $('#copyCard').hidden = open;
  $('#stage').scrollTop = 0;
}

const inMoodFilter = s => !moodFilter || (moodFilter === 'unsure' ? !s.sure : s.mood === moodFilter);

function renderMoodFilters() {
  const count = Object.fromEntries(MOODS.map(m => [m, moodSongs.filter(s => s.mood === m).length]));
  const unsure = moodSongs.filter(s => !s.sure).length;
  const options = [
    (unsure || moodFilter === 'unsure') && ['unsure', t('mood_unsure', { n: unsure })],
    ['', t('mood_all', { n: moodSongs.length })],
    ...MOODS.filter(m => count[m] || moodFilter === m).map(m => [m, `${moodName(m)} (${count[m]})`])
  ].filter(Boolean);
  $('#moodFilters').replaceChildren(...options.map(([value, label]) => el('button.chip', {
    type: 'button', 'aria-pressed': String(value === moodFilter),
    onclick: () => { moodFilter = value; renderMoodFilters(); renderMoodRows(); }
  }, label)));
  setButton($('#btnApplyMoods'), 'folder', t('btn_apply_moods', { n: moodSongs.length }));
}

// A changed song stays in the list until another filter is opened, so rows do not jump away.
function renderMoodRows() {
  const rows = moodSongs.filter(inMoodFilter).map(song => {
    const { title } = songInfo(song);
    const select = el('select.select', {
      'aria-label': t('mood_of', { name: title }),
      onchange: e => {
        Object.assign(song, { mood: e.target.value, sure: true, changed: true });
        renderMoodFilters();
      }
    });
    fillSelect(select, MOODS.map(m => [m, moodName(m)]), song.mood);
    return el('div.row.mood-row', {}, coverImg({ name: song.name, has_cover: false }), songText(song), select);
  });
  $('#moodRows').replaceChildren(...(rows.length ? rows : [el('p.muted', {}, t('mood_none_here'))]));
}

async function applyMoods() {
  const english = $('#moodEnglish').checked;
  const names = Object.fromEntries(MOODS.map(m => [m, moodName(m, english ? 'en' : state.lang)]));
  const counts = MOODS.map(m => [m, moodSongs.filter(s => s.mood === m).length]).filter(([, n]) => n);
  const yes = await askConfirm({
    title: t('mood_confirm_title'),
    text: [...counts.map(([m, n]) => `• ${names[m]}: ${t('count_songs', { n })}`), '', t('mood_confirm_text')].join('\n'),
    okLabel: t('btn_continue'), danger: false
  });
  if (!yes) return;
  await withBusy($('#btnApplyMoods'), async () => {
    const result = await post('/api/sync/moods/apply', {
      drive_path: moodDrive, names,
      moods: Object.fromEntries(moodSongs.map(s => [s.path, s.mood])),
      changed: moodSongs.filter(s => s.changed).map(s => s.path)
    });
    showMoodReview(false);
    moodNote([
      result.moved ? t('mood_done', { n: result.moved }) : !result.failed.length && t('mood_nothing'),
      result.failed.length && t('mood_failed', { n: result.failed.length, names: shortList(result.failed.map(f => `${f.name} (${f.error})`)) })
    ].filter(Boolean).join('\n'), result.failed.length > 0);
    playSound(result.failed.length ? 'error' : 'success');
  });
  loadDrives();
}

async function undoMoods() {
  const button = $('#btnUndoMoods');
  const yes = await askConfirm({ title: t('mood_undo_title'), text: t('mood_undo_text', { n: button.dataset.count }), okLabel: t('btn_undo_moods'), danger: false });
  if (!yes) return;
  await withBusy(button, async () => {
    const result = await post('/api/sync/moods/undo', { drive_path: pickedDrive() });
    moodNote([
      t('mood_undone', { n: result.moved }),
      result.failed.length && t('mood_failed', { n: result.failed.length, names: shortList(result.failed.map(f => `${f.name} (${f.error})`)) })
    ].filter(Boolean).join('\n'), result.failed.length > 0);
  });
  loadDrives();
}

function initMoods() {
  $('#usbDriveSelect').addEventListener('change', () => { moodNote(''); loadDriveSpace(); });
  $('#btnSortMoods').addEventListener('click', sortByMood);
  $('#btnUndoMoods').addEventListener('click', undoMoods);
  $('#btnCancelMoods').addEventListener('click', e => { e.currentTarget.disabled = true; post('/api/sync/moods/cancel').catch(fail); });
  $('#btnMoodBack').addEventListener('click', () => showMoodReview(false));
  $('#btnApplyMoods').addEventListener('click', applyMoods);
  $('#moodEnglish').addEventListener('change', e => savePrefs({ mood_english: e.target.checked }));
}
