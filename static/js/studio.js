// The studio: every tool saves a new copy next to the song.

const studio = { tool: null, song: null, values: {} };

const slider = (key, label, min, max, stepBy, value, show) => ({ type: 'slider', key, label, min, max, step: stepBy, value, show });
const EQ_STYLES = [['bass_boost', 'opt_eq_bass'], ['vocal_clarity', 'opt_eq_vocal'], ['rock', 'opt_eq_rock'], ['electronic', 'opt_eq_electro'], ['podcast', 'opt_eq_podcast']];

const TOOLS = [
  { id: 'trim', group: 'group_cut', icon: 'cut', text: 'trimmer', url: '/api/trim', custom: trimFields,
    body: v => ({ start: v.start, end: v.end, is_ringtone: v.ringtone === true }) },
  { id: 'merge', group: 'group_cut', icon: 'merge', text: 'merger', url: '/api/studio/merge', songs: 2,
    fields: [slider('fade', 'crossfade_duration', 0, 12, 1, 4, v => t('seconds_short', { n: v }))],
    body: (v, song) => ({ filenames: [song, v.second], crossfade: v.fade }) },
  { id: 'silence', group: 'group_cut', icon: 'silence', text: 'silence', url: '/api/remove-silence' },
  { id: 'karaoke', group: 'group_voice', icon: 'mic', text: 'vocal_remover', button: 'btn_vocal_execute', url: '/api/vocal-remove' },
  { id: 'stems', group: 'group_voice', icon: 'layers', text: 'stems', url: '/api/studio/stems' },
  { id: 'pitch', group: 'group_voice', icon: 'pitch', text: 'pitch_shifter', button: 'btn_pitch_execute', url: '/api/pitch-speed',
    fields: [
      slider('pitch', 'pitch_label', -6, 6, 1, 0, v => v === 0 ? t('pitch_original') : `${v > 0 ? '+' : '−'}${Math.abs(v)} ${t('pitch_unit')}`),
      slider('speed', 'speed_label', 0.5, 2, 0.1, 1, v => `${v.toFixed(1)}×`)
    ],
    body: v => ({ pitch: v.pitch, speed: v.speed }) },
  { id: 'enhance', group: 'group_sound', icon: 'boost', text: 'enhancer', button: 'btn_enhance_execute', url: '/api/enhance',
    fields: [{ type: 'switch', key: 'normalize', label: 'loudnorm_label', value: true }, { type: 'switch', key: 'bass_boost', label: 'bassboost_label', value: true }],
    body: v => ({ normalize: v.normalize, bass_boost: v.bass_boost }) },
  { id: 'eq', group: 'group_sound', icon: 'studio', text: 'equalizer', button: 'btn_eq_execute', url: '/api/equalizer',
    fields: [{ type: 'select', key: 'preset', label: 'eq_preset_label', value: 'bass_boost', options: () => EQ_STYLES.map(([v, k]) => [v, t(k)]) }],
    body: v => ({ preset: v.preset }) },
  { id: 'spatial', group: 'group_sound', icon: 'headphones', text: 'spatial', url: '/api/spatial-8d' },
  { id: 'denoise', group: 'group_sound', icon: 'sparkle', text: 'denoise', url: '/api/studio/denoise' },
  { id: 'art', group: 'group_files', icon: 'image', text: 'art', url: '/api/replace-artwork', custom: artFields },
  { id: 'identify', group: 'group_files', icon: 'tag', text: 'identify', url: '/api/studio/identify' },
  { id: 'convert', group: 'group_files', icon: 'convert', text: 'converter', button: 'btn_convert_execute', url: '/api/batch-convert', songs: 0,
    fields: [
      { type: 'select', key: 'format', label: 'format_label', value: 'mp3', options: () => [['mp3', 'MP3'], ['m4a', 'M4A'], ['flac', 'FLAC'], ['wav', 'WAV']] },
      { type: 'select', key: 'bitrate', label: 'quality_label', value: '320', options: () => AUDIO_QUALITIES.map(q => [q, `\u200e${q} kbps`]) }
    ],
    body: v => ({ target_format: v.format, bitrate: v.bitrate }) }
];
const BUTTONS = {
  trim: 'btn_trim_execute', merge: 'btn_merge_execute', silence: 'btn_silence_execute', stems: 'btn_stems_execute',
  spatial: 'btn_spatial_execute', denoise: 'btn_denoise_execute', art: 'btn_art_execute', identify: 'btn_identify_execute'
};

