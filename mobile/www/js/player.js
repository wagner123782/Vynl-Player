import { getAudio } from './db.js';
import { getCoverDataUrl, getCoverUrl } from './media.js';
import * as store from './store.js';

const listeners = new Map();

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event)?.delete(handler);
}

function emit(event, detail) {
  const set = listeners.get(event);
  if (!set) return;
  set.forEach((handler) => {
    try {
      handler(detail);
    } catch (error) {
      console.error(error);
    }
  });
}

const audio = new Audio();
audio.preload = 'metadata';

const Native = window.VynlNative || null;
const isNative = Boolean(Native?.Capacitor?.isNativePlatform?.());
const nativeMediaSession = isNative ? Native?.MediaSession || null : null;
const webMediaSession = 'mediaSession' in navigator ? navigator.mediaSession : null;

const state = {
  queue: [],
  currentId: null,
  playing: false,
  loading: false,
  loaded: false,
  position: 0,
  duration: 0,
  buffered: 0,
  shuffle: false,
  repeat: 'off',
  volume: 0.85,
  muted: false,
  sleep: { mode: 'off', minutes: 0, endsAt: 0 },
};

let loadToken = 0;
let currentAudioUrl = null;
let pendingSeek = 0;
let pendingAutoplay = false;
let playHistory = [];
let saveTimer = 0;
let lastPositionSave = 0;
let lastMediaPositionUpdate = 0;
let sleepInterval = 0;
let mediaActionsBound = false;

function currentTrack() {
  return state.currentId ? store.getTrack(state.currentId) : null;
}

export function getState() {
  return state;
}

export function getCurrentTrack() {
  return currentTrack();
}

function effectiveDuration() {
  if (Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
  return Math.max(0, Number(state.duration) || 0);
}

function persistNow() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = 0;
  }
  store.savePlayerState({
    queueIds: [...state.queue],
    currentId: state.currentId,
    position: state.position,
    shuffle: state.shuffle,
    repeat: state.repeat,
    volume: state.volume,
    muted: state.muted,
  });
}

function persistSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = 0;
    persistNow();
  }, 350);
}

// ---------- Media Session ----------

function bindMediaActions() {
  if (mediaActionsBound) return;
  mediaActionsBound = true;
  const handlers = {
    play: () => {
      if (!state.currentId && state.queue.length) startIndex(0);
      else play();
    },
    pause: () => pause(),
    stop: () => stop(),
    previoustrack: () => prev(),
    nexttrack: () => next(false),
    seekbackward: (details) => seekBy(-(Number(details?.seekOffset) || 10)),
    seekforward: (details) => seekBy(Number(details?.seekOffset) || 10),
    seekto: (details) => {
      const time = details?.seekTime ?? details?.seekTo;
      if (Number.isFinite(Number(time))) seek(Number(time));
    },
  };

  if (webMediaSession) {
    Object.entries(handlers).forEach(([action, handler]) => {
      try {
        webMediaSession.setActionHandler(action, handler);
      } catch {
        /* ação não suportada */
      }
    });
  }

  if (nativeMediaSession) {
    Object.entries(handlers).forEach(([action, handler]) => {
      try {
        nativeMediaSession.setActionHandler({ action }, handler)?.catch?.(() => {});
      } catch {
        /* ação não suportada */
      }
    });
  }
}

async function updateMediaMetadata() {
  bindMediaActions();
  const track = currentTrack();
  if (!track) {
    clearMediaMetadata();
    return;
  }
  const token = loadToken;
  const title = track.title || 'Sem título';
  const artist = track.artist || 'Artista desconhecido';
  const album = track.album || '';
  let artwork = [];

  if (track.hasCover) {
    if (nativeMediaSession) {
      const dataUrl = await getCoverDataUrl(track.id);
      if (dataUrl) artwork = [{ src: dataUrl, sizes: '512x512' }];
    } else if (webMediaSession) {
      const url = await getCoverUrl(track.id);
      if (url) artwork = [{ src: url, sizes: '512x512' }];
    }
  }

  if (token !== loadToken || state.currentId !== track.id) return;

  if (webMediaSession && window.MediaMetadata) {
    try {
      webMediaSession.metadata = new MediaMetadata({ title, artist, album, artwork });
    } catch {
      /* ignora */
    }
  }
  if (nativeMediaSession) {
    try {
      nativeMediaSession.setMetadata({ title, artist, album, artwork })?.catch?.(() => {});
    } catch {
      /* ignora */
    }
  }
}

