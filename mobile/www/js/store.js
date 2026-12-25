import { clearLibraryData, deleteAudio, deleteCover } from './db.js';
import { normalizeText } from './utils.js';

const STORAGE_KEY = 'vynl.mobile.v1';
const PLAYER_KEY = 'vynl.mobile.v1.player';

const listeners = new Map();

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event)?.delete(handler);
}

export function emit(event, detail) {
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

function defaultSettings() {
  return {
    theme: 'default',
    bgImage: false,
    sort: 'recent',
    autoRadio: false,
    firstRun: true,
    lastImportAt: 0,
  };
}

const state = {
  tracks: [],
  playlists: [],
  history: [],
  settings: defaultSettings(),
};

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error('Falha ao salvar biblioteca', error);
    emit('storage-error', error);
  }
}

function sanitizeTrack(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  return {
    id: raw.id,
    title: String(raw.title || 'Sem título').slice(0, 240),
    artist: String(raw.artist || '').slice(0, 200),
    album: String(raw.album || '').slice(0, 200),
    genre: String(raw.genre || '').slice(0, 120),
    duration: Math.max(0, Math.round(Number(raw.duration) || 0)),
    fileName: String(raw.fileName || '').slice(0, 260),
    mime: String(raw.mime || '').slice(0, 100),
    size: Math.max(0, Number(raw.size) || 0),
    createdAt: Number(raw.createdAt) || Date.now(),
    favorite: Boolean(raw.favorite),
    hasCover: Boolean(raw.hasCover),
  };
}

export function initStore() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const tracks = Array.isArray(raw.tracks) ? raw.tracks.map(sanitizeTrack).filter(Boolean) : [];
      const trackIds = new Set(tracks.map((track) => track.id));
      const playlists = Array.isArray(raw.playlists)
        ? raw.playlists
            .filter((item) => item && typeof item === 'object')
            .map((item, index) => ({
              id: String(item.id || `pl-${Date.now().toString(36)}-${index}`),
              name: String(item.name || 'Playlist').slice(0, 80),
              trackIds: Array.isArray(item.trackIds)
                ? [...new Set(item.trackIds.map(String).filter((id) => trackIds.has(id)))]
                : [],
              createdAt: Number(item.createdAt) || Date.now(),
            }))
        : [];
      const history = Array.isArray(raw.history)
        ? raw.history
            .filter((entry) => entry && trackIds.has(String(entry.trackId)))
            .map((entry) => ({
              trackId: String(entry.trackId),
              playedAt: Number(entry.playedAt) || Date.now(),
              count: Math.max(1, Math.round(Number(entry.count) || 1)),
            }))
        : [];
      state.tracks = tracks;
      state.playlists = playlists;
      state.history = history;
      state.settings = { ...defaultSettings(), ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
    }
  } catch {
    /* dados corrompidos: começa vazio */
  }
  return state;
}

export function getState() {
  return state;
}

export function getTracks() {
  return state.tracks;
}

export function getTrack(id) {
  return state.tracks.find((track) => track.id === id) || null;
}

export function getPlaylists() {
  return state.playlists;
}

export function getPlaylist(id) {
  return state.playlists.find((playlist) => playlist.id === id) || null;
}

export function getSettings() {
  return state.settings;
}

export function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  persist();
  emit('settings', state.settings);
  return state.settings;
}

export function addTrack(meta) {
  const track = sanitizeTrack(meta);
  if (!track) return null;
  state.tracks.unshift(track);
  persist();
  emit('tracks', { type: 'add', track });
  return track;
}

export function findDuplicate(fileName, size) {
  const name = String(fileName || '');
  const bytes = Number(size) || 0;
  return state.tracks.find((track) => track.fileName === name && track.size === bytes) || null;
}

export function updateTrack(id, patch) {
  const index = state.tracks.findIndex((track) => track.id === id);
  if (index < 0) return null;
  const updated = sanitizeTrack({ ...state.tracks[index], ...patch, id });
  if (!updated) return null;
  state.tracks[index] = updated;
  persist();
  emit('tracks', { type: 'update', track: updated });
  return updated;
}

export function toggleFavorite(id) {
  const track = getTrack(id);
  if (!track) return false;
  const next = !track.favorite;
  updateTrack(id, { favorite: next });
  emit('favorites', { id, favorite: next });
  return next;
}

export async function removeTrack(id) {
  const track = getTrack(id);
  if (!track) return false;
  state.tracks = state.tracks.filter((item) => item.id !== id);
  state.playlists.forEach((playlist) => {
    playlist.trackIds = playlist.trackIds.filter((trackId) => trackId !== id);
  });
  state.history = state.history.filter((entry) => entry.trackId !== id);
  persist();
  emit('tracks', { type: 'remove', id });
  emit('playlists');
  emit('history');
  try {
    await Promise.all([deleteAudio(id), deleteCover(id)]);
  } catch (error) {
    console.error('Falha ao apagar arquivos', error);
  }
  return true;
}

export function touchPlayed(id) {
  if (!getTrack(id)) return;
  const existing = state.history.find((entry) => entry.trackId === id);
  const count = existing ? existing.count + 1 : 1;
  state.history = state.history.filter((entry) => entry.trackId !== id);
  state.history.unshift({ trackId: id, playedAt: Date.now(), count });
  if (state.history.length > 200) state.history.length = 200;
  persist();
  emit('history');
}

export function getHistory(limit = 50) {
  return state.history
    .map((entry) => ({ ...entry, track: getTrack(entry.trackId) }))
    .filter((entry) => entry.track)
    .slice(0, limit);
}

export function clearHistory() {
  state.history = [];
  persist();
  emit('history');
}