let stopPreview = () => {};

function openTool(id, song) {
  stopPreview();
  studio.tool = id;
  studio.values = {};
  studio.busy = false;
  if (song) studio.song = song;
  openView('studio');
  drawStudio();
  $('#stage').scrollTop = 0;
}

function drawStudio() {
  const tool = TOOLS.find(x => x.id === studio.tool);
  $('#studioHome').hidden = Boolean(tool);
  $('#studioTool').hidden = !tool;
  if (tool) return drawTool(tool);

  const groups = [...new Set(TOOLS.map(x => x.group))];
  $('#studioGroups').replaceChildren(...groups.flatMap(group => [
    el('h2.group-title', {}, t(group)),
    el('div.tools', {}, ...TOOLS.filter(x => x.group === group).map(x =>
      el('button.tool', { type: 'button', onclick: () => openTool(x.id) },
        el('span.tool-icon', {}, icon(x.icon)),
        el('span', {}, el('strong', {}, t(`${x.text}_title`)), el('span', {}, t(`${x.text}_desc`))))))
  ]));
}

// The library changed: refresh the open tool unless the user is in the middle of using it.
function renderStudioTool() {
  if (studio.song && !findFile(studio.song)) studio.song = null;
  if (!studio.tool || (!studio.song && !studio.busy)) drawStudio();
}

function songButton(label, name, onpick) {
  const file = name && findFile(name);
  return el('div.field', {}, el('span', {}, label),
    el('button.song-pick', { type: 'button', onclick: () => pickSongs({ title: label, onpick: ([picked]) => onpick(picked) }) },
      file ? coverImg(file) : el('span.tool-icon', {}, icon('music')),
      file ? songText(file, file.duration ? time(file.duration) : '') : el('span.muted', {}, t('choose_song')),
      icon('down')));
}

function field(def, values) {
  values[def.key] ??= def.value;
  const label = t(def.label);
  if (def.type === 'switch') {
    return el('label.switch', {}, el('input', { type: 'checkbox', checked: values[def.key], onchange: e => { values[def.key] = e.target.checked; } }), el('span', {}, label));
  }
  if (def.type === 'select') {
    const select = el('select.select', { onchange: e => { values[def.key] = e.target.value; } });
    fillSelect(select, def.options(), values[def.key]);
    return el('label.field', {}, el('span', {}, label), select);
  }
  const output = el('output');
  const input = el('input', { type: 'range', min: def.min, max: def.max, step: def.step, value: values[def.key] });
  const show = () => {
    values[def.key] = Number(input.value);
    output.textContent = def.show(values[def.key]);
    input.style.setProperty('--fill', `${(input.value - def.min) / (def.max - def.min) * 100}%`);
  };
  input.addEventListener('input', show);
  show();
  return el('label.field', {}, el('span', {}, label), el('div.slider-line', {}, input, output));
}

