// The songs on the flash drive: its space, sorting them into one folder per mood, and copying the
// songs of the library that are not there yet straight into those folders.

const MOOD_TEXTS = {
  party: 'mood_party', love: 'mood_love', sad: 'mood_sad', calm: 'mood_calm',
  workout: 'mood_workout', faith: 'mood_faith', mixed: 'mood_mixed'
};
const MOODS = Object.keys(MOOD_TEXTS);
const VIDEOS = 'videos';  // the folder of the library's videos, which have no mood
const moodName = (mood, lang = state.lang) => (I18N[lang] || I18N.en)[MOOD_TEXTS[mood] || 'folder_videos'];
const gb = bytes => (bytes / 1073741824).toFixed(1);

let moodSongs = [];   // { path, name, mood, sure, placed, changed }, and when copying { size, off }
let moodFilter = '';  // '' for all, 'unsure', or a mood
let moodDrive = '';
let moodCopy = null;  // { free } while the list holds songs to copy, null while it holds songs to sort
let missingCheck = 0;
let followingMoods = false;

const sizeText = bytes => bytes >= 1073741824 ? t('size_gb', { n: gb(bytes) }) : t('size_mb', { n: Math.ceil(bytes / 1048576) });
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
    loadMissing(drive);
  } catch (err) {
    if (drive !== pickedDrive()) return;
    box.hidden = true;
    moodNote(err.message, true);
  }
}

