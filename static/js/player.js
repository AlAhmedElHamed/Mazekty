// The player bar and the full "now playing" page.

const audio = $('#audio');
const player = { queue: [], at: -1, file: null, peaks: null };
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

// ---------- Queue ----------

function playFrom(names, index) {
  player.queue = [...names];
  playAt(index);
}

function playShuffled(names) {
  const list = [...names];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  playFrom(list, 0);
}

function playOrPause(names, index) {
  if (player.file?.name === names[index]) togglePlay();
  else playFrom(names, index);
}

function playAt(index) {
  const file = findFile(player.queue[index]);
  if (!file) return notify(t('player_missing'), 'error');
  player.at = index;
  player.file = file;
  audio.src = audioUrl(file);
  audio.playbackRate = state.prefs.speedRate || 1;
  audio.play().catch(err => { if (err.name !== 'AbortError') notify(t('player_missing'), 'error'); });
  $('#player').hidden = false;
  showSong();
  loadWave(file);
  if (!$('#nowPlaying').hidden) loadLyrics();
}

function step(by) {
  if (by < 0 && audio.currentTime > 4) { audio.currentTime = 0; return; }
  const next = player.at + by;
  if (next >= 0 && next < player.queue.length) playAt(next);
}

function togglePlay() {
  if (!player.file) return;
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
}

function pausePlayer() {
  audio.pause();
}

function closePlayer() {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  player.file = null;
  $('#player').hidden = true;
  showNow(false);
  markPlaying();
}

function releaseFile(name) {
  if (player.file && (player.file.name === name || player.file.parent === name)) closePlayer();
  $$('#videosGrid video').forEach(v => {
    if (decodeURIComponent(v.src).includes(`/${name}#`)) { v.removeAttribute('src'); v.load(); }
  });
}

function renameInQueue(renamed) {
  player.queue = player.queue.map(name => renamed[name] || name);
}

function removeFromQueue(name) {
  const at = player.queue.indexOf(name);
  if (at < 0) return;
  player.queue.splice(at, 1);
  if (at <= player.at) player.at -= 1;
  updateStepButtons();
}

// ---------- What is on screen ----------

function updateStepButtons() {
  $('#btnPrev').disabled = player.at < 0;
  $('#btnNext').disabled = player.at >= player.queue.length - 1;
}

function showSong() {
  const { file } = player;
  const { title, artist, version } = songInfo(file);
  const line = [version, artist].filter(Boolean).join(' • ');
  $('#playerTitle').textContent = $('#nowTitle').textContent = title;
  $('#playerArtist').textContent = $('#nowArtist').textContent = line;
  ['#playerCover', '#nowCover', '#nowGlow'].forEach(id => setCover($(id), file));
  document.title = `${title} • Mazekty`;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist, artwork: file.has_cover ? [{ src: coverUrl(file) }] : [] });
  }
  updateStepButtons();
  markPlaying();
}

function markPlaying() {
  $$('[data-song]').forEach(row => row.classList.toggle('playing', row.dataset.song === player.file?.name));
}

async function loadWave(file) {
  player.peaks = null;
  drawSeek();
  await new Promise(resolve => setTimeout(resolve, 500)); // The song starts first; skipped songs are not read.
  if (player.file !== file) return;
  const peaks = await loadPeaks(file);
  if (player.file !== file) return;
  player.peaks = peaks;
  drawSeek();
}

const songLength = () => Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : player.file?.duration || 0;

function drawSeek() {
  const length = songLength();
  const at = length ? Math.min(1, audio.currentTime / length) : 0;
  drawWave($('#seekWave canvas'), player.peaks, 0, at);
  $('#timeNow').textContent = time(audio.currentTime);
  $('#timeEnd').textContent = time(length);
  const seek = $('#seek');
  seek.value = Math.round(at * 1000);
  seek.setAttribute('aria-valuetext', time(audio.currentTime));
}

function setVolume(value) {
  audio.volume = value / 100;
  audio.muted = false;
  const slider = $('#volume');
  slider.value = value;
  slider.style.setProperty('--fill', `${value}%`);
  showMute();
}

function showMute() {
  $('#btnMute').replaceChildren(icon(audio.muted || audio.volume === 0 ? 'mute' : 'volume'));
}

