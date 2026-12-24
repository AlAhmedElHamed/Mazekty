// The download page: one box for links and song names, the results, and the list of downloads.

const FORMATS = [['mp3', 'MP3'], ['m4a', 'M4A'], ['flac', 'FLAC'], ['wav', 'WAV'], ['mp4', 'MP4']];
const AUDIO_QUALITIES = ['320', '256', '192', '128'];
const VIDEO_QUALITIES = ['best', '2160', '1440', '1080', '720', '480', '360', '240', '144'];
const VIDEO_NAMES = { 2160: '4K (2160p)', 1440: '2K (1440p)', 1080: 'Full HD (1080p)', 720: 'HD (720p)' };

const urlInput = $('#urlInput');
const formatSelect = $('#formatSelect');
const qualitySelect = $('#qualitySelect');

const hasLink = text => /https?:\/\/|www\.|youtu\.?be|(?:^|\s)[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|be|co|fm)\//i.test(text);

function qualityOptions(format) {
  if (format === 'mp4') return VIDEO_QUALITIES.map(q => [q, q === 'best' ? t('quality_best') : VIDEO_NAMES[q] || `${q}p`]);
  if (format === 'flac' || format === 'wav') return [['320', t('quality_best')]];
  return [['auto', t('quality_auto')], ...AUDIO_QUALITIES.map(q => [q, `\u200e${q} kbps`])];
}

function fillFormat(formatEl, qualityEl, format, quality) {
  fillSelect(formatEl, FORMATS.map(([v, name]) => [v, v === 'mp4' ? `${name} (${t('word_video')})` : name]), format);
  const refill = value => fillSelect(qualityEl, qualityOptions(formatEl.value), value);
  refill(quality);
  formatEl.onchange = () => refill('');
}

function renderComposer() {
  const { format = 'mp3', quality, quality_picked } = state.prefs;
  // 320 used to be chosen for everyone, so a saved 320 counts only when it was picked by hand.
  fillFormat(formatSelect, qualitySelect, format, format === 'mp4' || quality_picked ? quality : 'auto');
  fillSelect($('#nameStyle'), ['latin', 'arabic', 'original'].map(s => [s, t(`names_${s}`)]), state.prefs.names || 'latin');
  $('#makePlaylist').checked = state.prefs.make_playlist !== false;
  fillSelect($('#speedLimitSelect'), [['', t('speed_none')], ['3072', '3 MB/s'], ['1024', '1 MB/s'], ['500', '500 KB/s']], state.prefs.speed ?? '');
  $('#embedThumbnail').checked = state.prefs.thumb !== false;
  $('#embedMetadata').checked = state.prefs.meta !== false;
  $('#autoRetry').checked = state.prefs.retry !== false;
  $('#clipboardMonitor').checked = state.prefs.clipboard === true;
  updateComposer();
}

function updateComposer() {
  $('#qualityNote').hidden = !['mp3', 'm4a'].includes(formatSelect.value) || !['320', '256'].includes(qualitySelect.value);
  const text = urlInput.value.trim();
  const link = !text || hasLink(text);
  setButton($('#btnGo'), link ? 'download' : 'search', t(link ? 'btn_download' : 'btn_search'));
  $('#btnClear').hidden = !text;
  $('#btnPaste').hidden = Boolean(text);
  $('#btnMic').hidden = Boolean(text) && link;
  $('#linkActions').hidden = !text || !link;
  urlInput.style.height = 'auto';
  if (urlInput.scrollHeight) urlInput.style.height = `${urlInput.scrollHeight}px`; // 0 while the page is hidden.
}

function setComposer(text) {
  urlInput.value = text;
  updateComposer();
}

function downloadRequest(urls, selected) {
  return {
    urls,
    audio_format: formatSelect.value,
    quality: qualitySelect.value,
    embed_thumbnail: $('#embedThumbnail').checked,
    embed_metadata: $('#embedMetadata').checked,
    rate_limit_kbps: Number($('#speedLimitSelect').value) || null,
    folder: state.folder || null,
    selected_urls: selected || null,
    name_style: $('#nameStyle').value,
    make_playlist: $('#makePlaylist').checked
  };
}