// Songs of the library that are not on the drive. Reading a full drive takes a moment, so this comes after the rest.
async function loadMissing(drive) {
  const check = ++missingCheck;
  const box = $('#missingBox');
  const show = (text, count = 0) => {
    $('#missingText').textContent = text;
    $('#btnCopyMissing').hidden = !count;
    box.classList.toggle('quiet', !count);
    $('#btnSortMoods').classList.toggle('primary', !count);
    box.hidden = !text;
  };
  if (!state.library.length) return show('');
  show(t('missing_checking'));
  try {
    const { count, videos, bytes } = await post('/api/sync/moods/missing', { drive_path: drive });
    const key = !videos ? 'missing_n' : count ? 'missing_both' : 'missing_videos';
    if (check === missingCheck) show(count + videos ? t(key, { n: count, videos, size: sizeText(bytes) }) : t('missing_none'), count + videos);
  } catch {
    if (check === missingCheck) show('');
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
  if (info.videos) $('#driveMoods').append(el('span.chip', {}, `${moodName(VIDEOS)} ${info.videos}`));
  $('#moodFoldersLine').hidden = !info.in_folders;
  $('#moodFoldersText').textContent = t('mood_include', { n: info.in_folders });
  if (!info.in_folders) $('#moodFolders').checked = false;
  $('#btnSortMoods').disabled = !info.songs;
  $('#btnDriveNames').disabled = !info.songs && !info.videos;
  $('#btnUndoMoods').hidden = !info.can_undo;
  $('#btnUndoMoods').dataset.count = info.can_undo;
  $('#driveSpace').hidden = false;
}

// ---------- Listening ----------

function moodsBusy(busy) {
  $('#moodProgress').hidden = !busy;
  $('#btnCancelMoods').hidden = !busy;
  $('#btnCancelMoods').disabled = false;
  for (const id of ['#btnSortMoods', '#btnDriveNames', '#btnUndoMoods', '#btnUsbSync', '#btnCopyMissing', '#usbDriveSelect']) $(id).disabled = busy;
}

async function followMoodScan() {
  if (followingMoods) return;
  followingMoods = true;
  moodsBusy(true);
  try {
    for (;;) {
      const job = await api('/api/sync/moods/status');
      if (job.state === 'running') {
        const copying = job.kind === 'copy';
        const done = Math.min(job.done + 1, job.total);
        $('#moodProgressBar').value = copying ? job.done_bytes / (job.total_bytes || 1) || 0 : job.total ? job.done / job.total : 0;
        $('#moodProgressText').textContent = !job.total ? t('usb_checking')
          : copying ? t('usb_copying', { done, total: job.total, mb: mb(job.done_bytes), total_mb: mb(job.total_bytes), file: job.current })
            : t(job.kind === 'names' ? 'names_working' : 'mood_listening', { done, total: job.total, file: job.current });
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      if (job.state === 'error') throw new Error(job.message);
      if (job.state === 'cancelled') return moodNote(t('mood_stopped'));
      if (job.state === 'done' && job.kind === 'names') return driveNamesChanged(job.result);
      if (job.state === 'done') job.kind === 'copy' ? reportCopied(job.result) : openMoodReview(job.result);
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

async function copyMissing() {
  const drive = pickedDrive();
  if (!drive) return;
  moodNote('');
  try {
    await post('/api/sync/moods/missing/scan', { drive_path: drive });
    await followMoodScan();
  } catch (err) {
    moodNote(err.message, true);
  }
}

function reportCopied(result) {
  const failed = result.failed.length;
  moodNote([
    t(result.cancelled ? 'copy_sorted_stopped' : 'copy_sorted_done', { n: result.copied, mb: mb(result.copied_bytes) }),
    failed && t('usb_failed_files', { n: failed, names: shortList(result.failed.map(f => `${f.name} (${f.error})`)) })
  ].filter(Boolean).join('\n'), failed > 0);
  playSound(failed ? 'error' : 'success');
}

async function followRunningMoods() {
  const job = await api('/api/sync/moods/status').catch(() => ({}));
  if (job.state === 'running') followMoodScan().catch(err => moodNote(err.message, true));
}

// ---------- Review ----------

function openMoodReview({ drive_path, songs, copy, free }) {
  moodDrive = drive_path;
  moodSongs = songs;
  moodCopy = copy ? { free } : null;
  if (copy && !songs.length) return moodNote(t('missing_none'));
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

const pickedSongs = () => moodSongs.filter(s => !s.off);

function renderMoodActions() {
  const picked = pickedSongs();
  $('#moodReviewTitle').textContent = t(moodCopy ? 'copy_review_title' : 'mood_review_title');
  $('#moodReviewSub').textContent = t(moodCopy ? 'copy_review_sub' : 'mood_review_sub');
  setButton($('#btnApplyMoods'), moodCopy ? 'usb' : 'folder', t(moodCopy ? 'btn_copy_sorted' : 'btn_apply_moods', { n: picked.length }));
  $('#btnMoodAll').hidden = $('#copySize').hidden = !moodCopy;
  $('#btnApplyMoods').disabled = !picked.length;
  if (!moodCopy) return;
  const sizes = { size: sizeText(picked.reduce((sum, s) => sum + s.size, 0)), free: sizeText(moodCopy.free) };
  const fits = picked.reduce((sum, s) => sum + s.size, 0) <= moodCopy.free;
  $('#copySize').textContent = t(fits ? 'copy_size' : 'copy_too_big', sizes);
  $('#btnApplyMoods').disabled = !picked.length || !fits;
  const shown = moodSongs.filter(inMoodFilter);
  $('#btnMoodAll').textContent = t(shown.some(s => s.off) ? 'btn_select_all' : 'btn_deselect_all');
}

// Ticks or unticks the songs of the open filter only.
function toggleShownSongs() {
  const shown = moodSongs.filter(inMoodFilter);
  const off = !shown.some(s => s.off);
  shown.forEach(s => { s.off = off; });
  renderMoodRows();
  renderMoodActions();
}

function renderMoodFilters() {
  const count = Object.fromEntries([...MOODS, VIDEOS].map(m => [m, moodSongs.filter(s => s.mood === m).length]));
  const unsure = moodSongs.filter(s => !s.sure).length;
  const options = [
    (unsure || moodFilter === 'unsure') && ['unsure', t('mood_unsure', { n: unsure })],
    ['', t('mood_all', { n: moodSongs.length })],
    ...[...MOODS, VIDEOS].filter(m => count[m] || moodFilter === m).map(m => [m, `${moodName(m)} (${count[m]})`])
  ].filter(Boolean);
  $('#moodFilters').replaceChildren(...options.map(([value, label]) => el('button.chip', {
    type: 'button', 'aria-pressed': String(value === moodFilter),
    onclick: () => { moodFilter = value; renderMoodFilters(); renderMoodRows(); }
  }, label)));
  renderMoodActions();
}

// A changed song stays in the list until another filter is opened, so rows do not jump away.
function renderMoodRows() {
  const rows = moodSongs.filter(inMoodFilter).map(song => {
    const { title } = songInfo(song);
    const isVideo = song.mood === VIDEOS;
    const select = isVideo ? el('span.chip', {}, moodName(VIDEOS)) : el('select.select', {
      'aria-label': t('mood_of', { name: title }),
      onchange: e => {
        Object.assign(song, { mood: e.target.value, sure: true, changed: true });
        renderMoodFilters();
      }
    });
    if (!isVideo) fillSelect(select, MOODS.map(m => [m, moodName(m)]), song.mood);
    const file = moodCopy && findFile(song.name);
    const row = el('div.row.mood-row', {}, coverImg(file || { name: song.name, has_cover: false }), songText(file || song), select);
    if (moodCopy) {
      row.classList.toggle('off', Boolean(song.off));
      row.prepend(el('input', { type: 'checkbox', checked: !song.off, 'aria-label': title, onchange: e => {
        song.off = !e.target.checked;
        row.classList.toggle('off', song.off);
        renderMoodActions();
      } }));
    }
    return row;
  });
  $('#moodRows').replaceChildren(...(rows.length ? rows : [el('p.muted', {}, t('mood_none_here'))]));
}

async function applyMoods() {
  const songs = pickedSongs();
  const english = $('#moodEnglish').checked;
  const folders = [...MOODS, VIDEOS];
  const names = Object.fromEntries(folders.map(m => [m, moodName(m, english ? 'en' : state.lang)]));
  const counts = folders.map(m => [m, songs.filter(s => s.mood === m).length]).filter(([, n]) => n);
  const yes = await askConfirm({
    title: t(moodCopy ? 'copy_confirm_title' : 'mood_confirm_title'),
    text: [...counts.map(([m, n]) => `• ${names[m]}: ${m === VIDEOS ? n : t('count_songs', { n })}`), '', t(moodCopy ? 'copy_confirm_text' : 'mood_confirm_text')].join('\n'),
    okLabel: t('btn_continue'), danger: false
  });
  if (!yes) return;
  const request = {
    drive_path: moodDrive, names,
    moods: Object.fromEntries(songs.map(s => [s.path, s.mood])),
    changed: songs.filter(s => s.changed).map(s => s.path)
  };
  if (moodCopy) return copySorted(request);
  await withBusy($('#btnApplyMoods'), async () => {
    const result = await post('/api/sync/moods/apply', request);
    showMoodReview(false);
    moodNote([
      result.moved ? t('mood_done', { n: result.moved }) : !result.failed.length && t('mood_nothing'),
      result.failed.length && t('mood_failed', { n: result.failed.length, names: shortList(result.failed.map(f => `${f.name} (${f.error})`)) })
    ].filter(Boolean).join('\n'), result.failed.length > 0);
    playSound(result.failed.length ? 'error' : 'success');
  });
  loadDrives();
}

// A mood keeps the folder it already has on the drive, in whatever language it was made.
async function copySorted(request) {
  const other_names = Object.fromEntries([...MOODS, VIDEOS].map(m => [m, Object.keys(I18N).map(l => moodName(m, l))]));
  try {
    await post('/api/sync/moods/copy', { ...request, other_names });
    showMoodReview(false);
    await followMoodScan();
  } catch (err) {
    playSound('error');
    showMoodReview(false);
    moodNote(err.message, true);
  }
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
  $('#btnDriveNames').addEventListener('click', e => withBusy(e.currentTarget, () => openNames(pickedDrive())));
  $('#btnCopyMissing').addEventListener('click', copyMissing);
  $('#btnMoodAll').addEventListener('click', toggleShownSongs);
  $('#btnCancelMoods').addEventListener('click', e => { e.currentTarget.disabled = true; post('/api/sync/moods/cancel').catch(fail); });
  $('#btnMoodBack').addEventListener('click', () => showMoodReview(false));
  $('#btnApplyMoods').addEventListener('click', applyMoods);
  $('#moodEnglish').addEventListener('change', e => savePrefs({ mood_english: e.target.checked }));
}
