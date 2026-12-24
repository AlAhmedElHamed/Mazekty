// The library: songs, videos and playlists.

const openVersions = new Set(); // Songs whose edited copies are shown
let openPlaylist = null; // Playlist id shown in detail

async function loadLibrary() {
  try {
    const { files } = await api('/api/downloads');
    state.library = files || [];
    renderLibrary();
  } catch (err) {
    fail(err);
  }
}

async function loadPlaylists() {
  try {
    setPlaylists((await api('/api/playlists')).playlists);
  } catch (err) {
    fail(err);
  }
}

function setPlaylists(playlists) {
  state.playlists = playlists;
  markFavorites();
  renderPlaylists();
  renderUsbSources();
}

function renderLibrary() {
  renderSongs();
  renderVideos();
  renderPlaylists();
  renderRecent();
  renderStudioTool();
}

const SORTS = {
  date_desc: (a, b) => b.modified - a.modified,
  date_asc: (a, b) => a.modified - b.modified,
  name_asc: (a, b) => a.name.localeCompare(b.name, state.lang),
  size_desc: (a, b) => b.size_mb - a.size_mb
};

// ---------- Songs ----------

let shownSongs = [];
let selected = null; // Set of file names while choosing many songs, else null

const FAVORITES = 'pl_favorites';
const isFavorite = name => state.playlists.some(p => p.id === FAVORITES && p.tracks.includes(name));

async function toggleFavorite(name) {
  try {
    setPlaylists((await post('/api/playlists/favorite', { filename: name, on: !isFavorite(name), name: t('favorites') })).playlists);
  } catch (err) {
    fail(err);
  }
}

function heart(name) {
  const on = isFavorite(name);
  return iconButton('heart', t(on ? 'fav_remove' : 'fav_add'), () => toggleFavorite(name), { 'aria-pressed': String(on), 'data-heart': name });
}

function markFavorites() {
  $$('[data-heart]').forEach(button => {
    const on = isFavorite(button.dataset.heart);
    button.setAttribute('aria-pressed', on);
    button.title = t(on ? 'fav_remove' : 'fav_add');
    button.setAttribute('aria-label', button.title);
  });
}

function playButton(file, onclick) {
  return el('button.play-cover', { type: 'button', 'aria-label': `${t('menu_play')}: ${songInfo(file).title}`, onclick },
    coverImg(file), icon('play'), el('span.bars', {}, el('i'), el('i'), el('i')));
}

function songMenu(file, anchor) {
  const mac = state.config.os_name === 'macOS';
  return [
    { icon: 'heart', label: t(isFavorite(file.name) ? 'fav_remove' : 'fav_add'), run: () => toggleFavorite(file.name) },
    { icon: 'plus', label: t('btn_add_to_playlist'), run: () => addToPlaylist([file.name]) },
    { icon: 'tag', label: t('menu_edit_info'), run: () => editInfo(file) },
    { icon: 'edit', label: t('btn_rename'), run: () => renameFile(file) },
    { icon: 'sparkle', label: file.mood ? t('menu_mood', { mood: moodName(file.mood) }) : t('menu_set_mood'), run: () => setTimeout(() => openMenu(anchor,
      MOODS.map(m => ({ label: moodName(m), checked: m === file.mood, run: () => setMood(file, m) })))) },
    null,
    { icon: 'cut', label: t('trimmer_title'), pro: true, run: () => openTool('trim', file.name) },
    { icon: 'mic', label: t('vocal_remover_title'), pro: true, run: () => openTool('karaoke', file.name) },
    { icon: 'volume', label: t('menu_boost'), run: () => makeCopy('/api/boost-volume', { filename: file.name, gain_db: 6 }) },
    { icon: mac ? 'music' : 'folder', label: t(mac ? 'menu_apple' : 'menu_music_folder'), pro: true, run: () => addToApple(file) },
    null,
    { icon: 'trash', label: t('btn_delete'), danger: true, run: () => deleteFile(file) }
  ];
}

// Under its song, a copy is known by what was done to it.
function versionText(file) {
  const { title, version } = songInfo(file);
  return el('span.song-text', {}, el('strong', { dir: 'auto' }, version || title), el('span', { dir: 'auto' }, title));
}

