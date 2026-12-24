// Shared state and building blocks: texts, elements, toasts, dialogs, menus, covers.

const state = {
  lang: 'ar',
  folder: '',
  config: {},
  prefs: {},
  isPro: null, // null until the server answers
  licenseId: null,
  library: [],
  playlists: []
};

// ---------- Texts ----------

const LANGUAGES = {
  ar: 'العربية', en: 'English', es: 'Español', fr: 'Français',
  de: 'Deutsch', tr: 'Türkçe', pt: 'Português', ru: 'Русский'
};

function t(key, vars) {
  const text = I18N[state.lang]?.[key] ?? I18N.en[key] ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (all, name) => vars[name] ?? all) : text;
}

function applyTexts(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(n => { n.placeholder = t(n.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-label]').forEach(n => {
    n.setAttribute('aria-label', t(n.dataset.i18nLabel));
    if (n.matches('.icon-btn')) n.title = t(n.dataset.i18nLabel);
  });
}

// ---------- Elements ----------

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// el('button.btn.primary', { onclick }, 'Text', otherElement). Text is never read as HTML.
function el(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'dir' && key !== 'list') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

function iconButton(name, label, onclick, props = {}) {
  return el('button.icon-btn', { type: 'button', title: label, 'aria-label': label, onclick, ...props }, icon(name));
}

function setButton(button, iconName, text) {
  button.replaceChildren(...[iconName && icon(iconName), el('span', {}, text)].filter(Boolean));
}

function fillSelect(select, options, value = select.value) {
  select.replaceChildren(...options.map(([v, label]) => el('option', { value: v }, label)));
  if (options.some(([v]) => String(v) === String(value))) select.value = value;
}

function emptyState(iconName, title, text, action) {
  return el('div.empty', {}, el('div.empty-icon', {}, icon(iconName)), el('h3', {}, title), text && el('p', {}, text), action);
}

// ---------- Server ----------

// FastAPI sends a list as "detail" when a field is wrong; only show texts meant for people.
async function api(url, { method = 'GET', body, form } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: form || (body && JSON.stringify(body))
    });
  } catch {
    throw new Error(t('conn_error'));
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 402) setPro(false, null);
  if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : t('conn_error'));
  return data;
}

const post = (url, body = {}) => api(url, { method: 'POST', body });
const fail = err => notify(err.message || t('conn_error'), 'error');

// The desktop window does not keep localStorage between runs, so choices live on the server.
function savePrefs(changes) {
  Object.assign(state.prefs, changes);
  post('/api/config', { ui_prefs: state.prefs }).catch(() => {});
}

// ---------- Toasts ----------

function notify(text, kind = 'info', action = null) {
  const box = $('#toasts');
  const close = () => { toast.classList.add('leaving'); setTimeout(() => toast.remove(), 200); };
  const toast = el(`div.toast.${kind}`, {},
    icon({ error: 'alert', success: 'check', info: 'music' }[kind]),
    el('span', { dir: 'auto' }, text),
    action && el('button.btn.small', { type: 'button', onclick: () => { close(); action.run(); } }, action.label),
    iconButton('x', t('btn_close'), close));
  box.append(toast);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(close, action ? 9000 : kind === 'error' ? 7000 : 3800);
}

// ---------- Dialogs ----------