function clearMediaMetadata() {
  if (webMediaSession) {
    try {
      webMediaSession.metadata = null;
      webMediaSession.playbackState = 'none';
    } catch {
      /* ignora */
    }
  }
  if (nativeMediaSession) {
    try {
      nativeMediaSession.setMetadata({ title: '', artist: '', album: '', artwork: [] })?.catch?.(() => {});
      nativeMediaSession.setPlaybackState({ playbackState: 'none' })?.catch?.(() => {});
    } catch {
      /* ignora */
    }
  }
}

function updateMediaPlaybackState(playbackState) {
  if (webMediaSession) {
    try {
      webMediaSession.playbackState = playbackState;
    } catch {
      /* ignora */
    }
  }
  if (nativeMediaSession) {
    try {
      nativeMediaSession.setPlaybackState({ playbackState })?.catch?.(() => {});
    } catch {
      /* ignora */
    }
  }
}

function updateMediaPosition() {
  const duration = effectiveDuration();
  if (!Number.isFinite(duration) || duration <= 0) return;
  const position = Math.max(0, Math.min(duration, Number(state.position) || 0));
  if (webMediaSession && typeof webMediaSession.setPositionState === 'function') {
    try {
      webMediaSession.setPositionState({ duration, playbackRate: 1, position });
    } catch {
      /* ignora */
    }
  }
  if (nativeMediaSession) {
    try {
      nativeMediaSession
        .setPositionState({ duration, playbackRate: 1, position })
        ?.catch?.(() => {});
    } catch {
      /* ignora */
    }
  }
}

// ---------- Reprodução ----------

function playAudio() {
  if (!state.currentId) {
    if (state.queue.length) startIndex(0);
    return;
  }
  state.loading = true;
  emit('state');
  audio.play().catch((error) => {
    state.loading = false;
    state.playing = false;
    emit('state');
    if (error?.name === 'NotAllowedError') {
      emit('error', { message: 'Toque em play para começar a ouvir.' });
    } else if (error?.name !== 'AbortError') {
      emit('error', { message: 'Não foi possível reproduzir esta música.' });
    }
  });
}

export function play() {
  if (!state.currentId) {
    if (state.queue.length) startIndex(0);
    return;
  }
  if (audio.paused) playAudio();
}

export function pause() {
  if (!audio.paused) audio.pause();
  else {
    state.playing = false;
    emit('state');
  }
  persistNow();
}

export function toggle() {
  if (!state.currentId) {
    if (state.queue.length) startIndex(0);
    return;
  }
  if (audio.paused) playAudio();
  else audio.pause();
}

function finish() {
  state.playing = false;
  state.loading = false;
  state.position = 0;
  pendingAutoplay = false;
  emit('state');
  emit('time');
  updateMediaPlaybackState('paused');
  persistNow();
}

export function stop() {
  audio.pause();
  if (state.loaded) {
    try {
      audio.currentTime = 0;
    } catch {
      /* ignora */
    }
  } else {
    pendingSeek = 0;
  }
  state.position = 0;
  state.playing = false;
  emit('state');
  emit('time');
  updateMediaPlaybackState('none');
  persistNow();
}

async function loadTrack(id, options = {}) {
  const {
    autoplay = true,
    startAt = 0,
    fromHistory = false,
    restart = false,
    recordPlay = true,
  } = options;
  const track = store.getTrack(id);
  if (!track) {
    emit('error', { message: 'Música não encontrada na biblioteca.' });
    return false;
  }

  if (!state.queue.includes(id)) state.queue.unshift(id);

  if (state.currentId === id && state.loaded && !restart) {
    state.currentId = id;
    if (startAt > 0) seek(startAt);
    if (autoplay) play();
    return true;
  }

  loadToken += 1;
  const token = loadToken;
  state.currentId = id;
  state.playing = false;
  state.loading = true;
  state.loaded = false;
  state.position = Math.max(0, Number(startAt) || 0);
  state.duration = track.duration || 0;
  state.buffered = 0;
  pendingSeek = state.position;
  pendingAutoplay = Boolean(autoplay);

  if (!fromHistory) {
    if (playHistory[playHistory.length - 1] !== id) playHistory.push(id);
    if (playHistory.length > 80) playHistory.shift();
  }
  if (recordPlay) store.touchPlayed(id);

  emit('state');
  emit('track', { track });
  persistNow();
  updateMediaMetadata();

  try {
    const blob = await getAudio(id);
    if (token !== loadToken) return false;
    if (!blob) {
      state.loading = false;
      state.playing = false;
      emit('state');
      emit('error', { message: 'Arquivo de áudio não encontrado.' });
      return false;
    }
    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }
    currentAudioUrl = URL.createObjectURL(blob);
    audio.pause();
    audio.src = currentAudioUrl;
    audio.volume = state.volume;
    audio.muted = state.muted;
    audio.load();
    return true;
  } catch (error) {
    if (token === loadToken) {
      state.loading = false;
      state.playing = false;
      emit('state');
      emit('error', { message: 'Falha ao abrir o arquivo de áudio.' });
    }
    return false;
  }
}

