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
    autoScanFolders: true,
    youtubeApiKey: '',
  };
}

const state = {
  tracks: [],
  playlists: [],
  history: [],
  folders: [],
  ignored: [],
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

const TRACK_SOURCES = ['file', 'folder', 'download'];

function sanitizeTrack(raw) {
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  const year = Math.round(Number(raw.year) || 0);
  const trackNumber = Math.round(Number(raw.trackNumber) || 0);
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
    source: TRACK_SOURCES.includes(raw.source) ? raw.source : 'file',
    folderId: String(raw.folderId || ''),
    folderPath: String(raw.folderPath || '').slice(0, 600),
    fileUri: String(raw.fileUri || '').slice(0, 900),
    year: year > 1800 && year < 2200 ? year : 0,
    trackNumber: trackNumber > 0 && trackNumber < 500 ? trackNumber : 0,
    modifiedAt: Math.max(0, Number(raw.modifiedAt) || 0),
    originLabel: String(raw.originLabel || '').slice(0, 120),
  };
}

function sanitizeFolder(raw) {
  if (!raw || typeof raw !== 'object' || !raw.uri) return null;
  return {
    id: String(raw.id || `fd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`),
    uri: String(raw.uri).slice(0, 900),
    name: String(raw.name || 'Músicas').slice(0, 120),
    platform: raw.platform === 'web' ? 'web' : 'native',
    handleKey: String(raw.handleKey || ''),
    addedAt: Number(raw.addedAt) || Date.now(),
    lastScanAt: Math.max(0, Number(raw.lastScanAt) || 0),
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
      state.folders = Array.isArray(raw.folders)
        ? raw.folders.map(sanitizeFolder).filter(Boolean)
        : [];
      state.ignored = Array.isArray(raw.ignored)
        ? [...new Set(raw.ignored.map(String).filter(Boolean))].slice(0, 5000)
        : [];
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

// ---------- Pastas de música ----------

export function getFolders() {
  return state.folders;
}

export function getFolder(id) {
  return state.folders.find((folder) => folder.id === id) || null;
}

export function addFolder(folder) {
  const clean = sanitizeFolder(folder);
  if (!clean) return null;
  const existing = state.folders.find((item) => item.uri === clean.uri);
  if (existing) {
    existing.name = clean.name || existing.name;
    existing.platform = clean.platform;
    existing.handleKey = clean.handleKey || existing.handleKey;
    persist();
    emit('folders');
    return existing;
  }
  state.folders.push(clean);
  persist();
  emit('folders');
  return clean;
}

export function updateFolder(id, patch) {
  const folder = getFolder(id);
  if (!folder) return null;
  Object.assign(folder, patch && typeof patch === 'object' ? patch : {});
  persist();
  emit('folders');
  return folder;
}

export function removeFolder(id) {
  const folder = getFolder(id);
  if (!folder) return null;
  state.folders = state.folders.filter((item) => item.id !== id);
  persist();
  emit('folders');
  return folder;
}

// ---------- Arquivos ignorados (removidos da biblioteca sem apagar o original) ----------

export function isIgnored(key) {
  return state.ignored.includes(String(key || ''));
}

export function addIgnored(key) {
  const clean = String(key || '');
  if (!clean || state.ignored.includes(clean)) return false;
  state.ignored.push(clean);
  if (state.ignored.length > 5000) state.ignored.splice(0, state.ignored.length - 5000);
  persist();
  return true;
}

export function removeIgnored(key) {
  const clean = String(key || '');
  const before = state.ignored.length;
  state.ignored = state.ignored.filter((item) => item !== clean);
  if (state.ignored.length === before) return false;
  persist();
  return true;
}

export function clearIgnored() {
  if (!state.ignored.length) return false;
  state.ignored = [];
  persist();
  return true;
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

export function findByFileUri(uri) {
  const clean = String(uri || '');
  if (!clean) return null;
  return state.tracks.find((track) => track.fileUri === clean) || null;
}

// Chave estável de um arquivo vindo de pasta web (File System Access API),
// já que handles não expõem um URI estável como o content:// do Android.
export function webFileKey(folderId, relativePath) {
  return `web::${folderId}::${relativePath}`;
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

export async function removeTrack(id, options = {}) {
  const track = getTrack(id);
  if (!track) return false;
  state.tracks = state.tracks.filter((item) => item.id !== id);
  state.playlists.forEach((playlist) => {
    playlist.trackIds = playlist.trackIds.filter((trackId) => trackId !== id);
  });
  state.history = state.history.filter((entry) => entry.trackId !== id);
  if (options.ignoreUri && track.fileUri) addIgnored(track.fileUri);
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
  state.ignored = [];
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

export const UNKNOWN_ARTIST = 'Artista desconhecido';
export const UNKNOWN_ALBUM = 'Sem álbum';

function trackCount(list) {
  return list.length;
}

function sumDuration(list) {
  return list.reduce((sum, track) => sum + (track.duration || 0), 0);
}

function pickCoverTrack(list) {
  return list.find((track) => track.hasCover) || list[0] || null;
}

function compareNames(a, b) {
  return String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base' });
}

export function artists() {
  const map = new Map();
  state.tracks.forEach((track) => {
    const name = track.artist || UNKNOWN_ARTIST;
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(track);
  });
  return [...map.entries()]
    .map(([name, list]) => {
      const cover = pickCoverTrack(list);
      const albums = new Set(list.map((track) => track.album).filter(Boolean));
      let addedAt = 0;
      list.forEach((track) => {
        if ((track.createdAt || 0) > addedAt) addedAt = track.createdAt || 0;
      });
      return {
        name,
        count: trackCount(list),
        albumCount: albums.size,
        duration: sumDuration(list),
        coverTrackId: cover ? cover.id : '',
        addedAt,
      };
    })
    .sort((a, b) => compareNames(a.name, b.name));
}

export function getArtist(name) {
  const target = normalizeText(name);
  return (
    artists().find((artist) => normalizeText(artist.name) === target) || null
  );
}

export function artistTracks(name) {
  const target = normalizeText(name);
  return state.tracks
    .filter((track) => normalizeText(track.artist || UNKNOWN_ARTIST) === target)
    .sort((a, b) => compareNames(a.album || '', b.album || '') || (a.trackNumber || 999) - (b.trackNumber || 999) || compareNames(a.title, b.title));
}

export function albums() {
  const map = new Map();
  state.tracks.forEach((track) => {
    if (!track.album) return;
    const artist = track.artist || UNKNOWN_ARTIST;
    const key = `${normalizeText(artist)}||${normalizeText(track.album)}`;
    if (!map.has(key)) map.set(key, { key, artist, album: track.album, list: [] });
    map.get(key).list.push(track);
  });
  return [...map.values()]
    .map((entry) => {
      const cover = pickCoverTrack(entry.list);
      let year = 0;
      let addedAt = 0;
      entry.list.forEach((track) => {
        if (track.year && (!year || track.year < year)) year = track.year;
        if ((track.createdAt || 0) > addedAt) addedAt = track.createdAt || 0;
      });
      const sorted = [...entry.list].sort(
        (a, b) =>
          (a.trackNumber || 999) - (b.trackNumber || 999) || compareNames(a.title, b.title)
      );
      return {
        key: entry.key,
        name: entry.album,
        artist: entry.artist,
        year,
        count: trackCount(entry.list),
        duration: sumDuration(entry.list),
        coverTrackId: cover ? cover.id : '',
        trackIds: sorted.map((track) => track.id),
        addedAt,
      };
    })
    .sort((a, b) => compareNames(a.name, b.name) || compareNames(a.artist, b.artist));
}

export function getAlbum(key) {
  const target = String(key || '');
  return albums().find((album) => album.key === target) || null;
}

export function albumTracks(album) {
  if (!album) return [];
  return album.trackIds.map((id) => getTrack(id)).filter(Boolean);
}

export function folderGroups(folderId) {
  const target = folderId ? String(folderId) : '';
  const map = new Map();
  state.tracks.forEach((track) => {
    if (!target || track.folderId === target) {
      const path = track.folderPath || '';
      if (!map.has(path)) map.set(path, []);
      map.get(path).push(track);
    }
  });
  return [...map.entries()]
    .map(([path, list]) => {
      const segments = path ? path.split('/') : [];
      const cover = pickCoverTrack(list);
      return {
        path,
        name: segments.length ? segments[segments.length - 1] : 'Raiz',
        count: trackCount(list),
        duration: sumDuration(list),
        coverTrackId: cover ? cover.id : '',
      };
    })
    .sort((a, b) => compareNames(a.path || 'zzz', b.path || 'zzz'));
}

export function tracksInFolder(folderId, path) {
  const targetPath = String(path || '');
  return state.tracks.filter((track) => track.folderId === String(folderId || '') && (track.folderPath || '') === targetPath);
}

export function subFoldersOf(folderId, path) {
  const prefix = path ? `${path}/` : '';
  const set = new Map();
  state.tracks.forEach((track) => {
    if (track.folderId !== String(folderId || '')) return;
    const folderPath = track.folderPath || '';
    if (!folderPath.startsWith(prefix) || folderPath === path) return;
    const rest = folderPath.slice(prefix.length);
    const segment = rest.split('/')[0];
    if (!segment) return;
    const childPath = prefix ? `${path}/${segment}` : segment;
    if (!set.has(childPath)) set.set(childPath, { path: childPath, name: segment, count: 0 });
    set.get(childPath).count += 1;
  });
  return [...set.values()].sort((a, b) => compareNames(a.name, b.name));
}

export function mostPlayed(limit = 100) {
  return state.history
    .filter((entry) => getTrack(entry.trackId))
    .sort((a, b) => b.count - a.count || b.playedAt - a.playedAt)
    .slice(0, limit)
    .map((entry) => ({ ...entry, track: getTrack(entry.trackId) }));
}

export function recentAdded(limit = 100) {
  return [...state.tracks]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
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
  const artistFilter = normalizeText(filters.artist || '');
  const albumFilter = normalizeText(filters.album || '');
  const folderId = filters.folderId || '';
  const folderPath = filters.folderPath;
  const sort = filters.sort || state.settings.sort || 'recent';

  let list = state.tracks.filter((track) => {
    if (favOnly && !track.favorite) return false;
    if (genre && track.genre !== genre) return false;
    if (artistFilter && normalizeText(track.artist || UNKNOWN_ARTIST) !== artistFilter) return false;
    if (albumFilter && normalizeText(track.album) !== albumFilter) return false;
    if (folderId && track.folderId !== folderId) return false;
    if (folderPath !== undefined && (track.folderPath || '') !== folderPath) return false;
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
  } else if (sort === 'album') {
    list = [...list].sort(
      (a, b) =>
        (a.album || 'zzz').localeCompare(b.album || 'zzz', 'pt-BR', { sensitivity: 'base' }) ||
        (a.trackNumber || 999) - (b.trackNumber || 999) ||
        byTitle(a, b)
    );
  } else if (sort === 'duration') {
    list = [...list].sort((a, b) => b.duration - a.duration || byTitle(a, b));
  } else if (sort === 'oldest') {
    list = [...list].sort((a, b) => a.createdAt - b.createdAt);
  } else if (sort === 'added') {
    list = [...list].sort((a, b) => b.createdAt - a.createdAt);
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