// submit() runs on OK. If it throws, the message stays inside the dialog; returning false keeps it open.
function openDialog({ title, text, body, okLabel, cancelLabel, danger, wide, submit, onclose }) {
  const error = el('p.dialog-error', { role: 'alert', hidden: true });
  const ok = okLabel && el(`button.btn.${danger ? 'danger' : 'primary'}`, { type: 'submit' }, okLabel);
  const dialog = el(`dialog.dialog${wide ? '.wide' : ''}`, {},
    el('form', {
      onsubmit: async e => {
        e.preventDefault();
        if (!ok) return;
        ok.disabled = true;
        ok.classList.add('busy');
        error.hidden = true;
        try {
          if (await submit?.() !== false) dialog.close();
        } catch (err) {
          error.textContent = err.message || t('conn_error');
          error.hidden = false;
        } finally {
          ok.disabled = false;
          ok.classList.remove('busy');
        }
      }
    },
      el('div.dialog-head', {}, el('h2', { dir: 'auto' }, title), iconButton('x', t('btn_close'), () => dialog.close())),
      text && el('p.muted', { dir: 'auto' }, text),
      body,
      error,
      el('div.dialog-foot', {},
        el('button.btn', { type: 'button', onclick: () => dialog.close() }, cancelLabel || t(ok ? 'btn_cancel' : 'btn_close')),
        ok)));
  dialog.setOk = (label, enabled = true) => { ok.textContent = label; ok.disabled = !enabled; };
  dialog.addEventListener('close', () => { dialog.remove(); onclose?.(); });
  dialog.addEventListener('mousedown', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', e => e.stopPropagation()); // Keeps player shortcuts out.
  document.body.append(dialog);
  dialog.showModal();
  const field = $('input:not([type=checkbox]), textarea', dialog);
  if (field) { field.focus(); field.select?.(); } else ok?.focus();
  return dialog;
}

function askConfirm({ title, text, okLabel, danger = true }) {
  return new Promise(resolve => {
    let yes = false;
    openDialog({ title, text, okLabel, danger, submit: () => { yes = true; }, onclose: () => resolve(yes) });
  });
}

function askText({ title, text, value = '', placeholder = '', okLabel, multiline, submit }) {
  const field = multiline
    ? el('textarea.input', { rows: 5, dir: 'ltr', spellcheck: false, value, 'aria-label': title })
    : el('input.input', { type: 'text', dir: 'auto', spellcheck: false, value, placeholder, 'aria-label': title });
  return openDialog({ title, text, body: field, okLabel, submit: () => submit(field.value.trim()) });
}

// ---------- Menus ----------

let closeMenu = () => {};

// items: { icon, label, run, danger, checked, pro } or null for a line between groups.
function openMenu(anchor, items) {
  const wasOpen = anchor.getAttribute('aria-expanded') === 'true';
  closeMenu();
  if (wasOpen) return;
  const menu = el('div.menu', { role: 'menu' });
  items.filter(i => i !== undefined && i !== false).forEach(item => {
    if (item === null) return menu.append(el('hr'));
    menu.append(el(`button${item.danger ? '.danger' : ''}`, {
      type: 'button',
      role: item.checked === undefined ? 'menuitem' : 'menuitemradio',
      'aria-checked': item.checked === undefined ? undefined : String(item.checked),
      onclick: () => {
        close();
        if (!item.pro || requirePro(item.run)) item.run();
      }
    }, item.checked === undefined ? icon(item.icon) : item.checked ? icon('check') : el('span.icon'),
      el('span', { dir: 'auto' }, item.label),
      item.pro && state.isPro === false && el('span.lock', {}, icon('lock'))));
  });

  const buttons = $$('button', menu);
  const outside = e => { if (!menu.contains(e.target) && !anchor.contains(e.target)) close(); };
  const keys = e => {
    const at = buttons.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      buttons[(next + buttons.length) % buttons.length].focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close();
      anchor.focus();
    }
    e.stopPropagation();
  };
  function close() {
    menu.remove();
    anchor.removeAttribute('aria-expanded');
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('resize', close);
    $('#stage').removeEventListener('scroll', close);
    closeMenu = () => {};
  }
  closeMenu = close;
  anchor.setAttribute('aria-expanded', 'true');
  menu.addEventListener('keydown', keys);
  document.addEventListener('pointerdown', outside, true);
  window.addEventListener('resize', close);
  $('#stage').addEventListener('scroll', close);
  document.body.append(menu);

  const at = anchor.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = menu;
  const rtl = document.dir === 'rtl';
  const left = rtl ? at.left : at.right - w;
  menu.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
  menu.style.top = `${at.bottom + h + 14 > innerHeight ? Math.max(8, at.top - h - 6) : at.bottom + 6}px`;
  buttons[0]?.focus();
}

// ---------- Tabs ----------

function showTab(group, name) {
  $$(`[data-tabs="${group}"] [data-tab]`).forEach(b => {
    const on = b.dataset.tab === name;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
  });
  $$(`#view-${group} [data-panel]`).forEach(p => { p.hidden = p.dataset.panel !== name; });
}