export function startIndex(index, options = {}) {
  const id = state.queue[index];
  if (!id) return false;
  return loadTrack(id, options);
}

export function playTrack(id, options = {}) {
  if (!store.getTrack(id)) return false;
  if (!state.queue.includes(id)) state.queue.push(id);
  return loadTrack(id, { ...options, autoplay: options.autoplay !== false });
}

export function playTracks(ids, startId = null, shuffleMode = undefined) {
  const valid = [...new Set(ids.map(String).filter((id) => store.getTrack(id)))];
  if (!valid.length) {
    emit('error', { message: 'Nenhuma música para tocar.' });
    return false;
  }
  if (shuffleMode === true) {
    state.shuffle = true;
    for (let i = valid.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [valid[i], valid[j]] = [valid[j], valid[i]];
    }
  } else if (shuffleMode === false) {
    state.shuffle = false;
  }
  state.queue = valid;
  let index = 0;
  if (startId) {
    const found = valid.indexOf(startId);
    if (found >= 0) index = found;
  }
  emit('queue');
  emit('state');
  return startIndex(index);
}

function extendRadio() {
  if (!store.getSettings().autoRadio) return 0;
  const track = currentTrack();
  if (!track) return 0;
  const exclude = new Set(state.queue);
  const picks = store.relatedTracks({ ...track, excludeIds: [...exclude] }, 8);
  const newIds = picks.map((item) => item.id).filter((id) => !exclude.has(id));
  if (!newIds.length) return 0;
  state.queue.push(...newIds);
  emit('queue');
  persistNow();
  return newIds.length;
}

export function next(auto = false) {
  if (!state.queue.length) return false;
  const index = state.queue.indexOf(state.currentId);

  if (state.shuffle && state.queue.length > 1) {
    let pick = index;
    let guard = 0;
    while (pick === index && guard < 40) {
      pick = Math.floor(Math.random() * state.queue.length);
      guard += 1;
    }
    return startIndex(pick);
  }

  if (index >= 0 && index + 1 < state.queue.length) {
    return startIndex(index + 1);
  }

  if (state.repeat === 'all' && state.queue.length) {
    return startIndex(0);
  }

  if (auto) {
    const added = extendRadio();
    if (added > 0) {
      const currentIndex = state.queue.indexOf(state.currentId);
      if (currentIndex >= 0 && currentIndex + 1 < state.queue.length) {
        return startIndex(currentIndex + 1);
      }
    }
    finish();
    return false;
  }

  seek(0);
  return true;
}

export function prev() {
  if (!state.currentId) return;
  if (state.position > 3) {
    seek(0);
    return;
  }
  while (playHistory.length) {
    const last = playHistory[playHistory.length - 1];
    if (last === state.currentId) {
      playHistory.pop();
      continue;
    }
    playHistory.pop();
    if (state.queue.includes(last) && store.getTrack(last)) {
      startIndex(state.queue.indexOf(last), { fromHistory: true });
      return;
    }
  }
  const index = state.queue.indexOf(state.currentId);
  if (index > 0) startIndex(index - 1, { fromHistory: true });
  else seek(0);
}

export function seek(seconds) {
  if (!state.currentId) return;
  const duration = effectiveDuration();
  let target = Math.max(0, Number(seconds) || 0);
  if (duration > 0) target = Math.min(target, Math.max(0, duration - 0.25));
  if (state.loaded && Number.isFinite(audio.duration) && audio.duration > 0) {
    try {
      audio.currentTime = target;
    } catch {
      /* ignora */
    }
  } else {
    pendingSeek = target;
  }
  state.position = target;
  emit('time');
  persistSoon();
  updateMediaPosition();
}

