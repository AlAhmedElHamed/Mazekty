// The microphone on the download page: say a song's name, or let it hear the song.

const LISTEN_MAX = 10000;    // enough for a song to be recognised
const LISTEN_NOTHING = 7000; // give up when it stays quiet this long
const SILENCE_END = 1400;    // a pause this long means the sentence is over

let listening = false;

// Watches how loud it is. Resolves with 'stop' when the words are over or the time is up, or 'quiet'.
function watchSound(stream, onlevel, signal) {
  const context = new AudioContext();
  const meter = context.createAnalyser();
  meter.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(meter);
  const wave = new Float32Array(meter.fftSize);
  const started = performance.now();
  let floor = Infinity, loudest = 0, heardAt = 0;
  return new Promise(resolve => {
    const finish = result => {
      if (context.state === 'closed') return; // Closing the dialog aborts again.
      clearInterval(timer);
      context.close();
      resolve(result);
    };
    signal.addEventListener('abort', () => finish('stop'), { once: true });
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
      const now = performance.now();
      onlevel(Math.min(1, level * 7), now - started);
      if (now - started < 150) return; // the click itself
      floor = Math.min(floor, level);
      loudest = Math.max(loudest, level);
      if (level > Math.max(0.01, floor * 3, loudest * 0.15)) heardAt = now;
      if (heardAt && now - heardAt > SILENCE_END) finish('stop');
      else if (now - started > LISTEN_MAX) finish('stop');
      else if (!heardAt && loudest < 0.01 && now - started > LISTEN_NOTHING) finish('quiet');
    }, 60);
  });
}

async function openMicrophone() {
  try {
    // Cleaning up the sound is made for calls, and removes music.
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  } catch (err) {
    throw new Error(t(err.name === 'NotFoundError' ? 'mic_missing' : 'mic_blocked'));
  }
}

async function listenAndSearch() {
  if (listening) return;
  listening = true;
  pausePlayer();
  let stream, dialog;
  const done = new AbortController();
  let cancelled = false;
  try {
    stream = await openMicrophone();
    const ring = el('span.listen-ring', { 'aria-hidden': 'true' }, icon('mic'));
    const status = el('p.listen-status', { role: 'status' }, t('mic_listening'));
    dialog = openDialog({
      title: t('mic_title'), okLabel: t('mic_done'),
      body: el('div.listen', {}, ring, status, el('p.muted', {}, t('mic_hint'))),
      submit: () => { done.abort(); return false; },
      onclose: () => { cancelled = true; done.abort(); }
    });

    const chunks = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => chunks.push(e.data);
    const recorded = new Promise(resolve => { recorder.onstop = resolve; });
    recorder.start();
    const end = await watchSound(stream, (level, ms) => {
      ring.style.setProperty('--level', level.toFixed(2));
      if (ms > 4500) status.textContent = t('mic_song');
    }, done.signal);
    recorder.stop();
    await recorded;
    stream.getTracks().forEach(track => track.stop());
    if (cancelled) return;
    if (end === 'quiet') throw new Error(t('mic_nothing'));

    ring.classList.add('thinking');
    status.textContent = t('mic_thinking');
    dialog.setOk(t('mic_done'), false);
    const form = new FormData();
    form.append('recording', new Blob(chunks, { type: recorder.mimeType }), 'recording');
    form.append('language', state.lang);
    const found = await api('/api/listen', { method: 'POST', form });
    if (cancelled) return;
    if (!found.query) throw new Error(t('mic_nothing'));
    dialog.close();
    setComposer(found.query);
    notify(t(found.kind === 'song' ? 'mic_found' : 'mic_heard', { name: found.heard }), 'success');
    search();
  } catch (err) {
    if (cancelled) return;
    dialog?.close();
    notify(err.message || t('conn_error'), 'error', { label: t('mic_again'), run: listenAndSearch });
  } finally {
    stream?.getTracks().forEach(track => track.stop());
    listening = false;
  }
}

function initVoice() {
  $('#btnMic').addEventListener('click', () => { if (requirePro(listenAndSearch)) listenAndSearch(); });
}