async function startDownload(urls, selected) {
  await post('/api/download', downloadRequest(urls, selected));
  notify(t('added_to_queue'), 'success', $('#downloads').hidden ? { label: t('queue_title'), run: () => showDownloads(true) } : null);
}

async function withBusy(button, work) {
  button.disabled = true;
  button.classList.add('busy');
  try {
    return await work();
  } catch (err) {
    fail(err);
  } finally {
    button.disabled = false;
    button.classList.remove('busy');
  }
}

function submitComposer() {
  const text = urlInput.value.trim();
  if (!text) { notify(t('need_link')); urlInput.focus(); return; }
  if (!hasLink(text)) { if (requirePro(search)) search(); return; }
  withBusy($('#btnGo'), async () => {
    await startDownload(text);
    setComposer('');
    $('#previewBlock').hidden = true;
  });
}

// ---------- Search ----------

const youtubeThumb = item => item.thumbnail || (item.id && item.id !== 'external' ? `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg` : '');

function artOf(item) {
  const img = el('img', { alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', src: youtubeThumb(item) || drawnCover(item.title) });
  img.onerror = () => { img.onerror = null; img.src = drawnCover(item.title); };
  return img;
}

let found = { query: '', kind: 'songs', lists: {} }; // The last search: its words, the open tab, and what each tab got.

// Without a kind, the words decide: "بلاي ليست عمرو دياب" opens the playlists.
function search() {
  const query = urlInput.value.trim();
  withBusy($('#btnGo'), async () => {
    const answer = await post('/api/search', { query });
    found = { query: answer.query, kind: answer.kind, lists: { [answer.kind]: answer.results } };
    $('#previewBlock').hidden = true;
    showResults();
  });
}

function showKind(kind) {
  const mine = found;
  mine.kind = kind;
  showResults();
  if (mine.lists[kind]) return;
  withBusy($('#btnGo'), async () => {
    mine.lists[kind] = (await post('/api/search', { query: mine.query, kind })).results;
    if (found === mine && mine.kind === kind && !$('#resultsBlock').hidden) showResults();
  });
}

function showResults() {
  const { kind, lists } = found;
  const box = $('#searchResults');
  $('#resultsBlock').hidden = false;
  $$('#resultsTabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.kind === kind));
  box.classList.toggle('waiting', !lists[kind]);
  if (!lists[kind]) return;
  if (!lists[kind].length) return box.replaceChildren(emptyState('search', t(kind === 'playlists' ? 'results_none_playlists' : 'results_none')));
  box.replaceChildren(...lists[kind].map(kind === 'playlists' ? playlistCard : songCard));
}

const resultText = r => el('span.song-text', {}, el('strong', { dir: 'auto', title: r.title }, r.title), el('span', { dir: 'auto' }, r.uploader || ''));

function songCard(r) {
  const get = button => withBusy(button, async () => {
    await startDownload(r.url);
    setButton(button, 'check', t('added_to_queue'));
  });
  return el('div.card', {},
    el('div.card-art', {}, artOf(r), r.duration && el('span.card-time', {}, time(r.duration))),
    resultText(r),
    el('button.btn.small', { type: 'button', onclick: e => get(e.currentTarget) }, icon('download'), el('span', {}, t('btn_download'))));
}

// A playlist comes down whole, or opens its songs to choose from.
function playlistCard(r) {
  const see = el('button.btn.small', { type: 'button', onclick: () => open() }, el('span', {}, t('btn_see_songs')));
  const open = () => openLinks(r.url, see, true);
  const all = el('button.btn.small.primary', {
    type: 'button',
    onclick: () => withBusy(all, async () => {
      await startDownload(r.url);
      setButton(all, 'check', t('added_to_queue'));
    })
  }, icon('download'), el('span', {}, t('btn_download_list')));
  return el('div.card', {},
    el('button.card-art', { type: 'button', 'aria-label': `${t('btn_see_songs')}: ${r.title}`, onclick: open },
      artOf(r), el('span.card-time.card-list', {}, icon('list'))),
    resultText(r), el('div.card-actions', {}, all, see));
}

// ---------- Choosing from a playlist ----------

let previewItems = [];
let previewFromSearch = false;

const analyze = () => openLinks(urlInput.value.trim(), $('#btnAnalyze'), false);

async function openLinks(url, button, fromSearch) {
  if (button.disabled) return;
  await withBusy(button, async () => {
    const { results } = await post('/api/analyze', { url });
    const good = results.filter(r => r.status === 'success');
    if (!good.length) throw new Error(results[0]?.message || t('preview_failed'));
    previewItems = good.flatMap(r => r.data.is_playlist ? r.data.entries.map(e => ({ ...e, link: r.url })) : [r.data]);
    const list = $('#previewList');
    list.replaceChildren(...previewItems.map((item, i) => {
      const art = artOf(item);
      art.className = 'cover';
      return el('label.row', {}, el('input', { type: 'checkbox', checked: true, value: i }),
        el('span.time', {}, i + 1), art,
        el('span.song-text', {}, el('strong', { dir: 'auto' }, item.title), item.uploader && el('span', { dir: 'auto' }, item.uploader)),
        el('span.time', {}, item.duration ? time(item.duration) : ''));
    }));
    $('#rangeRow').hidden = previewItems.length < 2;
    $('#rangeEnd').value = previewItems.length;
    previewFromSearch = fromSearch;
    $('#resultsBlock').hidden = true;
    $('#previewBlock').hidden = false;
    countPreview();
    $('#previewBlock').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function closePreview() {
  $('#previewBlock').hidden = true;
  if (previewFromSearch) $('#resultsBlock').hidden = false;
}

const previewBoxes = () => $$('#previewList input');

function countPreview() {
  const n = previewBoxes().filter(b => b.checked).length;
  const button = $('#btnDownloadSelected');
  setButton(button, 'download', t('btn_download_selected', { n }));
  button.disabled = n === 0;
}

function checkPreview(test) {
  previewBoxes().forEach((b, i) => { b.checked = test(i); });
  countPreview();
}

function downloadSelected() {
  const items = previewBoxes().filter(b => b.checked).map(b => previewItems[b.value]);
  const single = items.filter(i => !i.link).map(i => i.url);
  const links = [...new Set(items.filter(i => i.link).map(i => i.link))];
  withBusy($('#btnDownloadSelected'), async () => {
    // A playlist is sent by its own link, so the songs keep its name and order.
    if (links.length) await startDownload(links.join('\n'), items.filter(i => i.link).map(i => i.url));
    if (single.length) await startDownload(single.join('\n'));
    closePreview();
    if (!previewFromSearch) setComposer('');
  });
}

function schedule() {
  const field = el('input.input', { type: 'number', min: 1, max: 1440, value: 30, 'aria-label': t('schedule_modal_title') });
  openDialog({
    title: t('schedule_modal_title'), text: t('schedule_desc'), body: field, okLabel: t('btn_confirm_schedule'),
    submit: async () => {
      const n = Math.max(1, Math.min(1440, Number(field.value) || 1));
      await post('/api/schedule-download', { download_request: downloadRequest(urlInput.value.trim()), delay_seconds: n * 60 });
      notify(t('schedule_done', { n }), 'success');
      setComposer('');
    }
  });
}

function renderScheduled(items) {
  $('#scheduledBlock').hidden = items.length === 0;
  $('#downloadsEmpty').hidden = tasks.size > 0 || items.length > 0;
  $('#scheduledList').replaceChildren(...items.map(item => {
    const when = new Date(item.due * 1000);
    const today = when.toDateString() === new Date().toDateString();
    const at = new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG' : state.lang, { timeStyle: 'short', ...(!today && { dateStyle: 'medium' }) }).format(when);
    return el('div.row', {}, el('span.cover.cover-icon', {}, icon('clock')),
      el('span.song-text', {}, el('strong', {}, at), el('span', { dir: 'ltr' }, item.urls.join('  '))),
      iconButton('x', t('btn_cancel'), () => api(`/api/schedule-download/${item.id}`, { method: 'DELETE' }).catch(fail)));
  }));
}

// ---------- Downloads ----------

const SIDE_BY_SIDE = matchMedia('(min-width: 1000px)'); // Below this the downloads lie over the page.
const FULL_RAIL = matchMedia('(min-width: 1240px)'); // Below this the menu makes room for them.
const SMALL = matchMedia('(max-width: 980px)');

function showDownloads(open) {
  $('#downloads').hidden = !open;
  $('#downloads').classList.toggle('over', !SIDE_BY_SIDE.matches);
  $('#btnDownloads').setAttribute('aria-expanded', open);
  $('#app').classList.toggle('compact', SMALL.matches || (open && !FULL_RAIL.matches));
}

// The choice is remembered only where the downloads have a place of their own.
function toggleDownloads() {
  const open = $('#downloads').hidden;
  showDownloads(open);
  if (SIDE_BY_SIDE.matches) savePrefs({ downloads_open: open });
}

const placeDownloads = () => showDownloads(SIDE_BY_SIDE.matches && state.prefs.downloads_open !== false);

const tasks = new Map(); // item id -> { item, node }
let queuePaused = false;
let autoRetries = 0;
let taskCount = 0;
let sawWork = false; // Failures from before the app was opened are not retried on their own.

const isLive = item => ['queued', 'downloading', 'converting', 'processing'].includes(item.status);

function renderTask(item) {
  const old = tasks.get(item.id);
  const node = old?.node || el('div');
  const number = old?.number ?? ++taskCount;
  tasks.set(item.id, { item, node, number });
  if (!old) $('#tasksList').prepend(node);
  node.className = `row task ${item.status}`;
  node.dataset.id = item.id;
  // What is coming down now, then what failed, then the ones waiting in their turn, then the newest finished.
  node.style.order = item.status === 'queued' ? number - 1e6 : isLive(item) ? number - 3e6 : item.status === 'error' ? number - 2e6 : -number;

  const art = artOf(item);
  art.className = 'cover';
  const bar = el('progress', { max: 100, hidden: !isLive(item) || item.status === 'queued' });
  node.replaceChildren(...[art,
    el('span.song-text', {}, el('strong', { dir: 'auto', title: item.title }, item.title), el('span.state')),
    el('span.time', { dir: 'ltr' }, String(item.audio_format || '').toUpperCase()),
    isLive(item) && iconButton('x', t('btn_cancel'), () => post(`/api/queue/cancel/${item.id}`).catch(fail)),
    item.status === 'error' && iconButton('refresh', t('retry_modal_title'), () => retryTask(item)),
    item.status === 'skipped' && el('button.btn.small', {
      type: 'button', onclick: e => withBusy(e.currentTarget, () => post('/api/queue/retry-single', { item_id: item.id, force: true }))
    }, t('btn_download_anyway')),
    bar,
    item.status === 'error' && item.error && el('p.task-error', { dir: 'auto', title: item.error }, item.error.replace(/\u001b\[[\d;]*m/g, ''))].filter(Boolean));
  showProgress(item, node);
}

function showProgress(item, node = tasks.get(item.id)?.node) {
  if (!node) return;
  const label = { error: 'failed' }[item.status] || item.status;
  const parts = [item.status === 'skipped' && item.existing_file ? t('skipped_as', { name: item.existing_file.replace(/\.[^.]+$/, '') }) : t(`status_${label}`)];
  const bar = $('progress', node);
  if (item.status === 'downloading') {
    if (item.percent >= 0) {
      parts.push(`${Math.round(item.percent)}%`);
      bar.value = item.percent;
    } else {
      bar.removeAttribute('value');
    }
    if (item.speed) parts.push(item.speed.replace(/\u001b\[[\d;]*m/g, '').trim());
  } else if (item.status === 'converting' || item.status === 'processing') {
    bar.removeAttribute('value');
  }
  $('.state', node).textContent = parts.join(' • ');
}

function updateTask(id, changes) {
  const task = tasks.get(id);
  if (!task) return;
  const before = task.item.status;
  Object.assign(task.item, changes);
  if (before !== task.item.status) renderTask(task.item);
  else showProgress(task.item, task.node);
}

function renderQueue() {
  const items = [...tasks.values()].map(x => x.item);
  const live = items.filter(isLive).length;
  const failed = items.filter(i => i.status === 'error').length;
  const done = items.filter(i => i.status === 'completed' || i.status === 'skipped').length;
  $('#queueBlock').hidden = items.length === 0;
  $('#downloadsEmpty').hidden = items.length > 0 || !$('#scheduledBlock').hidden;
  $('#downloadsCount').hidden = !live && !failed;
  $('#downloadsCount').textContent = live || failed;
  $('#downloadsCount').classList.toggle('failed', !live && failed > 0);
  renderRecent();
  $('#queueStats').textContent = [
    live && t('stat_active', { n: live }), done && t('stat_done', { n: done }), failed && t('stat_fail', { n: failed })
  ].filter(Boolean).join(' • ');
  $('#btnRetryFailed').hidden = failed === 0;
  $('#btnPauseQueue').hidden = live === 0 && !queuePaused;
  setButton($('#btnPauseQueue'), queuePaused ? 'play' : 'pause', t(queuePaused ? 'btn_resume_queue' : 'btn_pause_queue'));
  $('#btnClearCompleted').hidden = items.length === live;

  if (live) { sawWork = true; return; }
  if (failed && sawWork && autoRetries < 2 && $('#autoRetry').checked) {
    autoRetries += 1;
    setTimeout(() => post('/api/queue/retry-failed').catch(() => {}), 3000);
  } else if (!failed) {
    autoRetries = 0;
  }
}

function setQueue(items) {
  tasks.clear();
  $('#tasksList').replaceChildren();
  items.forEach(renderTask);
  renderQueue();
}

function retryTask(item) {
  const format = el('select.select');
  const quality = el('select.select');
  fillFormat(format, quality, item.audio_format, item.quality);
  openDialog({
    title: t('retry_modal_title'), text: item.title, okLabel: t('retry_modal_title'),
    body: el('div.fields', {},
      el('label.field', {}, el('span', {}, t('format_label')), format),
      el('label.field', {}, el('span', {}, t('quality_label')), quality)),
    submit: () => post('/api/queue/retry-single', { item_id: item.id, audio_format: format.value, quality: quality.value })
  });
}

let recentShown = '';

// The newest songs, without the ones already in the list above them.
function renderRecent() {
  const above = new Set([...tasks.values()].map(x => x.item.file));
  const recent = state.library.filter(f => !f.is_video && !f.parent && !above.has(f.name)).sort((a, b) => b.modified - a.modified).slice(0, 12);
  const now = JSON.stringify([state.lang, recent]);
  if (now === recentShown) return;
  recentShown = now;
  $('#recentBlock').hidden = recent.length === 0;
  const names = recent.map(f => f.name);
  $('#recentList').replaceChildren(...recent.map((f, i) =>
    el('button.row', { type: 'button', 'data-song': f.name, 'aria-label': `${t('btn_play_all')}: ${songInfo(f).title}`, onclick: () => playFrom(names, i) },
      coverImg(f), songText(f))));
}

// ---------- Copied links ----------

let lastCopied = '';

async function checkClipboard() {
  if (state.prefs.clipboard !== true) return;
  const text = await navigator.clipboard?.readText().catch(() => '');
  const link = (text || '').trim();
  if (!/^https?:\/\/\S+$/.test(link) || link === lastCopied) return;
  lastCopied = link;
  if (!/youtu|soundcloud|spotify|music\.apple/i.test(link)) return;
  notify(t('clipboard_detected'), 'info', { label: t('btn_download'), run: () => startDownload(link).catch(fail) });
}

// ---------- Events ----------

function initDownload() {
  $('#composer').addEventListener('submit', e => { e.preventDefault(); submitComposer(); });
  urlInput.addEventListener('input', updateComposer);
  urlInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submitComposer(); }
  });
  $('#btnPaste').addEventListener('click', async () => {
    const text = await navigator.clipboard?.readText().catch(() => '');
    if (text) setComposer(text.trim());
    else notify(t('paste_failed'));
    urlInput.focus();
  });
  $('#btnClear').addEventListener('click', () => { setComposer(''); urlInput.focus(); });
  $('#btnOptions').addEventListener('click', e => {
    const box = $('#composerOptions');
    box.hidden = !box.hidden;
    e.currentTarget.setAttribute('aria-expanded', !box.hidden);
  });
  $('#composer').addEventListener('change', e => {
    if (e.target === urlInput) return;
    updateComposer();
    savePrefs({
      ...(e.target === qualitySelect && { quality_picked: true }),
      names: $('#nameStyle').value, make_playlist: $('#makePlaylist').checked,
      format: formatSelect.value, quality: qualitySelect.value, speed: $('#speedLimitSelect').value,
      thumb: $('#embedThumbnail').checked, meta: $('#embedMetadata').checked,
      retry: $('#autoRetry').checked, clipboard: $('#clipboardMonitor').checked
    });
  });

  $('#btnAnalyze').addEventListener('click', analyze);
  $('#btnSchedule').addEventListener('click', () => { if (requirePro(schedule)) schedule(); });
  $('#btnClosePreview').addEventListener('click', closePreview);
  $('#resultsTabs').addEventListener('click', e => {
    const kind = e.target.closest('button')?.dataset.kind;
    if (kind && requirePro(() => showKind(kind))) showKind(kind);
  });
  $('#btnCloseResults').addEventListener('click', () => { $('#resultsBlock').hidden = true; });
  $('#previewList').addEventListener('change', countPreview);
  $('#btnSelectAll').addEventListener('click', () => checkPreview(() => true));
  $('#btnDeselectAll').addEventListener('click', () => checkPreview(() => false));
  $('#btnApplyRange').addEventListener('click', () => {
    const [from, to] = [Number($('#rangeStart').value), Number($('#rangeEnd').value)].sort((a, b) => a - b);
    checkPreview(i => i + 1 >= from && i + 1 <= to);
  });
  $('#btnDownloadSelected').addEventListener('click', downloadSelected);

  $('#btnRetryFailed').addEventListener('click', () => { autoRetries = 0; post('/api/queue/retry-failed').catch(fail); });
  $('#btnPauseQueue').addEventListener('click', () => post(`/api/queue/${queuePaused ? 'resume' : 'pause'}`).catch(fail));
  $('#btnClearCompleted').addEventListener('click', () => post('/api/queue/clear-completed').catch(fail));
  $('#btnShowAll').addEventListener('click', () => {
    if (!SIDE_BY_SIDE.matches) showDownloads(false);
    openView('library', 'songs');
  });
  $('#btnDownloads').addEventListener('click', toggleDownloads);
  $('#btnCloseDownloads').addEventListener('click', () => { toggleDownloads(); $('#btnDownloads').focus(); });
  $('#downloads').addEventListener('keydown', e => { if (e.key === 'Escape' && !SIDE_BY_SIDE.matches) $('#btnCloseDownloads').click(); });
  SIDE_BY_SIDE.addEventListener('change', placeDownloads);
  [FULL_RAIL, SMALL].forEach(m => m.addEventListener('change', () => showDownloads(!$('#downloads').hidden)));
  window.addEventListener('focus', checkClipboard);
}