export function seekBy(delta) {
  const base = state.loaded && Number.isFinite(audio.currentTime) ? audio.currentTime : state.position;
  seek(base + (Number(delta) || 0));
}

export function setVolume(value) {
  const volume = Math.max(0, Math.min(1, Number(value) || 0));
  state.volume = volume;
  audio.volume = volume;
  audio.muted = state.muted;
  emit('state');
  persistSoon();
}

export function toggleMute() {
  state.muted = !state.muted;
  if (!state.muted && state.volume === 0) state.volume = 0.5;
  audio.muted = state.muted;
  audio.volume = state.volume;
  emit('state');
  persistSoon();
}

export function toggleShuffle() {
  state.shuffle = !state.shuffle;
  emit('state');
  persistNow();
  return state.shuffle;
}

export function cycleRepeat() {
  state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
  emit('state');
  persistNow();
  return state.repeat;
}

export function playNext(id) {
  if (!store.getTrack(id)) return false;
  const existing = state.queue.indexOf(id);
  if (existing >= 0) state.queue.splice(existing, 1);
  const currentIndex = state.queue.indexOf(state.currentId);
  if (currentIndex >= 0) state.queue.splice(currentIndex + 1, 0, id);
  else state.queue.push(id);
  emit('queue');
  if (!state.currentId) startIndex(state.queue.indexOf(id));
  else persistNow();
  return true;
}

export function addToQueue(id) {
  if (!store.getTrack(id)) return false;
  if (state.queue.includes(id)) return false;
  state.queue.push(id);
  emit('queue');
  if (!state.currentId) startIndex(state.queue.length - 1);
  else persistNow();
  return true;
}

export function removeFromQueue(index) {
  const id = state.queue[index];
  if (!id) return;
  const wasCurrent = id === state.currentId;
  state.queue.splice(index, 1);
  emit('queue');
  if (!wasCurrent) {
    persistNow();
    return;
  }
  if (state.queue.length) {
    const nextIndex = Math.min(index, state.queue.length - 1);
    persistNow();
    startIndex(nextIndex);
    return;
  }
  loadToken += 1;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = null;
  }
  state.currentId = null;
  state.playing = false;
  state.loading = false;
  state.loaded = false;
  state.position = 0;
  state.duration = 0;
  state.buffered = 0;
  pendingSeek = 0;
  pendingAutoplay = false;
  clearMediaMetadata();
  emit('state');
  emit('time');
  persistNow();
}

export function clearAll() {
  loadToken += 1;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (currentAudioUrl) {
    URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = null;
  }
  resetSleep();
  state.queue = [];
  state.currentId = null;
  state.playing = false;
  state.loading = false;
  state.loaded = false;
  state.position = 0;
  state.duration = 0;
  state.buffered = 0;
  state.shuffle = false;
  state.repeat = 'off';
  pendingSeek = 0;
  pendingAutoplay = false;
  playHistory = [];
  clearMediaMetadata();
  emit('state');
  emit('time');
  emit('track', { track: null });
  emit('queue');
  emit('sleep');
  persistNow();
}

export function clearQueue() {
  state.queue = state.currentId ? [state.currentId] : [];
  emit('queue');
  persistNow();
}

export function handleTrackDeleted(id) {
  const index = state.queue.indexOf(id);
  if (index >= 0) removeFromQueue(index);
}

export function refreshTrackVisuals() {
  const track = currentTrack();
  if (track) {
    emit('track', { track });
    updateMediaMetadata();
  }
}

export function refreshMetadata() {
  updateMediaMetadata();
}

// ---------- Timer de sono ----------

function clearSleepInterval() {
  if (sleepInterval) {
    clearInterval(sleepInterval);
    sleepInterval = 0;
  }
}

function resetSleep() {
  clearSleepInterval();
  state.sleep = { mode: 'off', minutes: 0, endsAt: 0 };
}