document.addEventListener('keydown', e => {
  if (!e.target.matches?.('[role=tab], [role=radio]') || !e.key.startsWith('Arrow')) return;
  const all = $$('[role]', e.target.parentElement);
  const forward = (e.key === 'ArrowLeft') === (document.dir === 'rtl');
  const next = all[(all.indexOf(e.target) + (forward ? 1 : -1) + all.length) % all.length];
  e.preventDefault();
  e.stopPropagation();
  next.focus();
  next.click();
});

// ---------- Songs: names, times and covers ----------

const VERSION_NAMES = [
  [/_karaoke_inst$/, 'vocal_remover_title'], [/_8D_spatial$/, 'spatial_title'], [/_ringtone$/, 'ver_ringtone'],
  [/_trimmed$/, 'ver_trimmed'], [/_boosted$/, 'ver_boosted'], [/_studio_enhanced$/, 'enhancer_title'],
  [/_denoised$/, 'denoise_title'], [/_clean_silence$/, 'silence_title'], [/_converted$/, 'ver_converted'],
  [/_pitch_[+-]\d+\.\d_speed_\d+\.\dx$/, 'pitch_shifter_title'], [/_eq_[a-z0-9_]+$/, 'equalizer_title'],
  [/_stems_vocals$/, 'ver_vocals'], [/_stems_instruments$/, 'ver_music'], [/_stems_bass$/, 'ver_bass'],
  [/_stems_drums$/, 'ver_drums'], [/_\d+p_lite$/, 'ver_lite']
];

// Words YouTube titles carry that say nothing about the song.
const NOISE = /\s*[([](?:official[^)\]]*|lyrics?(?: video)?|audio|video|music video|hd|hq|4k|\d{3,4}p|visuali[sz]er)[)\]]/gi;

// The consonants of a text, so "Tamer Hosny" and "تامر حسني" are found by each other. Same rules as song_names.py.
const ARABIC_SOUNDS = {
  ب: 'b', ت: 't', ث: 's', ج: 'g', ح: 'h', خ: 'k', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: '$', ص: 's', ض: 'd',
  ط: 't', ظ: 'z', غ: 'g', ف: 'f', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: '', ڤ: 'f', پ: 'b', چ: 'g'
};
const LATIN_SOUNDS = { sh: '$', ch: '$', kh: 'k', gh: 'g', th: 's', ph: 'f', ou: '', x: 'ks' };
const SKIPPED_WORDS = new Set(['el', 'al', 'ft', 'feat', 'و']);