function songRow(file, names, versions = []) {
  const open = openVersions.has(file.name);
  const row = el(`div.row${file.parent ? '.version' : ''}`, { 'data-song': file.name },
    playButton(file, () => playOrPause(names, names.indexOf(file.name))),
    file.parent ? versionText(file) : songText(file, state.prefs.group === 'mood' ? '' : file.mood && moodName(file.mood)),
    versions.length > 0 && el('button.chip', {
      type: 'button', 'aria-expanded': String(open),
      onclick: () => { open ? openVersions.delete(file.name) : openVersions.add(file.name); renderSongs(); }
    }, `${t('btn_versions')} (${versions.length})`, icon('down')),
    el('span.time', {}, file.duration ? time(file.duration) : ''),
    heart(file.name),
    iconButton('plus', t('btn_add_to_playlist'), () => addToPlaylist([file.name])),
    iconButton('more', t('btn_more'), e => openMenu(e.currentTarget, songMenu(file, e.currentTarget))));
  row.addEventListener('dblclick', e => { if (!e.target.closest('button')) playFrom(names, names.indexOf(file.name)); });
  row.addEventListener('contextmenu', e => {
    e.preventDefault();
    const more = $('.icon-btn:last-child', row);
    openMenu(more, songMenu(file, more));
  });
  return row;
}

// While choosing many songs, a click anywhere on the row ticks it.
function selectRow(file) {
  return el('label.row', {},
    el('input', { type: 'checkbox', checked: selected.has(file.name), onchange: e => {
      e.target.checked ? selected.add(file.name) : selected.delete(file.name);
      renderSelection();
    } }),
    coverImg(file), songText(file), el('span.time', {}, file.duration ? time(file.duration) : ''));
}

// "Amr Diab ft. X" belongs to Amr Diab, and so does "عمرو دياب".
const mainArtist = file => songInfo(file).artist.split(/\s+(?:ft|feat|featuring)\b\.?|\s*[&,،]\s*|\s+(?:x|و)\s+/i)[0].trim();

function groupSongs(songs) {
  const groups = new Map();
  const put = (key, title, file) => { groups.has(key) ? groups.get(key).songs.push(file) : groups.set(key, { key, title, songs: [file] }); };
  if (state.prefs.group === 'artist') {
    songs.forEach(f => { const artist = mainArtist(f); put(artist && (soundKey(artist) || artist), artist || t('no_artist'), f); });
    return [...groups.values()].sort((a, b) => !a.key - !b.key || a.title.localeCompare(b.title, state.lang));
  }
  if (state.prefs.group === 'mood') {
    songs.forEach(f => put(f.mood || '', f.mood ? moodName(f.mood) : t('no_mood'), f));
    return [...MOODS, ''].map(m => groups.get(m)).filter(Boolean);
  }
  return [{ key: '', title: '', songs }];
}

function groupHead(group) {
  const names = group.songs.map(f => f.name);
  return el('div.group-head', {}, el('h3', { dir: 'auto' }, group.title), el('span.muted', {}, t('count_songs', { n: names.length })), el('span.spacer'),
    state.prefs.group === 'mood' && !group.key && el('button.btn.small', { type: 'button', onclick: findMoods }, icon('sparkle'), el('span', {}, t('btn_find_moods'))),
    iconButton('play', `${t('btn_play_all')}: ${group.title}`, () => playFrom(names, 0)),
    iconButton('plus', `${t('btn_add_to_playlist')}: ${group.title}`, () => addToPlaylist(names)));
}