function drawTool(tool) {
  const { values } = studio;
  const redraw = () => { stopPreview(); drawTool(tool); };
  const needs = tool.songs ?? 1;
  const ready = needs === 0 || (studio.song && (needs < 2 || values.second));
  const result = el('div', { role: 'status' });
  const run = el('button.btn.primary', { type: 'button', disabled: !ready, onclick: () => runTool(tool, run, result) },
    icon(tool.icon), el('span', {}, t(tool.button || BUTTONS[tool.id])));

  $('#studioTool').replaceChildren(
    el('button.btn.ghost.small.back', { type: 'button', onclick: () => { stopPreview(); studio.tool = null; drawStudio(); } }, icon('back'), t('nav_studio')),
    el('div.tool-head', {}, el('span.tool-icon', {}, icon(tool.icon)), el('div', {}, el('h1', {}, t(`${tool.text}_title`)), el('p', {}, t(`${tool.text}_desc`)))),
    el('div.panel.tool-panel', {},
      needs > 0 && songButton(t(needs === 2 ? 'select_track1_label' : 'song_label'), studio.song, name => { studio.song = name; redraw(); }),
      needs === 2 && songButton(t('select_track2_label'), values.second, name => { values.second = name; redraw(); }),
      ready && tool.custom?.(findFile(studio.song), values),
      ...(tool.fields || []).map(def => field(def, values)),
      el('div.actions', {}, run),
      result));
}

async function runTool(tool, button, result) {
  const file = findFile(studio.song);
  const { values } = studio;
  stopPreview();
  if (tool.id === 'art' && !values.image) return notify(t('art_need_image'));
  if (!requirePro(() => runTool(tool, button, result))) return;
  studio.busy = true;
  button.disabled = true;
  button.classList.add('busy');
  result.replaceChildren(el('p.muted', {}, t('working')));
  try {
    if (tool.id === 'identify') {
      const found = await findDetails(file);
      result.replaceChildren();
      return editInfo(file, { title: found.title, artist: found.artist, album: found.album, year: found.year, genre: found.genre });
    }
    let data;
    if (tool.id === 'art') {
      releaseFile(file.name);
      const form = new FormData();
      form.append('filename', file.name);
      form.append('image', values.image);
      data = await api(tool.url, { method: 'POST', form });
    } else {
      data = await post(tool.url, { ...(tool.songs === undefined && { filename: file.name }), ...tool.body?.(values, studio.song) });
    }
    await loadLibrary();
    playSound('success');
    const names = data.stems ? Object.values(data.stems) : data.filename ? [data.filename] : [];
    const message = {
      stems: () => t('stems_done'), art: () => t('art_done'), convert: () => t('convert_done', { ok: data.converted, bad: data.failed })
    }[tool.id]?.();
    result.replaceChildren(el('div.rows', {}, message && el('p.note', {}, message),
      ...(tool.id === 'art' ? [] : names).map(name => {
        const made = findFile(name);
        return made && el('div.result', { 'data-song': name },
          playButton(made, () => playOrPause(names, names.indexOf(name))), songText(made, made.duration ? time(made.duration) : ''));
      })));
  } catch (err) {
    playSound('error');
    result.replaceChildren(el('p.note.error', { dir: 'auto' }, err.message));
  } finally {
    studio.busy = false;
    button.disabled = false;
    button.classList.remove('busy');
  }
}

// ---------- Cover ----------

function artFields(file, values) {
  const preview = el('img', { alt: '' });
  if (values.image) preview.src = URL.createObjectURL(values.image);
  else setCover(preview, file);
  const input = el('input', {
    type: 'file', accept: 'image/png,image/jpeg', hidden: true,
    onchange: () => { if (input.files[0]) { values.image = input.files[0]; preview.src = URL.createObjectURL(values.image); } }
  });
  return el('div.art-pick', {}, preview, el('div.field', {}, el('span', {}, t('select_image_label')),
    el('button.btn', { type: 'button', onclick: () => input.click() }, icon('image'), t('btn_import_cookies')), input));
}

// ---------- Cutting ----------