const plainText = text => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const wordsOf = text => plainText(text).replace(/['’`]/g, '').match(/[\p{L}\p{N}]+/gu) || [];

function soundOf(word) {
  word = word.replace(/(.)\1+/g, '$1');
  if (/[\u0600-\u06ff]/.test(word)) {
    const sounds = text => [...text].map(c => ARABIC_SOUNDS[c] ?? (/\d/.test(c) ? c : '')).join('');
    const bare = sounds(word.replace(/^[اأإ]ل/, ''));
    word = bare.length > 1 ? bare : sounds(word); // "الحب" is "Hob", but "اليسا" is a name.
  } else {
    word = word.replace(/(?<=[a-z])[23]|[23](?=[a-z])/g, '').replace(/(?<=[a-z])7|7(?=[a-z])/g, 'h').replace(/(?<=[a-z])5|5(?=[a-z])/g, 'k')
      .replace(/(?<!s)c(?=[eiy])/g, 's').replace(/sh|ch|kh|gh|th|ph|ou|x/g, pair => LATIN_SOUNDS[pair])
      .replace(/[jcpv]/g, c => ({ j: 'g', c: 'k', p: 'b', v: 'f' })[c]).replace(/[aeiouywq]/g, '');
  }
  return word;
}

const soundsOf = text => wordsOf(text).filter(w => !SKIPPED_WORDS.has(w)).map(soundOf).filter(Boolean);
const soundKey = text => soundsOf(text).join('');

// Every word of the query has to be in the name, the artist or the title, as written or as it sounds.
const searchCache = new WeakMap();

function matchesQuery(file, query) {
  if (!query.trim()) return true;
  let entry = searchCache.get(file);
  if (!entry) {
    const text = [file.name, file.artist, file.title].filter(Boolean).join(' ');
    entry = { text: plainText(text), sounds: soundsOf(text) };
    searchCache.set(file, entry);
  }
  if (plainText(query).trim().split(/\s+/).every(word => entry.text.includes(word))) return true;
  const sounds = soundsOf(query).filter(s => s.length > 1);
  return sounds.length > 0 && sounds.every(s => entry.sounds.some(x => s.length > 2 ? x.startsWith(s) : x === s));
}

// The file name decides what is shown, so a rename is always visible. The tag only fills in the artist.
function songInfo(file) {
  let stem = file.name.replace(/\.[^.]+$/, '').replace(/^Mazekty_DJ_Mix_\d+$/, 'DJ Mix');
  let version = '';
  for (const [pattern, key] of VERSION_NAMES) {
    if (pattern.test(stem)) {
      stem = stem.replace(pattern, '');
      version = t(key);
      break;
    }
  }
  // The server tidies the names of the library; other lists have only the file name.
  if (file.shown_title && !version) return { title: file.shown_title, artist: file.shown_artist || file.artist || '', version };
  const clean = stem.replace(NOISE, '').replace(/\s{2,}/g, ' ').trim() || stem;
  const cut = clean.indexOf(' - ');
  const title = cut > 0 ? clean.slice(cut + 3).trim() : clean;
  if (cut > 0 && file.artist && soundKey(title) && soundKey(title) === soundKey(file.artist)) {
    return { title: clean.slice(0, cut).trim(), artist: title, version }; // "Song - Artist"
  }
  return { title: title || clean, artist: cut > 0 && title ? clean.slice(0, cut).trim() : file.artist || '', version };
}

function time(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const mm = Math.floor(s / 60) % 60;
  return `${h ? `${h}:${String(mm).padStart(2, '0')}` : mm}:${String(s % 60).padStart(2, '0')}`;
}

const audioUrl = file => `/api/audio/${encodeURIComponent(file.name)}`;
const findFile = name => state.library.find(f => f.name === name);

// A song without a picture gets a drawn one: same name, same drawing, every time.
const COVER_COLORS = [
  ['#0E5A5E', '#FFB020', '#F6E7C8'], ['#7A1F3D', '#FF8A5C', '#FFE3D1'], ['#1F3B73', '#6FD0C5', '#EAF4F2'],
  ['#4B2A6B', '#FF4D6D', '#FFD9A0'], ['#0F6B4F', '#F4D35E', '#F2F7EE'], ['#B2432F', '#FFD166', '#2B1420'],
  ['#263A40', '#FF7F6B', '#CFE8E4'], ['#8A5A10', '#FFE0A3', '#33180B']
];

function drawnCover(name) {
  let seed = 2166136261;
  for (const ch of name) seed = Math.imul(seed ^ ch.codePointAt(0), 16777619) >>> 0;
  const pick = n => { seed = Math.imul(seed ^ (seed >>> 15), 1540483477) >>> 0; return (seed >>> 8) % n; };
  const [bg, one, two] = COVER_COLORS[pick(COVER_COLORS.length)];
  const [a, b] = pick(2) ? [one, two] : [two, one];
  let shapes = '';
  switch (pick(4)) {
    case 0: { // Star tile, like tent embroidery
      const turn = pick(3) * 15;
      const ring = 11 + pick(3) * 3;
      for (const [x, y] of [[50, 50], [0, 0], [100, 0], [0, 100], [100, 100]]) {
        shapes += `<g transform="translate(${x} ${y}) rotate(${turn})" fill="${a}"><rect x="-21" y="-21" width="42" height="42"/><rect x="-21" y="-21" width="42" height="42" transform="rotate(45)"/><circle r="${ring}" fill="${bg}"/><circle r="${ring - 8}" fill="${b}"/></g>`;
      }
      break;
    }
    case 1: { // Record grooves around a corner
      const x = pick(2) * 100;
      for (let r = 100; r > 8; r -= 15) shapes += `<circle cx="${x}" cy="100" r="${r}" fill="${(r / 5) % 2 ? a : bg}"/>`;
      shapes += `<circle cx="${x}" cy="100" r="13" fill="${b}"/>`;
      break;
    }
    case 2: // Sound bars
      for (let i = 0; i < 7; i++) {
        const h = 18 + pick(62);
        shapes += `<rect x="${11 + i * 11.6}" y="${50 - h / 2}" width="7" height="${h}" rx="3.5" fill="${i % 3 === 1 ? b : a}"/>`;
      }
      break;
    default: // Sun over waves
      shapes = `<circle cx="${30 + pick(40)}" cy="40" r="21" fill="${a}"/>`;
      for (let i = 0; i < 3; i++) {
        const y = 60 + i * 14;
        shapes += `<path d="M0 ${y}q12.500 -11 25 0t25 0t25 0t25 0V100H0Z" fill="${[b, a, bg][i]}" opacity="${[0.9, 0.75, 1][i]}"/>`;
      }
  }
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bg}"/>${shapes}</svg>`)}`;
}

function coverUrl(file) {
  // Edited copies often lose the picture: show the one of the song they came from.
  const source = file.has_cover ? file : (file.parent && findFile(file.parent)) || file;
  return source.has_cover
    ? `/api/cover/${encodeURIComponent(source.name)}?v=${source.modified}`
    : drawnCover(songInfo(source).title);
}

function setCover(img, file) {
  img.onerror = () => { img.onerror = null; img.src = drawnCover(songInfo(file).title); };
  img.src = coverUrl(file);
}

function coverImg(file) {
  const img = el('img.cover', { alt: '', loading: 'lazy', decoding: 'async' });
  setCover(img, file);
  return img;
}

function songText(file, extra) {
  const { title, artist, version } = songInfo(file);
  return el('span.song-text', {},
    el('strong', { dir: 'auto' }, title),
    el('span', { dir: 'auto' }, [version, artist, extra].filter(Boolean).join(' • ')));
}

// ---------- Song picker: used by playlists and the studio ----------

function pickSongs({ title, multi = false, exclude = [], onpick }) {
  const songs = state.library.filter(f => !f.is_video && !exclude.includes(f.name));
  const chosen = new Set();
  const list = el('div.rows.scroll.picker');
  const filter = el('input', { type: 'search', dir: 'auto', placeholder: t('filter_placeholder'), 'aria-label': t('filter_placeholder') });
  const render = () => {
    const shown = songs.filter(f => matchesQuery(f, filter.value));
    list.replaceChildren(...shown.map(f => el('label.row', {},
      coverImg(f), songText(f),
      el('span.time', {}, f.duration ? time(f.duration) : ''),
      el('input', {
        type: multi ? 'checkbox' : 'radio', name: 'pick', checked: chosen.has(f.name),
        onchange: e => {
          if (!multi) chosen.clear();
          e.target.checked ? chosen.add(f.name) : chosen.delete(f.name);
          updateOk();
          if (!multi) { dialog.close(); onpick([f.name]); }
        }
      }))));
    if (!shown.length) list.append(emptyState('music', t(songs.length ? 'empty_filter' : multi && exclude.length ? 'picker_empty' : 'empty_library')));
  };
  filter.addEventListener('input', render);
  const dialog = openDialog({
    title, wide: true,
    body: el('div', {}, el('label.search', {}, icon('search'), filter), list),
    okLabel: multi ? t('picker_add', { n: 0 }) : undefined,
    submit: () => onpick(songs.filter(f => chosen.has(f.name)).map(f => f.name))
  });
  const updateOk = () => { if (multi) dialog.setOk(t('picker_add', { n: chosen.size }), chosen.size > 0); };
  render();
  updateOk();
}

// ---------- Pro ----------

function setPro(active, id) {
  state.isPro = active;
  state.licenseId = id;
  $$('.pro-off').forEach(n => { n.hidden = active !== false; });
  $$('.pro-on').forEach(n => { n.hidden = !active; });
  const status = $('#licenseStatus');
  status.textContent = active ? t('license_active', { id }) : t('license_inactive');
  status.classList.toggle('on', Boolean(active));
}

function askSerial(text, then) {
  askText({
    title: t('license_dialog_title'), text, multiline: true, okLabel: t('btn_activate'),
    submit: async serial => {
      const data = await post('/api/license/activate', { serial });
      setPro(data.is_pro, data.license_id);
      celebrate();
      playSound('success');
      notify(t('license_done'), 'success');
      then?.();
    }
  });
}

// True when Pro is on. Otherwise asks for the serial, then runs "then".
function requirePro(then) {
  if (state.isPro !== false) return true;
  askSerial(t('license_needed'), then);
  return false;
}

// ---------- Sounds and the one celebration ----------

let soundContext = null;

function playSound(kind) {
  if (state.prefs.sound === false) return;
  try {
    soundContext ??= new AudioContext();
    const notes = kind === 'error' ? [220, 165] : [523, 784];
    notes.forEach((freq, i) => {
      const at = soundContext.currentTime + i * 0.11;
      const osc = soundContext.createOscillator();
      const gain = soundContext.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.09, at + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
      osc.connect(gain).connect(soundContext.destination);
      osc.start(at);
      osc.stop(at + 0.3);
    });
  } catch { /* No sound device. */ }
}

function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = el('div.confetti', { 'aria-hidden': 'true' });
  const colors = ['#FFB020', '#FF4D6D', '#3CCFBA', '#6FA8FF', '#EAF4F2'];
  for (let i = 0; i < 70; i++) {
    const bit = el('i');
    bit.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 5]};--x:${(Math.random() - 0.5) * 240}px;--r:${Math.random() * 900}deg;animation-delay:${Math.random() * 0.35}s`;
    box.append(bit);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 2800);
}

// ---------- Waveforms ----------

const wavePeaks = new Map();
const WAVE_BARS = 400;
const WAVE_MAX_MB = 40;

// Loudness of a song in WAVE_BARS steps, or null when it is too big or cannot be read.
function loadPeaks(file) {
  const key = `${file.name}|${file.modified}`;
  if (!wavePeaks.has(key)) {
    if (wavePeaks.size > 60) wavePeaks.delete(wavePeaks.keys().next().value);
    wavePeaks.set(key, file.size_mb > WAVE_MAX_MB ? Promise.resolve(null) : (async () => {
      const data = await (await fetch(audioUrl(file))).arrayBuffer();
      // 8 kHz keeps a long song small in memory.
      const audio = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(data);
      const samples = audio.getChannelData(0);
      const step = samples.length / WAVE_BARS;
      const peaks = new Float32Array(WAVE_BARS);
      for (let i = 0; i < WAVE_BARS; i++) {
        let sum = 0;
        const from = Math.floor(i * step);
        const to = Math.floor((i + 1) * step);
        for (let j = from; j < to; j++) sum += samples[j] * samples[j];
        peaks[i] = Math.sqrt(sum / Math.max(1, to - from));
      }
      const max = Math.max(...peaks) || 1;
      return peaks.map(p => Math.pow(p / max, 0.8));
    })().catch(() => null));
  }
  return wavePeaks.get(key);
}

// from/to: the highlighted part, 0 to 1.
function drawWave(canvas, peaks, from, to) {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w) return;
  const scale = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  const g = canvas.getContext('2d');
  const style = getComputedStyle(canvas);
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w, h);
  const played = style.getPropertyValue('--accent');
  const rest = style.getPropertyValue('--wave');
  if (!peaks) {
    g.fillStyle = rest;
    g.beginPath(); g.roundRect(0, h / 2 - 2, w, 4, 2); g.fill();
    g.fillStyle = played;
    g.beginPath(); g.roundRect(from * w, h / 2 - 2, (to - from) * w, 4, 2); g.fill();
    return;
  }
  const count = Math.max(1, Math.floor(w / 4));
  for (let i = 0; i < count; i++) {
    const at = i / count;
    const a = Math.floor(at * peaks.length);
    const b = Math.max(a + 1, Math.floor((i + 1) / count * peaks.length));
    let top = 0;
    for (let j = a; j < b; j++) top = Math.max(top, peaks[j]);
    const bar = Math.max(3, top * h);
    g.fillStyle = at >= from && at < to ? played : rest;
    g.beginPath(); g.roundRect(i * 4, (h - bar) / 2, 2.500, bar, 1.250); g.fill();
  }
}