// ---------- Now playing ----------

function showNow(open) {
  const now = $('#nowPlaying');
  if (now.hidden === !open) return;
  now.hidden = !open;
  $('#stage').inert = $('.rail').inert = open;
  if (open) { loadLyrics(); runSpectrum(); } else $('#btnNowOpen').focus();
}

const lyrics = { name: null, raw: '', lines: [] };

async function loadLyrics() {
  const { file } = player;
  if (!file || lyrics.name === file.name) return;
  Object.assign(lyrics, { name: file.name, raw: '', lines: [] });
  const box = $('#lyricsBox');
  const message = text => box.replaceChildren(el('div.empty', {}, text));
  $('#btnSaveLrc').hidden = true;
  if (file.name.startsWith('Mazekty_DJ_Mix_')) return message(t('lyrics_not_found')); // Two songs in one.
  message(t('lyrics_loading'));
  const { title, artist } = songInfo(file);
  try {
    const query = new URLSearchParams({ title, ...(artist && { artist }) });
    const data = await api(`/api/lyrics?${query}`);
    if (lyrics.name !== file.name) return;
    const text = data.synced_lyrics || data.plain_lyrics;
    if (!data.found || !text) return message(t('lyrics_not_found'));
    lyrics.raw = text;
    $('#btnSaveLrc').hidden = false;
    lyrics.lines = data.synced_lyrics ? parseLrc(text) : [];
    box.scrollTop = 0;
    box.replaceChildren(...(lyrics.lines.length
      ? lyrics.lines.map(line => el('button', { type: 'button', onclick: () => { audio.currentTime = line.at; } }, line.text))
      : [el('p.plain', {}, text)]));
  } catch (err) {
    lyrics.name = null; // Lets the next opening try again.
    message(err.message);
  }
}

function parseLrc(text) {
  const stamp = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  return text.split('\n').flatMap(line => {
    const words = line.replace(stamp, '').trim();
    return words ? [...line.matchAll(stamp)].map(m => ({ at: m[1] * 60 + Number(m[2]) + Number(`0.${m[3] || 0}`), text: words })) : [];
  }).sort((a, b) => a.at - b.at);
}

function followLyrics() {
  if ($('#nowPlaying').hidden || !lyrics.lines.length) return;
  const at = lyrics.lines.findLastIndex(line => audio.currentTime >= line.at);
  const box = $('#lyricsBox');
  if (box.children[at]?.classList.contains('now-line')) return;
  $('.now-line', box)?.classList.remove('now-line');
  const line = box.children[at];
  if (!line) return;
  line.classList.add('now-line');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  box.scrollTo({ top: line.offsetTop - box.offsetTop - box.clientHeight * 0.32, behavior: calm ? 'auto' : 'smooth' });
}

let analyser = null;

function runSpectrum() {
  const canvas = $('#spectrum');
  canvas.hidden = !state.prefs.spectrum;
  if (canvas.hidden) return;
  if (!analyser) {
    const context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 128;
    context.createMediaElementSource(audio).connect(analyser).connect(context.destination);
    audio.addEventListener('play', () => context.resume());
    context.resume();
  }
  const levels = new Uint8Array(analyser.frequencyBinCount);
  const g = canvas.getContext('2d');
  const color = getComputedStyle(canvas).getPropertyValue('--accent');
  const frame = () => {
    if ($('#nowPlaying').hidden || canvas.hidden) return;
    analyser.getByteFrequencyData(levels);
    g.clearRect(0, 0, 640, 120);
    g.fillStyle = color;
    for (let i = 0; i < 48; i++) {
      const h = Math.max(4, levels[i] / 255 * 120);
      g.beginPath(); g.roundRect(i * 13.4, 120 - h, 8, h, 4); g.fill();
    }
    requestAnimationFrame(frame);
  };
  frame();
}

// ---------- Menu ----------

let sleepTimer = null;

function setSleep(minutes) {
  clearTimeout(sleepTimer);
  sleepTimer = minutes ? setTimeout(() => { sleepTimer = null; audio.pause(); }, minutes * 60000) : null;
  if (minutes) notify(t('sleep_set', { n: minutes }), 'success');
}