function renderSongs() {
  fillSelect($('#songSort'), Object.keys(SORTS).map(k => [k, t(`sort_${k}`)]), $('#songSort').value || 'date_desc');
  fillSelect($('#songGroup'), [['', t('group_none')], ['artist', t('group_artist')], ['mood', t('group_mood')]], state.prefs.group || '');
  const query = $('#songFilter').value;
  const audio = state.library.filter(f => !f.is_video).sort(SORTS[$('#songSort').value]);
  const versionsOf = f => audio.filter(v => v.parent === f.name);
  const songs = audio.filter(f => !f.parent && (matchesQuery(f, query) || versionsOf(f).some(v => matchesQuery(v, query))));
  const groups = groupSongs(songs);
  shownSongs = groups.flatMap(g => g.songs.map(f => f.name));
  if (selected) selected = new Set([...selected].filter(findFile));

  $('#songsCount').textContent = songs.length ? t('count_songs', { n: songs.length }) : '';
  $('#btnPlayLibrary').disabled = $('#btnShuffleLibrary').disabled = songs.length === 0;
  renderSelection();
  const list = $('#libraryList');
  if (!songs.length) {
    list.replaceChildren(query.trim()
      ? emptyState('search', t('empty_filter'))
      : emptyState('music', t('empty_library'), t('empty_library_sub'),
          el('button.btn.primary', { type: 'button', onclick: () => openView('home') }, icon('download'), t('nav_home'))));
    return;
  }
  const rowsOf = f => {
    if (selected) return [selectRow(f)];
    const versions = versionsOf(f);
    const names = [f.name, ...versions.map(v => v.name)];
    return [songRow(f, shownSongs, versions), ...(openVersions.has(f.name) ? versions.map(v => songRow(v, names)) : [])];
  };
  list.replaceChildren(...groups.flatMap(g => [...(g.title ? [groupHead(g)] : []), ...g.songs.flatMap(rowsOf)]));
  markPlaying();
}

// ---------- Many songs at once ----------

function setSelecting(on) {
  selected = on ? new Set() : null;
  renderSongs();
}

function renderSelection() {
  $('#selectBar').hidden = !selected;
  $('#songsToolbar').hidden = Boolean(selected);
  if (!selected) return;
  const n = selected.size;
  $('#selectCount').textContent = t('selected_n', { n });
  $('#btnSelectedAdd').disabled = $('#btnSelectedDelete').disabled = n === 0;
  const all = shownSongs.length > 0 && shownSongs.every(name => selected.has(name));
  $('#btnSelectShown').textContent = t(all ? 'btn_deselect_all' : 'btn_select_all');
  $('#btnSelectShown').onclick = () => {
    shownSongs.forEach(name => { all ? selected.delete(name) : selected.add(name); });
    renderSongs();
  };
}

// Says which files stayed, for example because another program holds them.
function reportDeleted({ deleted, failed }) {
  deleted.forEach(removeFromQueue);
  if (deleted.length) notify(t('deleted_n', { n: deleted.length }), 'success');
  if (failed.length) notify(t('delete_failed', { n: failed.length, names: shortList(failed.map(f => `${f.name} (${f.error})`), 3) }), 'error');
  return Promise.all([loadLibrary(), loadPlaylists()]);
}

function deleteSelected() {
  const names = [...selected];
  openDialog({
    title: t('btn_delete'), text: t('delete_many_text', { n: names.length }), okLabel: t('btn_delete'), danger: true,
    submit: async () => {
      names.forEach(releaseFile);
      const result = await post('/api/library/delete', { filenames: names });
      setSelecting(false);
      await reportDeleted(result);
    }
  });
}

// ---------- Listening to the whole library: moods and repeated songs ----------

let followingLibrary = false;

async function setMood(file, mood) {
  try {
    await post('/api/library/moods', { moods: { [file.name]: mood } });
    file.mood = mood;
    renderSongs();
  } catch (err) {
    fail(err);
  }
}