export function setSleepMinutes(minutes) {
  const value = Math.round(Number(minutes) || 0);
  if (value <= 0) {
    clearSleepTimer();
    return;
  }
  clearSleepInterval();
  state.sleep = { mode: 'minutes', minutes: value, endsAt: Date.now() + value * 60000 };
  sleepInterval = setInterval(() => {
    if (state.sleep.mode !== 'minutes') return;
    if (Date.now() >= state.sleep.endsAt) {
      resetSleep();
      pause();
      emit('sleep', { ended: true });
      return;
    }
    emit('sleep');
  }, 1000);
  emit('sleep');
}

export function setSleepEndOfTrack() {
  clearSleepInterval();
  state.sleep = { mode: 'end', minutes: 0, endsAt: 0 };
  emit('sleep');
}

export function clearSleepTimer() {
  resetSleep();
  emit('sleep');
}

export function sleepRemaining() {
  if (state.sleep.mode === 'minutes') return Math.max(0, state.sleep.endsAt - Date.now());
  return null;
}

// ---------- Eventos do áudio ----------

audio.addEventListener('loadedmetadata', () => {
  state.loaded = true;
  state.loading = false;
  state.duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : state.duration;
  const target = pendingSeek;
  const shouldPlay = pendingAutoplay;
  pendingSeek = 0;
  pendingAutoplay = false;
  if (target > 0) {
    try {
      audio.currentTime =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? Math.min(target, Math.max(0, audio.duration - 0.5))
          : target;
    } catch {
      /* ignora */
    }
  }
  state.position = target > 0 ? audio.currentTime || target : 0;
  emit('state');
  emit('time');
  updateMediaPosition();
  if (shouldPlay) playAudio();
});

audio.addEventListener('durationchange', () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    state.duration = audio.duration;
  }
});

audio.addEventListener('play', () => {
  state.playing = true;
  state.loading = false;
  emit('state');
  updateMediaPlaybackState('playing');
  persistSoon();
});

audio.addEventListener('playing', () => {
  state.loading = false;
  state.playing = true;
  emit('state');
});

audio.addEventListener('pause', () => {
  state.playing = false;
  state.loading = false;
  emit('state');
  updateMediaPlaybackState('paused');
  persistNow();
});

audio.addEventListener('waiting', () => {
  state.loading = true;
  emit('state');
});

audio.addEventListener('canplay', () => {
  if (state.loading) {
    state.loading = false;
    emit('state');
  }
});

audio.addEventListener('progress', () => {
  try {
    if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.buffered.length) {
      state.buffered = Math.min(1, audio.buffered.end(audio.buffered.length - 1) / audio.duration);
      emit('time');
    }
  } catch {
    /* ignora */
  }
});

audio.addEventListener('timeupdate', () => {
  if (!state.loaded) return;
  state.position = Number.isFinite(audio.currentTime) ? audio.currentTime : state.position;
  emit('time');
  const now = Date.now();
  if (now - lastPositionSave > 4000) {
    lastPositionSave = now;
    persistNow();
  }
  if (now - lastMediaPositionUpdate > 1000) {
    lastMediaPositionUpdate = now;
    updateMediaPosition();
  }
});

audio.addEventListener('ended', () => {
  if (state.sleep.mode === 'end') {
    resetSleep();
    pause();
    emit('sleep', { ended: true });
    finish();
    return;
  }
  if (state.repeat === 'one') {
    seek(0);
    playAudio();
    return;
  }
  next(true);
});

audio.addEventListener('error', () => {
  if (!state.currentId) return;
  state.loading = false;
  state.playing = false;
  emit('state');
  emit('error', { message: 'Não foi possível reproduzir este arquivo de áudio.' });
});

// ---------- Restauração ----------

export async function restore() {
  const saved = store.loadPlayerState();
  if (!saved) {
    emit('state');
    emit('queue');
    return false;
  }
  state.queue = saved.queueIds;
  state.shuffle = saved.shuffle;
  state.repeat = saved.repeat;
  state.volume = saved.volume;
  state.muted = saved.muted;
  audio.volume = state.volume;
  audio.muted = state.muted;
  emit('state');
  emit('queue');

  if (!saved.currentId) return false;
  if (!state.queue.includes(saved.currentId)) state.queue.unshift(saved.currentId);
  const restored = await loadTrack(saved.currentId, {
    autoplay: false,
    startAt: saved.position,
    recordPlay: false,
    fromHistory: true,
  });
  if (restored) playHistory = [saved.currentId];
  return restored;
}

window.addEventListener('pagehide', persistNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') persistNow();
});