function trimFields(file, values) {
  const length = file.duration || 60;
  values.start ??= 0;
  values.end ??= Math.min(30, length);
  const least = Math.min(1, length);
  const preview = new Audio();
  let peaks = null;

  const canvas = el('canvas');
  const part = el('div.trim-part');
  const now = el('div.trim-now', { hidden: true });
  const edge = (key, label) => el('button.trim-edge', {
    type: 'button', role: 'slider', 'aria-label': t(label), 'aria-valuemin': 0, 'aria-valuemax': length,
    onkeydown: e => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key];
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      set(key, values[key] + by * (e.shiftKey ? 5 : 0.5));
    }
  });
  const edges = { start: edge('start', 'start_sec_label'), end: edge('end', 'end_sec_label') };
  const wave = el('div.trim', { dir: 'ltr' }, canvas, part, edges.start, edges.end, now);
  const number = (key, label) => el('input.input', { type: 'number', min: 0, max: length, step: 0.1, 'aria-label': t(label), onchange: e => set(key, Number(e.target.value)) });
  const inputs = { start: number('start', 'start_sec_label'), end: number('end', 'end_sec_label') };
  const total = el('span.muted');

  function set(key, value) {
    value = Math.round(value * 10) / 10;
    values[key] = key === 'start' ? Math.max(0, Math.min(value, values.end - least)) : Math.min(length, Math.max(value, values.start + least));
    draw();
  }
  function draw() {
    const from = values.start / length;
    const to = values.end / length;
    part.style.left = edges.start.style.left = `${from * 100}%`;
    part.style.width = `${(to - from) * 100}%`;
    edges.end.style.left = `${to * 100}%`;
    for (const key of ['start', 'end']) {
      inputs[key].value = values[key];
      edges[key].setAttribute('aria-valuenow', values[key]);
      edges[key].setAttribute('aria-valuetext', time(values[key]));
    }
    total.textContent = `${time(values.start)} – ${time(values.end)} (${t('seconds_short', { n: Math.round((values.end - values.start) * 10) / 10 })})`;
    drawWave(canvas, peaks, from, to);
  }

  wave.addEventListener('pointerdown', e => {
    const box = wave.getBoundingClientRect();
    const at = ev => (ev.clientX - box.left) / box.width * length;
    const begin = at(e);
    const { start, end } = values;
    const key = e.target === edges.start ? 'start' : e.target === edges.end ? 'end' : null;
    if (!key && e.target !== part) return;
    wave.setPointerCapture(e.pointerId);
    const move = ev => {
      if (key) return set(key, at(ev));
      const by = Math.max(-start, Math.min(at(ev) - begin, length - end));
      values.start = Math.round((start + by) * 10) / 10;
      values.end = Math.round((end + by) * 10) / 10;
      draw();
    };
    wave.addEventListener('pointermove', move);
    wave.addEventListener('lostpointercapture', () => wave.removeEventListener('pointermove', move), { once: true });
  });

  const listen = el('button.btn', { type: 'button', onclick: () => preview.paused ? play() : stop() });
  const label = () => setButton(listen, preview.paused ? 'play' : 'pause', t('trim_listen'));
  const stop = () => { preview.pause(); now.hidden = true; };
  function play() {
    pausePlayer();
    if (!preview.src) preview.src = audioUrl(file);
    preview.currentTime = values.start;
    preview.play().catch(() => {});
    now.hidden = false;
  }
  preview.addEventListener('timeupdate', () => {
    now.style.left = `${preview.currentTime / length * 100}%`;
    if (preview.currentTime >= values.end) stop();
  });
  ['play', 'pause'].forEach(name => preview.addEventListener(name, label));
  audio.addEventListener('play', stop);
  label();

  stopPreview = () => {
    stop();
    preview.removeAttribute('src');
    audio.removeEventListener('play', stop);
    stopPreview = () => {};
  };
  new ResizeObserver(draw).observe(wave);
  loadPeaks(file).then(found => { peaks = found; draw(); });

  return el('div.field', {},
    el('span', {}, t('trim_hint')), wave,
    el('div.trim-times', {},
      el('label.field', {}, el('span', {}, t('start_sec_label')), inputs.start),
      el('label.field', {}, el('span', {}, t('end_sec_label')), inputs.end),
      listen, total),
    el('label.switch', {}, el('input', { type: 'checkbox', checked: values.ringtone === true, onchange: e => { values.ringtone = e.target.checked; } }), el('span', {}, t('make_ringtone_label'))));
}