async function followLibraryJob() {
  if (followingLibrary) return;
  followingLibrary = true;
  $('#btnLibraryStop').disabled = false;
  $('#libraryJob').hidden = false;
  try {
    for (;;) {
      const job = await api('/api/library/job');
      if (job.state === 'running') {
        $('#libraryJobBar').value = job.total ? job.done / job.total : 0;
        $('#libraryJobText').textContent = job.total
          ? t(job.kind === 'names' ? 'names_working' : 'mood_listening', { done: Math.min(job.done + 1, job.total), total: job.total, file: job.current }) : t('usb_checking');
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      if (job.state === 'error') throw new Error(job.message);
      if (job.state === 'done' && job.kind === 'moods') {
        await loadLibrary();
        notify(t('moods_found', { n: job.result.songs }), 'success');
      }
      if (job.state === 'done' && job.kind === 'names') await libraryNamesChanged(job.result);
      if (job.state === 'done' && job.kind === 'duplicates') reviewDuplicates(job.result.groups);
      return;
    }
  } finally {
    followingLibrary = false;
    $('#libraryJob').hidden = true;
  }
}

async function startLibraryJob(url) {
  try {
    await post(url);
    await followLibraryJob();
  } catch (err) {
    fail(err);
  }
}

const findMoods = () => startLibraryJob('/api/library/moods/scan');
const findDuplicates = () => startLibraryJob('/api/library/duplicates');

async function followRunningLibraryJob() {
  const job = await api('/api/library/job').catch(() => ({}));
  if (job.state === 'running') followLibraryJob().catch(fail);
}

// The copy worth keeping comes first and stays unticked; the others are ticked to be removed.
function reviewDuplicates(groups) {
  const found = groups.map(names => names.map(findFile).filter(Boolean)).filter(files => files.length > 1);
  if (!found.length) return notify(t('dup_none'), 'success');
  const removing = found.map(files => new Set(files.slice(1).map(f => f.name)));
  const inLists = name => state.playlists.filter(p => p.tracks.includes(name)).map(p => p.name).join(state.lang === 'ar' ? '، ' : ', ');
  const boxes = found.map((files, i) => el('fieldset.dup-group', {}, ...files.map(f => el('label.row', {},
    el('input', { type: 'checkbox', checked: removing[i].has(f.name), 'aria-label': `${t('dup_remove')}: ${f.name}`, onchange: e => {
      e.target.checked ? removing[i].add(f.name) : removing[i].delete(f.name);
      update();
    } }),
    playButton(f, () => playOrPause([f.name], 0)),
    el('span.song-text', {}, el('strong', { dir: 'auto', title: f.name }, f.name.replace(/\.[^.]+$/, '')),
      el('span', { dir: 'auto' }, [time(f.duration), `${f.size_mb} MB`, inLists(f.name)].filter(Boolean).join(' • '))),
    el('span.chip.dup-state')))));
  const update = () => {
    let count = 0;
    boxes.forEach((box, i) => {
      count += removing[i].size;
      $$('.dup-state', box).forEach((chip, j) => {
        const goes = removing[i].has(found[i][j].name);
        chip.textContent = t(goes ? 'dup_remove' : 'dup_keep');
        chip.classList.toggle('goes', goes);
      });
    });
    const allGone = found.some((files, i) => removing[i].size === files.length);
    warning.hidden = !allGone;
    dialog.setOk(t('btn_dup_clean', { n: count }), count > 0 && !allGone);
  };
  const warning = el('p.dialog-error', { hidden: true }, t('dup_keep_one'));
  const dialog = openDialog({
    title: t('dup_title', { n: found.length }), text: t('dup_sub'), wide: true, danger: true, okLabel: t('btn_dup_clean', { n: 0 }),
    body: el('div', {}, el('div.rows.scroll.picker', {}, ...boxes), warning),
    submit: async () => {
      const work = found.map((files, i) => ({
        keep: files.find(f => !removing[i].has(f.name)).name, remove: [...removing[i]]
      })).filter(g => g.remove.length);
      work.forEach(g => g.remove.forEach(releaseFile));
      await reportDeleted(await post('/api/library/duplicates/clean', { groups: work }));
    }
  });
  update();
  markPlaying();
}

// ---------- File actions ----------// ---------- File actions ----------

function renameFile(file) {
  const ext = file.name.match(/\.[^.]+$/)?.[0] || '';
  askText({
    title: t('btn_rename'), text: t('rename_desc'), value: file.name.slice(0, -ext.length || undefined), okLabel: t('btn_rename'),
    submit: async name => {
      releaseFile(file.name); // Windows cannot rename a file while the player holds it.
      const data = await post('/api/library/rename', { filename: file.name, new_name: name });
      renameInQueue(data.renamed);
      if (openVersions.delete(file.name)) openVersions.add(data.filename);
      await Promise.all([loadLibrary(), loadPlaylists()]);
    }
  });
}

function deleteFile(file) {
  openDialog({
    title: t('btn_delete'), text: t('delete_desc', { name: songInfo(file).title }), okLabel: t('btn_delete'), danger: true,
    submit: async () => {
      releaseFile(file.name);
      await post('/api/library/delete', { filename: file.name });
      removeFromQueue(file.name);
      notify(t('delete_done'), 'success');
      await Promise.all([loadLibrary(), loadPlaylists()]);
    }
  });
}

// Runs a tool that saves a new file, then offers to play it.
async function makeCopy(url, body) {
  notify(t('working'));
  try {
    const { filename } = await post(url, body);
    await loadLibrary();
    playSound('success');
    const file = findFile(filename);
    if (file?.parent) { openVersions.add(file.parent); renderSongs(); }
    notify(t('file_saved', { file: filename }), 'success',
      file && { label: t('menu_play'), run: () => file.is_video ? openVideo(file) : playFrom([filename], 0) });
  } catch (err) {
    playSound('error');
    fail(err);
  }
}

async function addToApple(file) {
  notify(t('working'));
  try {
    const { playlist } = await post('/api/sync/apple-music', { filename: file.name, playlist_name: $('#applePlaylist').value.trim() || 'Mazekty' });
    notify(t(state.config.os_name === 'macOS' ? 'apple_added' : 'folder_added', { n: 1, name: playlist || 'Mazekty' }), 'success');
  } catch (err) {
    fail(err);
  }
}

async function editInfo(file, found = null) {
  const keys = ['title', 'artist', 'album', 'year', 'genre'];
  let tags;
  try {
    tags = { ...await api(`/api/tags?filename=${encodeURIComponent(file.name)}`), ...found };
  } catch (err) {
    return fail(err);
  }
  const inputs = Object.fromEntries(keys.map(k => [k, el('input.input', { type: 'text', dir: 'auto', value: tags[k] || '' })]));
  const identify = async button => withBusy(button, async () => {
    const data = await findDetails(file);
    keys.forEach(k => { if (data[k]) inputs[k].value = data[k]; });
  });
  openDialog({
    title: t('menu_edit_info'), text: file.name, okLabel: t('btn_save_tags'),
    body: el('div.fields', {},
      ...keys.map(k => el(`label.field${k === 'title' || k === 'artist' ? '.full' : ''}`, {}, el('span', {}, t(`tag_${k}_label`)), inputs[k])),
      el('div.full', {}, el('button.btn.small', {
        type: 'button',
        onclick: e => { const button = e.currentTarget; if (requirePro(() => identify(button))) identify(button); }
      }, icon('sparkle'), el('span', {}, t('identify_title'))))),
    submit: async () => {
      releaseFile(file.name);
      await post('/api/tags', { filename: file.name, ...Object.fromEntries(keys.map(k => [k, inputs[k].value.trim()])) });
      notify(t('tags_saved'), 'success');
      await loadLibrary();
    }
  });
}

async function findDetails(file) {
  const data = await post('/api/studio/identify', { filename: file.name });
  if (!data.found) throw new Error(t('identify_none'));
  return data;
}

// ---------- Videos ----------

function openVideo(file) {
  pausePlayer();
  const video = el('video', { src: audioUrl(file), controls: true, autoplay: true });
  const dialog = openDialog({ title: songInfo(file).title, body: video, onclose: () => { video.pause(); video.removeAttribute('src'); video.load(); } });
  dialog.classList.add('video');
}

function trimVideo(file) {
  const start = el('input.input', { type: 'number', min: 0, step: 0.1, value: 0 });
  const end = el('input.input', { type: 'number', min: 0, step: 0.1, value: Math.min(30, file.duration || 30) });
  openDialog({
    title: t('btn_video_trim'), text: file.duration ? `${songInfo(file).title} (${time(file.duration)})` : songInfo(file).title,
    okLabel: t('btn_trim_execute'),
    body: el('div.fields', {},
      el('label.field', {}, el('span', {}, t('start_sec_label')), start),
      el('label.field', {}, el('span', {}, t('end_sec_label')), end)),
    submit: async () => {
      const { filename } = await post('/api/video/trim', { filename: file.name, start: Number(start.value), end: Number(end.value) });
      notify(t('file_saved', { file: filename }), 'success');
      await loadLibrary();
    }
  });
}

function videoMenu(file) {
  return [
    { icon: 'play', label: t('menu_play'), run: () => openVideo(file) },
    { icon: 'plus', label: t('btn_add_to_playlist'), run: () => addToPlaylist([file.name]) },
    { icon: 'edit', label: t('btn_rename'), run: () => renameFile(file) },
    null,
    { icon: 'music', label: t('btn_video_extract_audio'), run: () => makeCopy('/api/video/extract-audio', { filename: file.name }) },
    { icon: 'cut', label: t('btn_video_trim'), run: () => trimVideo(file) },
    { icon: 'convert', label: t('btn_video_compress'), run: () => makeCopy('/api/video/compress', { filename: file.name, max_height: 720 }) },
    null,
    { icon: 'trash', label: t('btn_delete'), danger: true, run: () => deleteFile(file) }
  ];
}

function renderVideos() {
  fillSelect($('#videoSort'), Object.keys(SORTS).map(k => [k, t(`sort_${k}`)]), $('#videoSort').value || 'date_desc');
  const query = $('#videoFilter').value;
  const all = state.library.filter(f => f.is_video);
  const videos = all.filter(f => matchesQuery(f, query)).sort(SORTS[$('#videoSort').value]);
  $('#videosCount').textContent = videos.length ? t('count_videos', { n: videos.length }) : '';
  const grid = $('#videosGrid');
  if (!videos.length) {
    grid.replaceChildren();
    grid.style.display = 'block';
    grid.append(query.trim() && all.length ? emptyState('search', t('empty_filter')) : emptyState('film', t('empty_videos'), t('empty_videos_sub')));
    return;
  }
  grid.style.display = '';
  grid.replaceChildren(...videos.map(f => {
    // Windows locks an open video file, so the picture is a loaded cover when there is one.
    const picture = f.has_cover ? coverImg(f) : el('video', { src: `${audioUrl(f)}#t=${Math.min(3, (f.duration || 6) / 2)}`, preload: 'metadata', muted: true, tabIndex: -1 });
    picture.classList.remove('cover');
    return el('div.card', {},
      el('button.card-art', { type: 'button', 'aria-label': `${t('menu_play')}: ${songInfo(f).title}`, onclick: () => openVideo(f) },
        picture, f.duration > 0 && el('span.card-time', {}, time(f.duration)), el('span.card-play', {}, icon('play'))),
      el('div.card-row', {}, songText(f, `${f.size_mb} MB`),
        iconButton('more', t('btn_more'), e => openMenu(e.currentTarget, videoMenu(f)))));
  }));
}

// ---------- Playlists ----------

const tracksOf = pl => pl.tracks.map(name => findFile(name)).filter(Boolean);

function mosaic(files) {
  const seen = new Map();
  files.forEach(f => { const url = coverUrl(f); if (!seen.has(url)) seen.set(url, f); });
  const picks = [...seen.values()].slice(0, seen.size >= 4 ? 4 : 1);
  if (!picks.length) return el('div.mosaic.none', {}, icon('list'));
  return el(`div.mosaic${picks.length === 1 ? '.one' : ''}`, {}, ...picks.map(f => {
    const img = coverImg(f);
    img.classList.remove('cover');
    return img;
  }));
}

function newPlaylist(tracks = []) {
  askText({
    title: t('playlist_new'), placeholder: t('playlist_create_placeholder'), okLabel: t('btn_create_playlist'),
    submit: async name => {
      if (!name) return false;
      const { playlist, playlists } = await post('/api/playlists', { name });
      setPlaylists(playlists);
      if (tracks.length) await addTracks(playlist, tracks);
      else showPlaylist(playlist.id);
    }
  });
}

async function addTracks(playlist, tracks) {
  const { playlists } = await post(`/api/playlists/${playlist.id}/tracks`, { tracks });
  setPlaylists(playlists);
  notify(t('added_to_playlist', { name: playlist.name }), 'success');
}

function addToPlaylist(tracks) {
  if (!state.playlists.length) return newPlaylist(tracks);
  const dialog = openDialog({
    title: t('btn_add_to_playlist'),
    body: el('div.rows.scroll', {}, ...state.playlists.map(pl => {
      const has = tracks.every(name => pl.tracks.includes(name));
      return el('button.song-pick', {
        type: 'button', disabled: has,
        onclick: () => { dialog.close(); addTracks(pl, tracks).catch(fail); }
      }, el('span.song-text', {}, el('strong', { dir: 'auto' }, pl.name), el('span', {}, t('count_songs', { n: pl.tracks.length }))), icon(has ? 'check' : 'plus'));
    }), el('button.song-pick', { type: 'button', onclick: () => { dialog.close(); newPlaylist(tracks); } },
      el('span.song-text', {}, el('strong', {}, t('playlist_new'))), icon('plus')))
  });
}

function showPlaylist(id) {
  openPlaylist = id;
  renderPlaylists();
  if (id) $('#stage').scrollTop = 0;
}

async function saveOrder(playlist, tracks) {
  try {
    setPlaylists((await api(`/api/playlists/${playlist.id}/tracks`, { method: 'PUT', body: { tracks } })).playlists);
  } catch (err) {
    fail(err);
  }
}

function moveTrack(playlist, from, to) {
  const tracks = [...playlist.tracks];
  tracks.splice(to, 0, ...tracks.splice(from, 1));
  saveOrder(playlist, tracks);
}

function playlistMenu(pl) {
  return [
    { icon: 'edit', label: t('btn_rename'), run: () => askText({
      title: t('btn_rename'), value: pl.name, okLabel: t('btn_rename'),
      submit: async name => {
        if (!name) return false;
        setPlaylists((await api(`/api/playlists/${pl.id}`, { method: 'PATCH', body: { name } })).playlists);
      }
    }) },
    { icon: 'usb', label: t('btn_sync_car_usb'), pro: true, run: () => sendToUsb(pl.id) },
    null,
    { icon: 'list', label: t('btn_export_m3u'), run: async () => {
      try {
        const { file } = await post(`/api/playlists/${pl.id}/export-m3u`);
        notify(t('file_saved', { file: file.split(/[\\/]/).pop() }), 'success');
      } catch (err) { fail(err); }
    } },
    { icon: 'download', label: t('btn_export_zip'), run: () => { location.href = `/api/playlists/${pl.id}/download-zip`; } },
    null,
    { icon: 'trash', label: t('btn_delete'), danger: true, run: async () => {
      if (!await askConfirm({ title: t('btn_delete'), text: t('playlist_delete_text', { name: pl.name }), okLabel: t('btn_delete') })) return;
      try {
        const { playlists } = await api(`/api/playlists/${pl.id}`, { method: 'DELETE' });
        openPlaylist = null;
        setPlaylists(playlists);
      } catch (err) { fail(err); }
    } }
  ];
}

function renderPlaylists() {
  const playlist = state.playlists.find(p => p.id === openPlaylist);
  if (!playlist) openPlaylist = null;
  $('#playlistsHome').hidden = Boolean(playlist);
  $('#playlistDetail').hidden = !playlist;
  if (playlist) return renderPlaylist(playlist);

  const grid = $('#playlistsGrid');
  if (!state.playlists.length) {
    grid.style.display = 'block';
    grid.replaceChildren(emptyState('list', t('empty_playlists'), t('empty_playlists_sub'),
      el('button.btn.primary', { type: 'button', onclick: () => newPlaylist() }, icon('plus'), t('playlist_new'))));
    return;
  }
  grid.style.display = '';
  grid.replaceChildren(
    el('button.card.new-card', { type: 'button', onclick: () => newPlaylist() }, el('span.card-art', {}, icon('plus')), el('span.song-text', {}, el('strong', {}, t('playlist_new')))),
    ...state.playlists.map(pl => el('div.card', {},
      el('button.card-art', { type: 'button', 'aria-label': pl.name, onclick: () => showPlaylist(pl.id) }, mosaic(tracksOf(pl))),
      el('div.card-row', {},
        el('span.song-text', {}, el('strong', { dir: 'auto' }, pl.name), el('span', {}, t('count_songs', { n: pl.tracks.length }))),
        iconButton('more', t('btn_more'), e => openMenu(e.currentTarget, playlistMenu(pl)))))));
}

function renderPlaylist(pl) {
  const files = tracksOf(pl);
  const names = files.filter(f => !f.is_video).map(f => f.name);
  const total = files.reduce((sum, f) => sum + (f.duration || 0), 0);
  const add = () => pickSongs({ title: t('picker_title'), multi: true, exclude: pl.tracks, onpick: list => addTracks(pl, list) });
  let dragged = null;

  const rows = pl.tracks.map((name, i) => {
    const file = findFile(name);
    const remove = () => saveOrder(pl, pl.tracks.filter(x => x !== name));
    if (!file) {
      return el('div.row', {}, el('span.cover'), el('span.song-text', {}, el('strong', { dir: 'auto' }, name), el('span', {}, t('player_missing'))),
        iconButton('x', t('btn_remove_from_playlist'), remove));
    }
    const row = el('div.row', { 'data-song': name, draggable: true },
      el('span.grip', {}, icon('grip')),
      playButton(file, () => file.is_video ? openVideo(file) : playOrPause(names, names.indexOf(name))),
      songText(file),
      el('span.time', {}, file.duration ? time(file.duration) : ''),
      !file.is_video && heart(name),
      iconButton('more', t('btn_more'), e => openMenu(e.currentTarget, [
        i > 0 && { icon: 'up', label: t('move_up'), run: () => moveTrack(pl, i, i - 1) },
        i < pl.tracks.length - 1 && { icon: 'down', label: t('move_down'), run: () => moveTrack(pl, i, i + 1) },
        { icon: 'x', label: t('btn_remove_from_playlist'), run: remove }
      ])));
    const clear = () => row.classList.remove('drop-before', 'drop-after');
    const below = e => e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
    row.addEventListener('dragstart', e => { dragged = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', name); row.classList.add('dragging'); });
    row.addEventListener('dragend', () => { dragged = null; row.classList.remove('dragging'); });
    row.addEventListener('dragover', e => {
      if (dragged === null) return;
      e.preventDefault();
      clear();
      row.classList.add(below(e) ? 'drop-after' : 'drop-before');
    });
    row.addEventListener('dragleave', clear);
    row.addEventListener('drop', e => {
      e.preventDefault();
      clear();
      if (dragged === null || dragged === i) return;
      const to = i + (below(e) ? 1 : 0);
      moveTrack(pl, dragged, to > dragged ? to - 1 : to);
    });
    return row;
  });

  $('#playlistDetail').replaceChildren(
    el('button.btn.ghost.small.back', { type: 'button', onclick: () => showPlaylist(null) }, icon('back'), t('tab_playlists')),
    el('div.list-head', {}, mosaic(files), el('div', {},
      el('div', {}, el('h2', { dir: 'auto' }, pl.name),
        el('p.muted', {}, [t('count_songs', { n: pl.tracks.length }), total && time(total)].filter(Boolean).join(' • '))),
      el('div.actions', {},
        el('button.btn.primary', { type: 'button', disabled: !names.length, onclick: () => playFrom(names, 0) }, icon('play'), t('btn_play_all')),
        el('button.btn', { type: 'button', disabled: !names.length, onclick: () => playShuffled(names) }, icon('shuffle'), t('btn_shuffle')),
        el('button.btn', { type: 'button', onclick: add }, icon('plus'), t('picker_title')),
        iconButton('more', t('btn_more'), e => openMenu(e.currentTarget, playlistMenu(pl)))))),
    rows.length ? el('div.rows', {}, ...rows)
      : emptyState('music', t('empty_playlist_tracks'), null, el('button.btn.primary', { type: 'button', onclick: add }, icon('plus'), t('picker_title'))));
  markPlaying();
}

function initLibrary() {
  $('#songFilter').addEventListener('input', renderSongs);
  $('#songSort').addEventListener('change', renderSongs);
  $('#songGroup').addEventListener('change', e => { savePrefs({ group: e.target.value }); renderSongs(); });
  $('#btnSelectDone').addEventListener('click', () => setSelecting(false));
  $('#btnSelectedAdd').addEventListener('click', () => addToPlaylist([...selected]));
  $('#btnSelectedDelete').addEventListener('click', deleteSelected);
  $('#btnLibraryStop').addEventListener('click', e => { e.currentTarget.disabled = true; post('/api/library/job/cancel').catch(fail); });
  $('#videoFilter').addEventListener('input', renderVideos);
  $('#videoSort').addEventListener('change', renderVideos);
  $('#btnPlayLibrary').addEventListener('click', () => playFrom(shownSongs, 0));
  $('#btnShuffleLibrary').addEventListener('click', () => playShuffled(shownSongs));
  $('#btnLibraryMore').addEventListener('click', e => openMenu(e.currentTarget, [
    { icon: 'check', label: t('btn_select_songs'), run: () => setSelecting(true) },
    { icon: 'copy', label: t('btn_find_duplicates'), run: findDuplicates },
    { icon: 'edit', label: t('btn_clean_names'), run: () => openNames() },
    { icon: 'sparkle', label: t('btn_find_moods'), run: findMoods },
    null,
    { icon: 'folder', label: t('btn_open_folder'), run: openFolder },
    { icon: 'refresh', label: t('btn_refresh'), run: loadLibrary },
    { icon: 'list', label: t('btn_export_m3u'), run: async () => {
      try { notify(t('file_saved', { file: (await post('/api/export-m3u')).file }), 'success'); } catch (err) { fail(err); }
    } }
  ]));
}