export async function clearLibrary() {
  state.tracks = [];
  state.playlists = [];
  state.history = [];
  persist();
  emit('tracks', { type: 'clear' });
  emit('playlists', { type: 'clear' });
  emit('history');
  try {
    await clearLibraryData();
  } catch (error) {
    console.error('Falha ao limpar biblioteca', error);
  }
}

export function createPlaylist(name, trackIds = []) {
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!clean) return null;
  const validIds = [...new Set(trackIds.map(String).filter((id) => getTrack(id)))];
  const playlist = {
    id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: clean,
    trackIds: validIds,
    createdAt: Date.now(),
  };
  state.playlists.unshift(playlist);
  persist();
  emit('playlists', { type: 'create', playlist });
  return playlist;
}

export function renamePlaylist(id, name) {
  const playlist = getPlaylist(id);
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!playlist || !clean) return false;
  playlist.name = clean;
  persist();
  emit('playlists', { type: 'update', playlist });
  return true;
}

export function deletePlaylist(id) {
  const playlist = getPlaylist(id);
  if (!playlist) return false;
  state.playlists = state.playlists.filter((item) => item.id !== id);
  persist();
  emit('playlists', { type: 'delete', id });
  return true;
}

export function addToPlaylist(playlistId, trackId) {
  const playlist = getPlaylist(playlistId);
  if (!playlist || !getTrack(trackId)) return false;
  if (playlist.trackIds.includes(trackId)) return false;
  playlist.trackIds.push(trackId);
  persist();
  emit('playlists', { type: 'update', playlist });
  return true;
}

export function removeFromPlaylist(playlistId, trackId) {
  const playlist = getPlaylist(playlistId);
  if (!playlist) return false;
  const before = playlist.trackIds.length;
  playlist.trackIds = playlist.trackIds.filter((id) => id !== trackId);
  if (playlist.trackIds.length === before) return false;
  persist();
  emit('playlists', { type: 'update', playlist });
  return true;
}

export function getPlaylistTracks(playlist) {
  if (!playlist) return [];
  return playlist.trackIds.map((id) => getTrack(id)).filter(Boolean);
}

export function genres() {
  const set = new Set();
  state.tracks.forEach((track) => {
    if (track.genre) set.add(track.genre);
  });
  return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function stats() {
  let duration = 0;
  let favorites = 0;
  state.tracks.forEach((track) => {
    duration += track.duration || 0;
    if (track.favorite) favorites += 1;
  });
  return { total: state.tracks.length, favorites, duration };
}

export function queryTracks(filters = {}) {
  const q = normalizeText(filters.q || '');
  const genre = filters.genre || '';
  const favOnly = Boolean(filters.favOnly);
  const sort = filters.sort || state.settings.sort || 'recent';

  let list = state.tracks.filter((track) => {
    if (favOnly && !track.favorite) return false;
    if (genre && track.genre !== genre) return false;
    if (q) {
      const haystack = normalizeText(
        `${track.title} ${track.artist} ${track.album} ${track.genre} ${track.fileName}`
      );
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const byTitle = (a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
  const byArtist = (a, b) =>
    (a.artist || 'zzz').localeCompare(b.artist || 'zzz', 'pt-BR', { sensitivity: 'base' }) ||
    byTitle(a, b);

  if (sort === 'title') {
    list = [...list].sort(byTitle);
  } else if (sort === 'artist') {
    list = [...list].sort(byArtist);
  } else if (sort === 'duration') {
    list = [...list].sort((a, b) => b.duration - a.duration || byTitle(a, b));
  } else if (sort === 'oldest') {
    list = [...list].sort((a, b) => a.createdAt - b.createdAt);
  } else {
    list = [...list].sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.createdAt - a.createdAt);
  }
  return list;
}

export function relatedTracks(seedTrack, limit = 10) {
  if (!seedTrack) return [];
  const inQueue = new Set(seedTrack.excludeIds || []);
  const genre = normalizeText(seedTrack.genre || '');
  const artist = normalizeText(seedTrack.artist || '');
  const scored = [];
  state.tracks.forEach((track) => {
    if (track.id === seedTrack.id || inQueue.has(track.id)) return;
    let score = 0;
    if (genre && normalizeText(track.genre) === genre) score += 4;
    if (artist && normalizeText(track.artist) === artist) score += 3;
    if (track.album && seedTrack.album && normalizeText(track.album) === normalizeText(seedTrack.album)) score += 2;
    if (track.favorite) score += 0.5;
    scored.push({ track, score, rand: Math.random() });
  });
  scored.sort((a, b) => b.score - a.score || a.rand - b.rand);
  const picked = scored.slice(0, limit).map((item) => item.track);
  for (let i = picked.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return picked;
}

export function loadPlayerState() {
  try {
    const raw = JSON.parse(localStorage.getItem(PLAYER_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const queueIds = Array.isArray(raw.queueIds)
      ? raw.queueIds.map(String).filter((id) => getTrack(id))
      : [];
    const currentId = raw.currentId && getTrack(raw.currentId) ? String(raw.currentId) : queueIds[0] || null;
    return {
      queueIds,
      currentId,
      position: Math.max(0, Number(raw.position) || 0),
      shuffle: Boolean(raw.shuffle),
      repeat: ['off', 'all', 'one'].includes(raw.repeat) ? raw.repeat : 'off',
      volume: Number.isFinite(Number(raw.volume)) ? Math.max(0, Math.min(1, Number(raw.volume))) : 0.85,
      muted: Boolean(raw.muted),
    };
  } catch {
    return null;
  }
}

export function savePlayerState(data) {
  try {
    localStorage.setItem(PLAYER_KEY, JSON.stringify(data));
  } catch {
    /* ignora */
  }
}