function playerMenu(e) {
  const button = e.currentTarget;
  const submenu = items => setTimeout(() => openMenu(button, items));
  const rate = state.prefs.speedRate || 1;
  openMenu(button, [
    { icon: 'lyrics', label: t('lyrics_title'), run: () => showNow(true) },
    { icon: 'boost', label: t('btn_visualizer'), run: () => {
      savePrefs({ spectrum: !state.prefs.spectrum || $('#nowPlaying').hidden });
      showNow(true);
      runSpectrum();
    } },
    { icon: 'clock', label: `${t('player_speed')} (${rate}×)`, run: () => submenu(SPEEDS.map(s => ({
      label: `${s}×`, checked: s === rate, run: () => { audio.playbackRate = s; savePrefs({ speedRate: s }); }
    }))) },
    { icon: 'moon', label: t('btn_sleep_timer'), run: () => submenu([
      ...[15, 30, 45, 60].map(n => ({ icon: 'moon', label: t('sleep_minutes', { n }), run: () => setSleep(n) })),
      sleepTimer !== null && { icon: 'x', label: t('sleep_cancel'), run: () => setSleep(0) }
    ]) },
    null,
    { icon: 'heart', label: t(isFavorite(player.file.name) ? 'fav_remove' : 'fav_add'), run: () => toggleFavorite(player.file.name) },
    { icon: 'plus', label: t('btn_add_to_playlist'), run: () => addToPlaylist([player.file.name]) },
    { icon: 'x', label: t('player_close'), run: closePlayer }
  ]);
}

// ---------- Events ----------

function initPlayer() {
  setVolume(state.prefs.volume ?? 100);
  $('#btnPlay').addEventListener('click', togglePlay);
  $('#btnPrev').addEventListener('click', () => step(-1));
  $('#btnNext').addEventListener('click', () => step(1));
  $('#seek').addEventListener('input', e => { audio.currentTime = e.target.value / 1000 * songLength(); drawSeek(); });
  $('#volume').addEventListener('input', e => setVolume(Number(e.target.value)));
  $('#volume').addEventListener('change', e => savePrefs({ volume: Number(e.target.value) }));
  $('#btnMute').addEventListener('click', () => { audio.muted = !audio.muted; showMute(); });
  $('#btnRepeat').addEventListener('click', e => { audio.loop = !audio.loop; e.currentTarget.setAttribute('aria-pressed', audio.loop); });
  $('#btnPlayerMore').addEventListener('click', playerMenu);
  $('#btnNowOpen').addEventListener('click', () => showNow($('#nowPlaying').hidden));
  $('#btnNowClose').addEventListener('click', () => showNow(false));
  $('#btnSaveLrc').addEventListener('click', async () => {
    try {
      await post('/api/lyrics/save-lrc', { filename: lyrics.name, lyrics: lyrics.raw });
      notify(t('lrc_saved'), 'success');
    } catch (err) { fail(err); }
  });

  audio.addEventListener('timeupdate', () => { drawSeek(); followLyrics(); });
  audio.addEventListener('loadedmetadata', drawSeek);
  audio.addEventListener('ended', () => step(1));
  const showState = () => {
    const playing = !audio.paused && !audio.ended;
    document.body.classList.toggle('is-playing', playing);
    $('#btnPlay').replaceChildren(icon(playing ? 'pause' : 'play'));
    $('#btnPlay').setAttribute('aria-label', t(playing ? 'player_pause' : 'player_play'));
  };
  ['play', 'pause', 'ended'].forEach(name => audio.addEventListener(name, showState));
  new ResizeObserver(drawSeek).observe($('#seekWave'));

  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
  }

  // Space, arrows, M and L, as long as nothing else is using the keyboard.
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [role=tab], [role=radio]')) return;
    if (e.key === 'Escape') return showNow(false);
    if (!player.file) return;
    const onButton = e.target.closest('button, a, summary');
    const act = {
      ' ': () => !onButton && togglePlay(),
      ArrowRight: () => { audio.currentTime += 5; },
      ArrowLeft: () => { audio.currentTime -= 5; },
      KeyM: () => { audio.muted = !audio.muted; showMute(); },
      KeyL: () => showNow($('#nowPlaying').hidden)
    }[e.key.length > 1 || e.key === ' ' ? e.key : e.code];
    if (act && act() !== false) e.preventDefault();
  });
}
