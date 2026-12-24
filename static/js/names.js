// Clean names for the songs that are already in the library or on the flash drive.

const namesBase = drive => drive ? '/api/sync/names' : '/api/library/names';

// Shows what every song would be called. Nothing changes until the user agrees.
async function openNames(drive = '') {
  let style = state.prefs.names === 'arabic' ? 'arabic' : 'latin';
  const ask = () => post(namesBase(drive), { drive_path: drive, style });
  let found;
  try {
    found = await ask();
  } catch (err) {
    return fail(err);
  }
  let rows = [];
  const list = el('div.rows.scroll.picker');
  const note = el('p.muted', { role: 'status' });
  const undo = el('button.btn.small', { type: 'button', onclick: () => { dialog.close(); undoNames(drive, found.can_undo); } });
  const picker = el('select.select', { onchange: async e => {
    style = e.target.value;
    picker.disabled = true;
    try { found = await ask(); render(); } catch (err) { fail(err); }
    picker.disabled = false;
  } });
  fillSelect(picker, ['latin', 'arabic'].map(s => [s, t(`names_${s}`)]), style);

  const picked = () => rows.filter(r => r.on && r.name.trim() && r.name.trim() !== r.old);
  const update = () => dialog.setOk(t('names_apply', { n: picked().length }), picked().length > 0);
  const render = () => {
    rows = found.songs.map(s => ({ ...s, name: s.new, on: true }));
    list.replaceChildren(...(rows.length ? rows.map(r => {
      const row = el('div.row.name-row', {},
        el('input', { type: 'checkbox', checked: true, 'aria-label': r.old, onchange: e => {
          r.on = e.target.checked;
          row.classList.toggle('off', !r.on);
          update();
        } }),
        el('div.name-pair', {},
          el('input.input', { type: 'text', dir: 'auto', spellcheck: false, value: r.name, 'aria-label': t('names_new', { name: r.old }),
            oninput: e => { r.name = e.target.value; update(); } }),
          el('span.muted', { dir: 'auto', title: r.path }, r.old)));
      return row;
    }) : [el('p.muted', {}, t('names_none'))]));
    note.textContent = found.synced ? t('names_synced', { n: found.synced }) : '';
    note.hidden = !found.synced;
    undo.textContent = t('names_undo_n', { n: found.can_undo });
    undo.hidden = !found.can_undo;
    update();
  };
  const dialog = openDialog({
    title: t(drive ? 'names_title_drive' : 'names_title'), text: t('names_text'), wide: true, okLabel: t('names_apply', { n: 0 }),
    body: el('div', {}, el('div.names-head', {}, el('label.field', {}, el('span', {}, t('names_label')), picker), undo), list, note),
    submit: async () => {
      const names = Object.fromEntries(picked().map(r => [r.path, r.name.trim()]));
      await changeNames(drive, 'apply', { names }, Object.keys(names));
    }
  });
  render();
}

// Starts the work. Its progress shows where the library or the drive always shows it.
async function changeNames(drive, action, body = {}, names = state.library.map(f => f.name)) {
  if (!drive) names.forEach(releaseFile); // Windows cannot rename a file while the player holds it.
  await post(`${namesBase(drive)}/${action}`, { drive_path: drive, ...body });
  if (drive) moodNote('');
  (drive ? followMoodScan() : followLibraryJob()).catch(err => drive ? moodNote(err.message, true) : fail(err));
}

async function undoNames(drive, count) {
  const yes = await askConfirm({ title: t('names_undo'), text: t('names_undo_text', { n: count }), okLabel: t('names_undo'), danger: false });
  if (yes) changeNames(drive, 'undo').catch(fail);
}

function namesReport({ renamed, failed, cancelled, undone }) {
  return [
    t(cancelled ? 'names_stopped' : undone ? 'names_undone' : 'names_done', { n: Object.keys(renamed).length }),
    failed.length && t('names_failed', { n: failed.length, names: shortList(failed.map(f => `${f.name} (${f.error})`), 3) })
  ].filter(Boolean).join('\n');
}

async function libraryNamesChanged(result) {
  renameInQueue(result.renamed);
  await Promise.all([loadLibrary(), loadPlaylists()]);
  notify(namesReport(result), result.failed.length ? 'error' : 'success');
}

function driveNamesChanged(result) {
  moodNote(namesReport(result), result.failed.length > 0);
  playSound(result.failed.length ? 'error' : 'success');
  loadDriveSpace();
}
