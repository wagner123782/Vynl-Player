import * as store from './store.js';
import * as player from './player.js';
import {
  coverHtml,
  hydrateCovers,
  getCoverUrl,
  forgetCover,
  clearCoverCache,
  parseAudioFile,
  isAudioFile,
  makeId,
  normalizeCover,
  normalizeBackgroundImage,
} from './media.js';
import {
  putAudio,
  putCover,
  deleteCover,
  putBackground,
  getBackground,
  deleteBackground,
  storageEstimate,
} from './db.js';
import { icon } from './icons.js';
import {
  fmtTime,
  fmtDurationLong,
  plural,
  esc,
  toast,
  confirmAction,
  askName,
  formatBytes,
  vibrate,
} from './utils.js';
import { THEME_GROUPS, getTheme } from './themes.js';

const SORT_OPTIONS = [
  { key: 'recent', label: 'Mais recentes' },
  { key: 'title', label: 'Título (A–Z)' },
  { key: 'artist', label: 'Artista (A–Z)' },
  { key: 'duration', label: 'Duração' },
  { key: 'oldest', label: 'Adicionadas primeiro' },
];

const NAV_ITEMS = [
  ['home', 'Início', 'home'],
  ['library', 'Biblioteca', 'disc'],
  ['playlists', 'Playlists', 'list'],
  ['favorites', 'Curtidas', 'heart'],
  ['settings', 'Ajustes', 'settings'],
];

const state = {
  route: { name: 'home', playlistId: null },
  library: { q: '', genre: '' },
  isSeeking: false,
  playerOpen: false,
  actions: new Map(),
  pendingTrackId: null,
  pendingCoverEdit: null,
  importRunning: false,
  importSummary: null,
  edit: { trackId: null, coverBlob: null, removeCover: false, previewUrl: null },
  installPrompt: null,
  bgImageUrl: '',
};

const scrollPositions = new Map();
let activeRouteKey = '';
let lastUiTrackId;
let miniTrackId = null;
let nowCoverKey = '';
let nowCoverToken = 0;
let themeFontHref = '';
let dragDepth = 0;
let deferredPrompt = null;

function $(id) {
  return document.getElementById(id);
}

// ---------- Temas ----------

function loadThemeFont(theme) {
  const href = theme.fonts
    ? `https://fonts.googleapis.com/css2?family=${theme.fonts}&display=swap`
    : '';
  if (href === themeFontHref) return;
  themeFontHref = href;
  let link = $('theme-font-link');
  if (!href) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = document.createElement('link');
    link.id = 'theme-font-link';
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  link.href = href;
}

function syncNativeSystemBars(dark) {
  const Native = window.VynlNative;
  if (!Native?.Capacitor?.isNativePlatform?.() || !Native.SystemBars) return;
  try {
    Native.SystemBars.setStyle({ style: dark ? 'DARK' : 'LIGHT' })?.catch?.(() => {});
  } catch {
    /* ignora */
  }
}

function applyTheme(key) {
  const theme = getTheme(key);
  document.documentElement.dataset.theme = theme.key;
  loadThemeFont(theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.swatch[0]);
  syncNativeSystemBars(theme.dark);
  return theme;
}

function clearBackgroundImage() {
  if (state.bgImageUrl) {
    URL.revokeObjectURL(state.bgImageUrl);
    state.bgImageUrl = '';
  }
  const root = document.documentElement;
  root.classList.remove('has-custom-bg-image');
  root.style.removeProperty('--custom-bg-image');
}

function applyBackgroundBlob(blob) {
  if (!blob) {
    clearBackgroundImage();
    return;
  }
  if (state.bgImageUrl) URL.revokeObjectURL(state.bgImageUrl);
  state.bgImageUrl = URL.createObjectURL(blob);
  const root = document.documentElement;
  root.classList.add('has-custom-bg-image');
  root.style.setProperty('--custom-bg-image', `url("${state.bgImageUrl}")`);
}

async function restoreBackgroundImage() {
  let changed = false;
  try {
    const blob = await getBackground();
    if (blob) {
      applyBackgroundBlob(blob);
      if (!store.getSettings().bgImage) {
        store.updateSettings({ bgImage: true });
        changed = true;
      }
      if (state.route.name === 'settings') refreshCurrentView({ preserveScroll: true });
      return;
    }
  } catch (error) {
    console.error('Falha ao carregar imagem de fundo', error);
  }
  clearBackgroundImage();
  if (store.getSettings().bgImage) {
    store.updateSettings({ bgImage: false });
    changed = true;
  }
  if (changed && state.route.name === 'settings') refreshCurrentView({ preserveScroll: true });
}

async function pickBackgroundImage(file) {
  if (!file) return;
  const isImage =
    file.type.startsWith('image/') ||
    (!file.type && /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name || ''));
  if (!isImage) {
    toast('Escolha um arquivo de imagem.', { type: 'error' });
    return;
  }
  if (file.size > 30 * 1024 * 1024) {
    toast('Imagem muito grande (máximo 30 MB).', { type: 'error' });
    return;
  }
  try {
    const normalized = await normalizeBackgroundImage(file);
    if (!normalized) {
      toast('Não foi possível usar essa imagem como fundo.', { type: 'error' });
      return;
    }
    await putBackground(normalized);
    applyBackgroundBlob(normalized);
    store.updateSettings({ bgImage: true });
    vibrate(8);
    toast('Imagem de fundo aplicada.');
    if (state.route.name === 'settings') refreshCurrentView({ preserveScroll: true });
  } catch (error) {
    console.error('Falha ao salvar imagem de fundo', error);
    toast('Falha ao salvar a imagem de fundo.', { type: 'error' });
  }
}

async function removeBackgroundImage() {
  try {
    await deleteBackground();
  } catch (error) {
    console.error('Falha ao remover imagem de fundo', error);
    toast('Falha ao remover a imagem de fundo.', { type: 'error' });
    return;
  }
  clearBackgroundImage();
  store.updateSettings({ bgImage: false });
  vibrate(8);
  toast('Imagem de fundo removida.');
  if (state.route.name === 'settings') refreshCurrentView({ preserveScroll: true });
}

function selectTheme(key) {
  const theme = applyTheme(key);
  store.updateSettings({ theme: theme.key });
  document.querySelectorAll('.theme-card').forEach((card) => {
    const active = card.dataset.themeKey === theme.key;
    card.classList.toggle('is-active', active);
    const existing = card.querySelector('.theme-check');
    if (active && !existing) {
      const check = document.createElement('span');
      check.className = 'theme-check';
      check.innerHTML = icon('check', 18);
      card.appendChild(check);
    } else if (!active && existing) {
      existing.remove();
    }
  });
  vibrate(8);
}

// ---------- Utilitários gerais ----------

function greeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function sortLabel(key) {
  return SORT_OPTIONS.find((option) => option.key === key)?.label || 'Mais recentes';
}

function sleepShortText(ms) {
  const sec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  if (sec >= 60) return `${Math.ceil(sec / 60)} min`;
  return `${sec} s`;
}

function sleepCountdownText(ms) {
  const sec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m > 0) return `${m}min ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

function sleepDescription() {
  const sleep = player.getState().sleep;
  if (sleep.mode === 'end') return 'Pausa no fim da faixa atual';
  if (sleep.mode === 'minutes') return `Pausa em ${sleepShortText(player.sleepRemaining())}`;
  return 'Desligar a música automaticamente';
}

function isStandalone() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

function previewHtml(track) {
  return `<span class="sheet-cover">${coverHtml(track.id, track.hasCover, track.title)}</span>
    <div><strong>${esc(track.title)}</strong><span>${esc(track.artist || 'Artista desconhecido')}</span></div>`;
}

// ---------- Navegação e rotas ----------

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const path = raw.split('?')[0];
  if (!path || path === 'home') return { name: 'home' };
  const parts = path.split('/');
  if (parts[0] === 'playlist' && parts[1]) {
    return { name: 'playlist', playlistId: decodeURIComponent(parts[1]) };
  }
  if (['library', 'playlists', 'favorites', 'settings'].includes(parts[0])) {
    return { name: parts[0] };
  }
  return { name: 'home' };
}

function routeKey(route) {
  if (!route) return '';
  return route.name === 'playlist' ? `playlist:${route.playlistId}` : route.name;
}

function navigate(path, options = {}) {
  const target = `#/${path}`;
  if (location.hash === target) {
    renderRoute();
    return;
  }
  if (options.replace) {
    history.replaceState(null, '', target);
    renderRoute();
  } else {
    location.hash = target;
  }
}

function mountNav() {
  const nav = $('bottom-nav');
  nav.innerHTML = NAV_ITEMS.map(
    ([key, label, iconName]) =>
      `<a class="nav-item" href="#/${key}" data-nav="${key}">${icon(iconName, 22)}<span>${label}</span></a>`
  ).join('');
}

function updateNav(route) {
  document.querySelectorAll('#bottom-nav .nav-item').forEach((item) => {
    const active =
      item.dataset.nav === route.name ||
      (route.name === 'playlist' && item.dataset.nav === 'playlists');
    item.classList.toggle('is-active', active);
    if (active) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
}

function renderTopbar(route) {
  const topbar = $('topbar');
  let html = '';
  if (route.name === 'home') {
    html = `
      <a class="brand" href="#/home" aria-label="Vynl — Início">
        <img class="brand-logo" src="./icons/icon-192.png" alt="" width="42" height="42">
        <span class="brand-name">Vynl</span>
        <span class="brand-badge">Mobile</span>
      </a>
      <div class="topbar-actions">
        <button class="icon-btn" type="button" data-open-import aria-label="Adicionar músicas">${icon('upload', 22)}</button>
      </div>`;
  } else if (route.name === 'library') {
    html = `
      <h1 class="topbar-title">Biblioteca</h1>
      <div class="topbar-actions">
        <button class="btn btn-primary btn-sm" type="button" data-open-import>${icon('plus', 16)}<span>Adicionar</span></button>
      </div>`;
  } else if (route.name === 'playlists') {
    html = `
      <h1 class="topbar-title">Playlists</h1>
      <div class="topbar-actions">
        <button class="icon-btn" type="button" data-action="new-playlist" aria-label="Nova playlist">${icon('plus', 22)}</button>
      </div>`;
  } else if (route.name === 'favorites') {
    const count = store.stats().favorites;
    html = `
      <h1 class="topbar-title">Curtidas</h1>
      ${count ? `<span class="topbar-count">${plural(count, 'faixa', 'faixas')}</span>` : ''}`;
  } else if (route.name === 'settings') {
    html = `<h1 class="topbar-title">Ajustes</h1>`;
  } else if (route.name === 'playlist') {
    const playlist = store.getPlaylist(route.playlistId);
    html = `
      <button class="icon-btn topbar-back" type="button" data-action="go-back" aria-label="Voltar para playlists">${icon('arrow-left', 22)}</button>
      <h1 class="topbar-title">${esc(playlist?.name || 'Playlist')}</h1>
      <div class="topbar-actions">
        <button class="icon-btn" type="button" data-action="playlist-menu" data-id="${esc(route.playlistId)}" aria-label="Opções da playlist">${icon('more', 22)}</button>
      </div>`;
  }
  topbar.innerHTML = html;
}

function renderRoute(options = {}) {
  const { preserveScroll = false } = options;
  const route = parseHash();
  if (route.name === 'playlist' && !store.getPlaylist(route.playlistId)) {
    toast('Playlist não encontrada.', { type: 'error' });
    navigate('playlists', { replace: true });
    return;
  }
  const key = routeKey(route);
  const view = $('view');
  const previousScroll = view.scrollTop;
  if (activeRouteKey && activeRouteKey !== key) {
    scrollPositions.set(activeRouteKey, previousScroll);
  }
  const targetScroll = preserveScroll ? previousScroll : scrollPositions.get(key) || 0;
  state.route = route;
  activeRouteKey = key;
  updateNav(route);
  renderTopbar(route);
  renderView(route);
  view.scrollTop = targetScroll;
}

function refreshCurrentView(options = {}) {
  renderRoute({ preserveScroll: options.preserveScroll !== false });
}

function renderView(route) {
  const view = $('view');
  switch (route.name) {
    case 'home':
      view.innerHTML = renderHomeView();
      break;
    case 'library':
      view.innerHTML = renderLibraryView();
      break;
    case 'playlists':
      view.innerHTML = renderPlaylistsView();
      break;
    case 'playlist':
      view.innerHTML = renderPlaylistView(route.playlistId);
      break;
    case 'favorites':
      view.innerHTML = renderFavoritesView();
      break;
    case 'settings':
      view.innerHTML = renderSettingsView();
      break;
    default:
      view.innerHTML = renderHomeView();
  }
  hydrateCovers(view);
  syncTrackRows();
  syncFavoriteButtons();
  updateSleepLabel();
  if (route.name === 'settings') {
    syncSettingsControls();
    updateStorageLabel();
  }
}

// ---------- Listas e cards ----------

function currentLibraryTracks() {
  return store.queryTracks({ ...state.library, sort: store.getSettings().sort });
}

function idsForList(list, element) {
  if (list === 'library') return currentLibraryTracks().map((track) => track.id);
  if (list === 'favorites') return store.queryTracks({ favOnly: true }).map((track) => track.id);
  if (list === 'history') return store.getHistory(100).map((entry) => entry.track.id);
  if (list === 'playlist') {
    const id = element?.dataset?.playlistId || state.route.playlistId;
    const playlist = store.getPlaylist(id);
    return playlist ? playlist.trackIds.filter((trackId) => store.getTrack(trackId)) : [];
  }
  return store.queryTracks({}).map((track) => track.id);
}

function listIdsFromElement(element) {
  if (!element) return null;
  const holder = element.closest('[data-track-list], [data-list]');
  if (!holder) return null;
  const list = holder.dataset.trackList || holder.dataset.list;
  if (!list) return null;
  return idsForList(list, holder);
}

function trackRow(track, options = {}) {
  const current = player.getState().currentId === track.id;
  const playlistAttr = options.playlistId ? ` data-playlist-id="${esc(options.playlistId)}"` : '';
  return `<div class="track-row ${current ? 'is-current' : ''}" data-track-row data-track-id="${esc(track.id)}"${playlistAttr}>
    <button class="track-main" type="button" data-action="play-track" data-id="${esc(track.id)}" aria-label="Tocar ${esc(track.title)}">
      <span class="track-cover">${coverHtml(track.id, track.hasCover, track.title)}</span>
      <span class="track-text">
        <span class="track-title">${esc(track.title)}</span>
        <span class="track-sub">${esc(track.artist || 'Artista desconhecido')}${track.album ? ` · ${esc(track.album)}` : ''}</span>
      </span>
    </button>
    <span class="track-dur">${fmtTime(track.duration)}</span>
    <span class="track-eq" aria-hidden="true"><i></i><i></i><i></i></span>
    <button class="icon-btn sm fav-btn ${track.favorite ? 'is-fav' : ''}" type="button" data-action="toggle-fav" data-id="${esc(track.id)}" aria-label="${track.favorite ? 'Remover das curtidas' : 'Curtir'}" aria-pressed="${track.favorite}">${icon('heart', 18)}</button>
    <button class="icon-btn sm" type="button" data-action="track-menu" data-id="${esc(track.id)}" aria-label="Mais opções">${icon('more', 18)}</button>
  </div>`;
}

function trackCard(track, list) {
  return `<button class="card" type="button" data-action="play-track" data-id="${esc(track.id)}" data-list="${esc(list)}" aria-label="Tocar ${esc(track.title)}">
    <span class="card-cover">${coverHtml(track.id, track.hasCover, track.title)}</span>
    <span class="card-title">${esc(track.title)}</span>
    <span class="card-sub">${esc(track.artist || 'Artista desconhecido')}</span>
  </button>`;
}

function playlistCoverHtml(playlist) {
  const tracks = store.getPlaylistTracks(playlist).slice(0, 4);
  if (!tracks.length) {
    return `<span class="mosaic mosaic-empty">${icon('list', 30)}</span>`;
  }
  return `<span class="mosaic">${Array.from({ length: 4 })
    .map((_, index) => {
      const track = tracks[index];
      return `<span class="mosaic-cell">${track ? coverHtml(track.id, track.hasCover, track.title) : ''}</span>`;
    })
    .join('')}</span>`;
}

function playlistCard(playlist, extraClass = '') {
  return `<a class="card ${extraClass}" href="#/playlist/${encodeURIComponent(playlist.id)}">
    <span class="card-cover">${playlistCoverHtml(playlist)}</span>
    <span class="card-title">${esc(playlist.name)}</span>
    <span class="card-sub">${plural(playlist.trackIds.length, 'faixa', 'faixas')}</span>
  </a>`;
}

// ---------- Views ----------

function renderHomeView() {
  const stats = store.stats();
  if (!stats.total) {
    return `<section class="hero">
      <p class="eyebrow">${greeting()}</p>
      <h1>Sua música,<br>no seu bolso.</h1>
      <p class="sub">Adicione seus arquivos de áudio e monte sua biblioteca pessoal. Tudo fica salvo neste aparelho — sem conta e sem nuvem.</p>
      <div class="hero-actions">
        <button class="btn btn-primary" type="button" data-open-import>${icon('upload', 18)} Adicionar músicas</button>
      </div>
    </section>
    <button class="dropzone" type="button" data-open-import>
      ${icon('folder', 30)}
      <strong>Toque para escolher arquivos</strong>
      <span>MP3, M4A, FLAC, WAV, OGG, Opus e AAC</span>
    </button>
    <div class="feature-list">
      <div class="feature">
        <span class="feature-icon">${icon('music', 19)}</span>
        <div><strong>Metadados e capas</strong><p>Título, artista, álbum, gênero e capa são lidos direto dos seus arquivos.</p></div>
      </div>
      <div class="feature">
        <span class="feature-icon">${icon('list', 19)}</span>
        <div><strong>Playlists e curtidas</strong><p>Organize coleções, favorite músicas e acompanhe o que você vem ouvindo.</p></div>
      </div>
      <div class="feature">
        <span class="feature-icon">${icon('wifi-off', 19)}</span>
        <div><strong>Offline de verdade</strong><p>Funciona sem internet e integra com os controles de mídia do sistema.</p></div>
      </div>
    </div>`;
  }

  const history = store.getHistory(12);
  const currentTrack = player.getCurrentTrack();
  const lastTrack = currentTrack || history[0]?.track || null;
  const favorites = store.queryTracks({ favOnly: true }).slice(0, 10);
  const playlists = store.getPlaylists().slice(0, 8);
  const genres = store.genres().slice(0, 12);
  const recents = history.slice(0, 10).map((entry) => entry.track);

  return `<section class="hero">
    <p class="eyebrow">${greeting()}</p>
    <h1>Sua biblioteca,<br>do seu jeito.</h1>
    <p class="sub">${plural(stats.total, 'música', 'músicas')} · ${fmtDurationLong(stats.duration)} · ${stats.favorites} ${stats.favorites === 1 ? 'curtida' : 'curtidas'}</p>
    <div class="hero-actions">
      <button class="btn btn-primary" type="button" data-action="play-all">${icon('play', 18)} Tocar tudo</button>
      <button class="btn btn-ghost" type="button" data-action="shuffle-all">${icon('shuffle', 18)} Aleatório</button>
    </div>
  </section>
  ${
    lastTrack
      ? `<section class="section">
          <div class="section-head">
            <h2>${currentTrack ? 'Tocando agora' : 'Continuar ouvindo'}</h2>
            <a class="section-link" href="#/library">Biblioteca ${icon('chevron-right', 14)}</a>
          </div>
          <button class="continue-card" type="button" data-action="play-track" data-id="${esc(lastTrack.id)}" data-list="library">
            <span class="continue-cover">${coverHtml(lastTrack.id, lastTrack.hasCover, lastTrack.title)}</span>
            <span class="continue-info">
              <span class="eyebrow">${currentTrack ? 'No player' : 'Última sessão'}</span>
              <strong>${esc(lastTrack.title)}</strong>
              <small>${esc(lastTrack.artist || 'Artista desconhecido')}</small>
            </span>
            <span class="continue-play">${icon(player.getState().playing ? 'pause' : 'play', 22)}</span>
          </button>
        </section>`
      : ''
  }
  <section class="section">
    <div class="section-head">
      <h2>Playlists</h2>
      <a class="section-link" href="#/playlists">Ver todas ${icon('chevron-right', 14)}</a>
    </div>
    <div class="h-scroll">
      ${playlists.map((playlist) => playlistCard(playlist)).join('')}
      <button class="card" type="button" data-action="new-playlist">
        <span class="card-cover playlist-new">${icon('plus', 26)}</span>
        <span class="card-title">Nova playlist</span>
        <span class="card-sub">Crie uma coleção</span>
      </button>
    </div>
  </section>
  ${
    favorites.length
      ? `<section class="section">
          <div class="section-head">
            <h2>Curtidas</h2>
            <a class="section-link" href="#/favorites">Ver todas ${icon('chevron-right', 14)}</a>
          </div>
          <div class="h-scroll">${favorites.map((track) => trackCard(track, 'favorites')).join('')}</div>
        </section>`
      : ''
  }
  ${
    recents.length
      ? `<section class="section">
          <div class="section-head"><h2>Ouvidas recentemente</h2></div>
          <div class="h-scroll">${recents.map((track) => trackCard(track, 'history')).join('')}</div>
        </section>`
      : ''
  }
  ${
    genres.length
      ? `<section class="section">
          <div class="section-head"><h2>Gêneros</h2></div>
          <div class="chips chips-wrap">${genres
            .map((genre) => `<button class="chip" type="button" data-action="genre-from-home" data-genre="${esc(genre)}">${esc(genre)}</button>`)
            .join('')}</div>
        </section>`
      : ''
  }`;
}

function renderLibraryView() {
  const all = store.getTracks();
  if (!all.length) {
    return `<div class="empty">
      <div class="empty-icon">${icon('disc', 34)}</div>
      <h2>Sua biblioteca está vazia</h2>
      <p>Adicione músicas do aparelho para começar. Os arquivos ficam salvos somente aqui.</p>
      <button class="btn btn-primary" type="button" data-open-import>${icon('upload', 18)} Adicionar músicas</button>
    </div>`;
  }
  const genres = store.genres();
  if (state.library.genre && !genres.includes(state.library.genre)) state.library.genre = '';
  return `<div class="search-row">
    <div class="search-box">
      ${icon('search', 19)}
      <input id="library-search" type="search" inputmode="search" autocomplete="off" placeholder="Buscar na biblioteca" value="${esc(state.library.q)}" aria-label="Buscar na biblioteca">
      <button class="search-clear" id="library-clear" type="button" aria-label="Limpar busca" ${state.library.q ? '' : 'hidden'}>${icon('x', 14)}</button>
    </div>
    <button class="icon-btn" type="button" data-action="open-sort" aria-label="Ordenar" title="Ordenar">${icon('sort', 22)}</button>
  </div>
  ${
    genres.length
      ? `<div class="chips" id="genre-chips">${['', ...genres]
          .map(
            (genre) =>
              `<button class="chip ${state.library.genre === genre ? 'is-active' : ''}" type="button" data-action="set-genre" data-genre="${esc(genre)}">${genre ? esc(genre) : 'Todas'}</button>`
          )
          .join('')}</div>`
      : ''
  }
  <div id="library-results">${renderLibraryResults()}</div>`;
}

function renderLibraryResults() {
  const tracks = currentLibraryTracks();
  if (!tracks.length) {
    return `<div class="empty">
      <div class="empty-icon">${icon('search', 30)}</div>
      <h2>Nada encontrado</h2>
      <p>Tente outro termo ou remova os filtros.</p>
      <button class="btn btn-ghost btn-sm" type="button" data-action="reset-filters">Limpar filtros</button>
    </div>`;
  }
  const sort = store.getSettings().sort;
  return `<div class="list-toolbar">
    <span>${plural(tracks.length, 'música', 'músicas')} · ${sortLabel(sort)}</span>
    <div class="list-toolbar-actions">
      <button class="icon-btn sm" type="button" data-action="play-list" data-list="library" aria-label="Tocar lista">${icon('play', 18)}</button>
      <button class="icon-btn sm" type="button" data-action="shuffle-list" data-list="library" aria-label="Tocar aleatório">${icon('shuffle', 18)}</button>
    </div>
  </div>
  <div class="track-list" data-track-list="library">${tracks.map((track) => trackRow(track)).join('')}</div>`;
}

function refreshLibrary() {
  const results = $('library-results');
  if (!results) return;
  results.innerHTML = renderLibraryResults();
  hydrateCovers(results);
  syncTrackRows();
  syncFavoriteButtons();
  const clearBtn = $('library-clear');
  if (clearBtn) clearBtn.hidden = !state.library.q;
}

function renderPlaylistsView() {
  const playlists = store.getPlaylists();
  return `<p class="view-intro">${playlists.length ? `${plural(playlists.length, 'playlist', 'playlists')} na sua coleção.` : 'Monte coleções para cada momento.'}</p>
  <div class="playlist-grid">
    <button class="playlist-card" type="button" data-action="new-playlist">
      <span class="playlist-new">${icon('plus', 28)}</span>
      <strong>Nova playlist</strong>
      <span class="sub">Criar uma coleção</span>
    </button>
    ${playlists
      .map(
        (playlist) => `<a class="playlist-card" href="#/playlist/${encodeURIComponent(playlist.id)}">
          <span class="card-cover">${playlistCoverHtml(playlist)}</span>
          <strong>${esc(playlist.name)}</strong>
          <span class="sub">${plural(playlist.trackIds.length, 'faixa', 'faixas')}</span>
        </a>`
      )
      .join('')}
  </div>`;
}

function renderPlaylistView(playlistId) {
  const playlist = store.getPlaylist(playlistId);
  if (!playlist) return '';
  const tracks = store.getPlaylistTracks(playlist);
  const duration = tracks.reduce((sum, track) => sum + (track.duration || 0), 0);
  return `<section class="playlist-hero">
    <span class="playlist-hero-cover">${playlistCoverHtml(playlist)}</span>
    <div class="playlist-hero-text">
      <p class="eyebrow">Playlist</p>
      <h1>${esc(playlist.name)}</h1>
      <p>${plural(tracks.length, 'faixa', 'faixas')}${tracks.length ? ` · ${fmtDurationLong(duration)}` : ''}</p>
    </div>
  </section>
  <div class="playlist-actions">
    <button class="btn btn-primary" type="button" data-action="playlist-play" data-id="${esc(playlist.id)}">${icon('play', 18)} Tocar</button>
    <button class="btn btn-ghost" type="button" data-action="playlist-shuffle" data-id="${esc(playlist.id)}" aria-label="Tocar playlist no modo aleatório">${icon('shuffle', 18)} Aleatório</button>
    <button class="icon-btn" type="button" data-action="playlist-menu" data-id="${esc(playlist.id)}" aria-label="Opções da playlist">${icon('more', 22)}</button>
  </div>
  ${
    tracks.length
      ? `<div class="track-list" data-track-list="playlist" data-playlist-id="${esc(playlist.id)}">${tracks.map((track) => trackRow(track, { playlistId: playlist.id })).join('')}</div>`
      : `<div class="empty">
          <div class="empty-icon">${icon('music', 30)}</div>
          <h2>Playlist vazia</h2>
          <p>Abra a biblioteca, toque no menu de uma música e escolha “Adicionar à playlist”.</p>
          <a class="btn btn-primary" href="#/library">Ir para a biblioteca</a>
        </div>`
  }`;
}

function renderFavoritesView() {
  const tracks = store.queryTracks({ favOnly: true, sort: store.getSettings().sort });
  if (!tracks.length) {
    return `<div class="empty">
      <div class="empty-icon">${icon('heart', 32)}</div>
      <h2>Nenhuma curtida ainda</h2>
      <p>Toque no coração de uma música para guardar suas favoritas aqui.</p>
      <a class="btn btn-primary" href="#/library">Explorar biblioteca</a>
    </div>`;
  }
  return `<p class="view-intro">As músicas que você marcou com o coração.</p>
  <div class="list-toolbar">
    <span>${plural(tracks.length, 'música curtida', 'músicas curtidas')} · ${sortLabel(store.getSettings().sort)}</span>
    <div class="list-toolbar-actions">
      <button class="icon-btn sm" type="button" data-action="play-list" data-list="favorites" aria-label="Tocar curtidas">${icon('play', 18)}</button>
      <button class="icon-btn sm" type="button" data-action="shuffle-list" data-list="favorites" aria-label="Tocar curtidas aleatoriamente">${icon('shuffle', 18)}</button>
    </div>
  </div>
  <div class="track-list" data-track-list="favorites">${tracks.map((track) => trackRow(track)).join('')}</div>`;
}

function renderSettingsView() {
  const settings = store.getSettings();
  const stats = store.stats();
  const ps = player.getState();
  const hasBgImage = Boolean(settings.bgImage && state.bgImageUrl);
  const bgImagePreview = hasBgImage
    ? `<img src="${esc(state.bgImageUrl)}" alt="Prévia da imagem de fundo">`
    : icon('image', 28);
  const themeGroups = THEME_GROUPS.map(
    (group) => `<div class="theme-group">
      <p class="eyebrow">${esc(group.name)}</p>
      <div class="theme-grid">${group.themes
        .map(
          (theme) => `<button class="theme-card ${settings.theme === theme.key ? 'is-active' : ''}" type="button" data-action="select-theme" data-theme-key="${esc(theme.key)}">
            <span class="theme-swatches">${theme.swatch.map((color) => `<i style="background:${esc(color)}"></i>`).join('')}</span>
            <span class="theme-name">${esc(theme.label)}</span>
            ${settings.theme === theme.key ? `<span class="theme-check">${icon('check', 18)}</span>` : ''}
          </button>`
        )
        .join('')}</div>
    </div>`
  ).join('');

  const installRow = isStandalone()
    ? `<div class="setting-row">
        <span class="setting-row-icon">${icon('check', 18)}</span>
        <div class="setting-row-info">
          <span class="setting-row-title">Aplicativo instalado</span>
          <span class="setting-row-desc">Você está usando o Vynl em modo aplicativo.</span>
        </div>
      </div>`
    : `<button class="setting-row-btn" type="button" data-action="install-app">
        <span class="setting-row-icon">${icon('download', 18)}</span>
        <span class="setting-row-info">
          <span class="setting-row-title">Instalar aplicativo</span>
          <span class="setting-row-desc">Adicione o Vynl à tela inicial para abrir em tela cheia.</span>
        </span>
        <span class="chevron">${icon('chevron-right', 18)}</span>
      </button>`;

  return `<section class="settings-section">
    <h2>Aparência</h2>
    <div class="bg-image-card panel">
      <div class="bg-image-preview ${hasBgImage ? 'has-image' : ''}">${bgImagePreview}</div>
      <div class="bg-image-info">
        <span class="setting-row-title">Imagem de fundo</span>
        <span class="setting-row-desc">${hasBgImage ? 'Sua foto aparece atrás das telas, com uma camada do tema para manter a leitura confortável.' : 'Escolha uma foto do aparelho para personalizar o fundo das telas.'}</span>
        <div class="bg-image-actions">
          <button class="btn btn-primary btn-sm" type="button" data-action="pick-bg-image">${icon('image', 16)}<span>${hasBgImage ? 'Trocar foto' : 'Escolher foto'}</span></button>
          ${hasBgImage ? `<button class="btn btn-ghost btn-sm" type="button" data-action="remove-bg-image">Remover</button>` : ''}
        </div>
      </div>
    </div>
    ${themeGroups}
  </section>
  <section class="settings-section">
    <h2>Reprodução</h2>
    <div class="panel">
      <div class="setting-row">
        <div class="setting-row-info">
          <span class="setting-row-title">Rádio automática</span>
          <span class="setting-row-desc">Ao terminar a fila, adiciona músicas parecidas automaticamente.</span>
        </div>
        <label class="switch">
          <input id="settings-radio" type="checkbox" ${settings.autoRadio ? 'checked' : ''} aria-label="Rádio automática">
          <span class="switch-track"></span>
        </label>
      </div>
      <div class="setting-row is-column">
        <div class="setting-row-info">
          <span class="setting-row-title">Volume</span>
          <span class="setting-row-desc">Ajuste o volume interno do player.</span>
        </div>
        <div class="volume-row">
          ${icon('volume', 19)}
          <input id="settings-volume" class="slider" type="range" min="0" max="1" step="0.01" value="${ps.volume}" style="--fill:${Math.round(ps.volume * 100)}%" aria-label="Volume do player">
        </div>
      </div>
      <button class="setting-row-btn" type="button" data-action="open-sleep">
        <span class="setting-row-icon">${icon('moon', 18)}</span>
        <span class="setting-row-info">
          <span class="setting-row-title">Timer de sono</span>
          <span class="setting-row-desc" data-sleep-desc>${esc(sleepDescription())}</span>
        </span>
        <span class="chevron">${icon('chevron-right', 18)}</span>
      </button>
    </div>
  </section>
  <section class="settings-section">
    <h2>Biblioteca</h2>
    <div class="stat-grid">
      <div class="stat"><strong>${stats.total}</strong><span>${stats.total === 1 ? 'música' : 'músicas'}</span></div>
      <div class="stat"><strong>${stats.total ? fmtDurationLong(stats.duration) : '0min'}</strong><span>de som</span></div>
      <div class="stat"><strong>${stats.favorites}</strong><span>${stats.favorites === 1 ? 'curtida' : 'curtidas'}</span></div>
    </div>
    <div class="panel">
      <button class="setting-row-btn" type="button" data-open-import>
        <span class="setting-row-icon">${icon('upload', 18)}</span>
        <span class="setting-row-info">
          <span class="setting-row-title">Adicionar músicas</span>
          <span class="setting-row-desc">Importar arquivos de áudio do aparelho.</span>
        </span>
        <span class="chevron">${icon('chevron-right', 18)}</span>
      </button>
      <div class="setting-row">
        <span class="setting-row-icon">${icon('disc', 18)}</span>
        <div class="setting-row-info">
          <span class="setting-row-title">Espaço usado</span>
          <span class="setting-row-desc" id="storage-usage">Calculando…</span>
        </div>
      </div>
      <button class="setting-row-btn" type="button" data-action="clear-history">
        <span class="setting-row-icon">${icon('clock', 18)}</span>
        <span class="setting-row-info">
          <span class="setting-row-title">Limpar histórico</span>
          <span class="setting-row-desc">Remove a lista de músicas ouvidas recentemente.</span>
        </span>
        <span class="chevron">${icon('chevron-right', 18)}</span>
      </button>
      <button class="setting-row-btn is-danger" type="button" data-action="wipe-library">
        <span class="setting-row-icon">${icon('trash', 18)}</span>
        <span class="setting-row-info">
          <span class="setting-row-title">Apagar biblioteca</span>
          <span class="setting-row-desc">Exclui todas as músicas, capas e playlists deste aparelho.</span>
        </span>
        <span class="chevron">${icon('chevron-right', 18)}</span>
      </button>
    </div>
  </section>
  <section class="settings-section">
    <h2>Aplicativo</h2>
    <div class="panel">
      ${installRow}
      <div class="setting-row">
        <span class="setting-row-icon">${icon('vinyl', 18)}</span>
        <div class="setting-row-info">
          <span class="setting-row-title">Vynl Mobile 1.0</span>
          <span class="setting-row-desc">Player pessoal e offline. Seus arquivos e dados ficam somente neste dispositivo. Recursos de YouTube Music continuam disponíveis na versão web do Vynl.</span>
        </div>
      </div>
    </div>
  </section>`;
}

async function updateStorageLabel() {
  const el = $('storage-usage');
  if (!el) return;
  const estimate = await storageEstimate();
  if (!el.isConnected) return;
  if (estimate && typeof estimate.usage === 'number' && estimate.usage > 0) {
    el.textContent = estimate.quota
      ? `${formatBytes(estimate.usage)} usados de ${formatBytes(estimate.quota)} disponíveis`
      : `${formatBytes(estimate.usage)} usados`;
  } else {
    const stats = store.stats();
    el.textContent = plural(stats.total, 'música armazenada', 'músicas armazenadas');
  }
}

// ---------- Mini player e player em tela cheia ----------

function mountMiniPlayer() {
  const mini = $('mini-player');
  mini.innerHTML = `<span class="mini-progress"><span id="mini-progress-bar"></span></span>
    <button class="mini-open" type="button" data-action="open-player" aria-label="Abrir player">
      <span class="mini-cover" data-cover-wrap id="mini-cover"></span>
      <span class="mini-text"><strong id="mini-title"></strong><span id="mini-artist"></span></span>
    </button>
    <button class="icon-btn mini-play" type="button" data-action="toggle-play" id="mini-play" aria-label="Tocar">${icon('play', 20)}</button>
    <button class="icon-btn mini-next" type="button" data-action="next-track" aria-label="Próxima música">${icon('skip-forward', 20)}</button>`;
  mini.hidden = true;
}

function renderMiniPlayer(force = false) {
  const mini = $('mini-player');
  const app = $('app');
  if (!mini) return;
  const track = player.getCurrentTrack();
  if (!track) {
    mini.hidden = true;
    miniTrackId = null;
    app.classList.remove('has-player');
    return;
  }
  mini.hidden = false;
  app.classList.add('has-player');
  if (force || miniTrackId !== track.id) {
    miniTrackId = track.id;
    const coverEl = $('mini-cover');
    coverEl.innerHTML = coverHtml(track.id, track.hasCover, track.title);
    hydrateCovers(coverEl);
    $('mini-title').textContent = track.title;
    $('mini-artist').textContent = track.artist || 'Artista desconhecido';
  }
  const ps = player.getState();
  const playBtn = $('mini-play');
  if (playBtn) {
    playBtn.innerHTML = ps.loading ? '<span class="spinner"></span>' : icon(ps.playing ? 'pause' : 'play', 20);
    playBtn.setAttribute('aria-label', ps.playing ? 'Pausar' : 'Tocar');
  }
  updateMiniProgress(ps);
}

function updateMiniProgress(ps) {
  const bar = $('mini-progress-bar');
  if (!bar) return;
  const duration = ps.duration || player.getCurrentTrack()?.duration || 0;
  const pct = duration > 0 ? Math.max(0, Math.min(1, (ps.position || 0) / duration)) * 100 : 0;
  bar.style.width = `${pct}%`;
}

function mountPlayerSheet() {
  const sheet = $('player-sheet');
  sheet.innerHTML = `<div class="now-bg-wrap"><img id="now-bg" class="now-bg" alt="" hidden></div>
    <header class="now-top">
      <button class="icon-btn" type="button" data-action="close-player" aria-label="Minimizar player">${icon('chevron-down', 24)}</button>
      <span class="now-top-label">Tocando agora</span>
      <button class="icon-btn" type="button" data-action="now-more" aria-label="Opções da música">${icon('more', 22)}</button>
    </header>
    <div class="now-body">
      <div class="now-art" id="now-art" data-cover-wrap>
        <span class="now-art-ph">${icon('vinyl', 96)}</span>
        <img id="now-cover" alt="" hidden>
      </div>
      <div class="now-meta">
        <div class="now-text">
          <h1 id="now-title">Nada tocando</h1>
          <p class="now-artist" id="now-artist">Escolha uma música para começar</p>
          <p class="now-album" id="now-album"></p>
        </div>
        <button class="icon-btn is-fav now-fav" type="button" id="now-fav" data-action="now-fav" aria-label="Curtir" hidden>${icon('heart', 24)}</button>
      </div>
      <div class="now-progress">
        <input id="now-seek" class="slider" type="range" min="0" max="1000" step="1" value="0" aria-label="Progresso da música">
        <div class="now-times"><span id="now-current">0:00</span><span id="now-duration">0:00</span></div>
      </div>
      <div class="now-controls">
        <button id="now-shuffle" class="icon-btn mode-btn" type="button" data-action="toggle-shuffle" aria-label="Aleatório">${icon('shuffle', 20)}</button>
        <button class="icon-btn big" type="button" data-action="prev-track" aria-label="Anterior">${icon('skip-back', 28)}</button>
        <button id="now-play" class="now-play" type="button" data-action="toggle-play" aria-label="Tocar">${icon('play', 30)}</button>
        <button class="icon-btn big" type="button" data-action="next-track" aria-label="Próxima">${icon('skip-forward', 28)}</button>
        <button id="now-repeat" class="icon-btn mode-btn" type="button" data-action="cycle-repeat" aria-label="Repetir">${icon('repeat', 20)}<span class="mode-badge" id="now-repeat-badge" hidden>1</span></button>
      </div>
      <div class="now-actions">
        <button class="now-action" type="button" data-action="now-playlist">${icon('playlist-plus', 22)}<small>Playlist</small></button>
        <button class="now-action" type="button" data-action="open-queue">${icon('list', 22)}<small>Fila</small></button>
        <button class="now-action" type="button" data-action="open-sleep">${icon('moon', 22)}<small id="now-sleep-label">Dormir</small></button>
        <button class="now-action" type="button" data-action="now-edit">${icon('edit', 22)}<small>Editar</small></button>
      </div>
    </div>`;
}

async function updateNowArt(track) {
  const art = $('now-art');
  const img = $('now-cover');
  const bg = $('now-bg');
  if (!art || !img || !bg) return;
  if (!track) {
    nowCoverKey = '';
    art.classList.remove('has-cover');
    img.hidden = true;
    img.removeAttribute('src');
    bg.hidden = true;
    bg.removeAttribute('src');
    return;
  }
  const key = `${track.id}:${track.hasCover ? '1' : '0'}`;
  if (key === nowCoverKey) return;
  nowCoverKey = key;
  art.classList.remove('has-cover');
  img.hidden = true;
  img.removeAttribute('src');
  bg.hidden = true;
  bg.removeAttribute('src');
  if (!track.hasCover) return;
  const token = ++nowCoverToken;
  const url = await getCoverUrl(track.id);
  if (token !== nowCoverToken || player.getState().currentId !== track.id || !url) return;
  img.onload = () => {
    if (token !== nowCoverToken) return;
    img.hidden = false;
    art.classList.add('has-cover');
  };
  img.onerror = () => {
    img.hidden = true;
    bg.hidden = true;
  };
  img.src = url;
  bg.src = url;
  bg.hidden = false;
}

function updateNowFavorite() {
  const fav = $('now-fav');
  if (!fav) return;
  const track = player.getCurrentTrack();
  if (!track) {
    fav.hidden = true;
    return;
  }
  fav.hidden = false;
  const active = Boolean(track.favorite);
  fav.classList.toggle('is-fav', active);
  fav.setAttribute('aria-pressed', String(active));
  fav.setAttribute('aria-label', active ? 'Remover das curtidas' : 'Curtir');
}

function updateNowPlayingUI() {
  const track = player.getCurrentTrack();
  const title = $('now-title');
  if (!title) return;
  title.textContent = track ? track.title : 'Nada tocando';
  $('now-artist').textContent = track ? track.artist || 'Artista desconhecido' : 'Escolha uma música para começar';
  const album = $('now-album');
  album.textContent = track?.album || '';
  album.hidden = !track?.album;
  updateNowFavorite();
  updateNowArt(track);
  updateNowControls();
  updateProgressUI();
}

function updateNowControls() {
  const ps = player.getState();
  const track = player.getCurrentTrack();
  const playBtn = $('now-play');
  if (playBtn) {
    playBtn.innerHTML = ps.loading ? '<span class="spinner"></span>' : icon(ps.playing ? 'pause' : 'play', 30);
    playBtn.setAttribute('aria-label', ps.playing ? 'Pausar' : 'Tocar');
    playBtn.disabled = !track;
  }
  const shuffle = $('now-shuffle');
  if (shuffle) {
    shuffle.classList.toggle('is-on', Boolean(ps.shuffle));
    shuffle.setAttribute('aria-pressed', String(Boolean(ps.shuffle)));
  }
  const repeat = $('now-repeat');
  if (repeat) {
    repeat.classList.toggle('is-on', ps.repeat !== 'off');
    repeat.classList.toggle('is-one', ps.repeat === 'one');
    const badge = $('now-repeat-badge');
    if (badge) badge.hidden = ps.repeat !== 'one';
    repeat.setAttribute(
      'aria-label',
      ps.repeat === 'one' ? 'Repetir uma música' : ps.repeat === 'all' ? 'Repetir fila' : 'Repetir: desligado'
    );
  }
  updateSleepLabel();
}

function updateProgressUI() {
  const ps = player.getState();
  const track = player.getCurrentTrack();
  const duration = ps.duration || track?.duration || 0;
  const seek = $('now-seek');
  const currentEl = $('now-current');
  const durationEl = $('now-duration');
  const position = Math.max(0, Math.min(ps.position || 0, duration || Infinity));
  if (seek && !state.isSeeking) {
    seek.value = duration > 0 ? String(Math.round((position / duration) * 1000)) : '0';
  }
  if (currentEl) {
    currentEl.textContent = fmtTime(state.isSeeking && seek ? (Number(seek.value) / 1000) * duration : position);
  }
  if (durationEl) durationEl.textContent = fmtTime(duration);
  if (seek) {
    seek.disabled = !track || duration <= 0;
    const fill = duration > 0 ? (Number(seek.value) / 1000) * 100 : 0;
    const buffer = Math.max(fill, (ps.buffered || 0) * 100);
    seek.style.setProperty('--fill', `${fill}%`);
    seek.style.setProperty('--buffer', `${Math.min(100, buffer)}%`);
  }
  updateMiniProgress(ps);
}

function updateSleepLabel() {
  const label = $('now-sleep-label');
  const ps = player.getState();
  if (label) {
    if (ps.sleep.mode === 'off') label.textContent = 'Dormir';
    else if (ps.sleep.mode === 'end') label.textContent = 'Fim da faixa';
    else label.textContent = sleepShortText(player.sleepRemaining());
  }
  document.querySelectorAll('[data-sleep-desc]').forEach((el) => {
    el.textContent = sleepDescription();
  });
}

function syncTrackRows() {
  const ps = player.getState();
  document.querySelectorAll('[data-track-row]').forEach((row) => {
    const current = ps.currentId === row.dataset.trackId;
    row.classList.toggle('is-current', current);
    row.classList.toggle('is-playing', Boolean(current && ps.playing));
  });
}

function syncFavoriteButtons() {
  document.querySelectorAll('.fav-btn[data-id]').forEach((btn) => {
    const track = store.getTrack(btn.dataset.id);
    const active = Boolean(track?.favorite);
    btn.classList.toggle('is-fav', active);
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-label', active ? 'Remover das curtidas' : 'Curtir');
  });
}

function syncSettingsControls() {
  const volume = $('settings-volume');
  if (!volume) return;
  const ps = player.getState();
  volume.value = String(ps.volume);
  volume.style.setProperty('--fill', `${Math.round(ps.volume * 100)}%`);
}

function openPlayer() {
  if (!player.getCurrentTrack()) {
    toast('Escolha uma música para abrir o player.');
    return;
  }
  if (state.playerOpen) return;
  state.playerOpen = true;
  const sheet = $('player-sheet');
  sheet.classList.add('is-open');
  sheet.setAttribute('aria-hidden', 'false');
  $('app').classList.add('player-open');
  nowCoverKey = '';
  updateNowPlayingUI();
  try {
    history.pushState({ ...(history.state || {}), vynlPlayer: true }, '', location.href);
  } catch {
    /* ignora */
  }
}

function closePlayer(fromHistory = false) {
  if (!state.playerOpen) return;
  state.playerOpen = false;
  const sheet = $('player-sheet');
  sheet.classList.remove('is-open');
  sheet.setAttribute('aria-hidden', 'true');
  $('app').classList.remove('player-open');
  if (!fromHistory && history.state?.vynlPlayer) {
    history.back();
  }
}

function commitSeek() {
  if (!state.isSeeking) return;
  state.isSeeking = false;
  const seek = $('now-seek');
  const ps = player.getState();
  const duration = ps.duration || player.getCurrentTrack()?.duration || 0;
  if (seek && duration > 0) {
    player.seek((Number(seek.value) / 1000) * duration);
  }
  updateProgressUI();
}

// ---------- Dialogs ----------

function mountDialogs() {
  const root = $('dialogs-root');
  root.innerHTML = `<dialog id="confirm-dialog" class="dialog">
    <div class="dialog-body">
      <h2 id="confirm-title">Confirmar</h2>
      <p id="confirm-message"></p>
    </div>
    <div class="dialog-actions">
      <button class="btn btn-ghost" type="button" id="confirm-cancel">Cancelar</button>
      <button class="btn btn-primary" type="button" id="confirm-ok">Confirmar</button>
    </div>
  </dialog>
  <dialog id="name-dialog" class="dialog">
    <form class="name-form" novalidate>
      <h2 id="name-dialog-title">Nome</h2>
      <p id="name-dialog-hint" hidden></p>
      <input id="name-dialog-input" class="field" type="text" autocomplete="off" maxlength="80" aria-labelledby="name-dialog-title">
      <div class="dialog-actions">
        <button class="btn btn-ghost" type="button" id="name-dialog-cancel">Cancelar</button>
        <button class="btn btn-primary" type="submit" id="name-dialog-ok">Salvar</button>
      </div>
    </form>
  </dialog>
  <dialog id="import-dialog" class="dialog">
    <div class="import-card">
      <div class="import-icon" id="import-icon">${icon('upload', 28)}</div>
      <h2 id="import-title">Importando músicas</h2>
      <p id="import-message"></p>
      <div class="import-progress" id="import-progress" hidden><span id="import-bar"></span></div>
      <p class="import-current" id="import-current"></p>
      <div class="dialog-actions" id="import-actions" hidden>
        <button class="btn btn-primary" type="button" data-close-dialog>Concluir</button>
      </div>
    </div>
  </dialog>
  <dialog id="action-sheet" class="sheet">
    <div class="sheet-grip"></div>
    <div class="sheet-head">
      <strong id="action-sheet-title">Opções</strong>
      <button class="icon-btn sm" type="button" data-close-dialog aria-label="Fechar">${icon('x', 18)}</button>
    </div>
    <div class="sheet-preview" id="action-sheet-preview" hidden></div>
    <div class="sheet-body">
      <div class="action-list" id="action-sheet-list"></div>
    </div>
  </dialog>
  <dialog id="playlist-pick-sheet" class="sheet">
    <div class="sheet-grip"></div>
    <div class="sheet-head">
      <strong>Adicionar à playlist</strong>
      <button class="icon-btn sm" type="button" data-close-dialog aria-label="Fechar">${icon('x', 18)}</button>
    </div>
    <div class="sheet-preview" id="playlist-pick-preview"></div>
    <div class="sheet-body">
      <div class="action-list" id="playlist-pick-list"></div>
    </div>
  </dialog>
  <dialog id="queue-sheet" class="sheet sheet-tall">
    <div class="sheet-grip"></div>
    <div class="sheet-head">
      <strong>Fila de reprodução</strong>
      <span class="sheet-count" id="queue-count"></span>
      <button class="icon-btn sm" type="button" data-close-dialog aria-label="Fechar">${icon('x', 18)}</button>
    </div>
    <div class="sheet-body" id="queue-list"></div>
    <div class="queue-footer" id="queue-footer">
      <button class="btn btn-ghost btn-sm" type="button" data-action="save-queue">${icon('playlist-plus', 16)} Salvar playlist</button>
      <button class="btn btn-ghost btn-sm" type="button" data-action="clear-queue">${icon('trash', 16)} Limpar fila</button>
    </div>
  </dialog>
  <dialog id="sleep-sheet" class="sheet">
    <div class="sheet-grip"></div>
    <div class="sheet-head">
      <strong>Timer de sono</strong>
      <button class="icon-btn sm" type="button" data-close-dialog aria-label="Fechar">${icon('x', 18)}</button>
    </div>
    <div class="sheet-body">
      <div class="sleep-options" id="sleep-options"></div>
      <p class="sheet-note">A música pausa sozinha quando o tempo acabar ou a faixa atual terminar.</p>
    </div>
  </dialog>
  <dialog id="edit-dialog" class="dialog">
    <form id="edit-form" class="edit-form" novalidate>
      <h2>Editar música</h2>
      <div class="edit-cover-row">
        <span class="edit-cover" id="edit-cover-preview"></span>
        <div class="edit-cover-actions">
          <button class="btn btn-ghost btn-sm" type="button" id="edit-cover-pick">${icon('upload', 16)} Escolher capa</button>
          <button class="btn btn-ghost btn-sm" type="button" id="edit-cover-remove">${icon('trash', 16)} Remover capa</button>
        </div>
        <input type="file" id="edit-cover-input" accept="image/*" hidden>
      </div>
      <label>Título<input class="field" id="edit-title" maxlength="240" required></label>
      <div class="edit-grid">
        <label>Artista<input class="field" id="edit-artist" maxlength="200"></label>
        <label>Álbum<input class="field" id="edit-album" maxlength="200"></label>
      </div>
      <label>Gênero<input class="field" id="edit-genre" maxlength="120" placeholder="Ex.: Rock, Jazz, Pop"></label>
      <div class="dialog-actions">
        <button class="btn btn-ghost" type="button" data-close-dialog>Cancelar</button>
        <button class="btn btn-primary" type="submit">Salvar</button>
      </div>
    </form>
  </dialog>`;
}

function openActionSheet({ title, preview = '', actions }) {
  const dialog = $('action-sheet');
  $('action-sheet-title').textContent = title || 'Opções';
  const previewEl = $('action-sheet-preview');
  previewEl.innerHTML = preview;
  previewEl.hidden = !preview;
  if (preview) hydrateCovers(previewEl);
  state.actions = new Map(actions.map((action) => [action.key, action]));
  $('action-sheet-list').innerHTML = actions
    .map((action) => {
      const leading = action.active
        ? `<span class="action-check">${icon('check', 18)}</span>`
        : icon(action.icon || 'music', 20);
      return `<button class="action-row ${action.danger ? 'is-danger' : ''}" type="button" data-sheet-action="${esc(action.key)}">${leading}<span>${esc(action.label)}</span>${action.sub ? `<span class="action-sub">${esc(action.sub)}</span>` : ''}</button>`;
    })
    .join('');
  if (!dialog.open) dialog.showModal();
}

function openTrackActions(trackId, options = {}) {
  const track = store.getTrack(trackId);
  if (!track) return;
  const playlistId = options.playlistId || null;
  const listEl = options.listEl || null;
  const actions = [
    {
      key: 'play',
      icon: 'play',
      label: 'Tocar agora',
      run: () => {
        if (player.getState().currentId === trackId) {
          player.play();
          return;
        }
        const ids = listIdsFromElement(listEl) || store.queryTracks({}).map((item) => item.id);
        const queue = ids.includes(trackId) ? ids : [...ids, trackId];
        player.playTracks(queue, trackId, false);
      },
    },
    {
      key: 'next',
      icon: 'play-next',
      label: 'Tocar a seguir',
      run: () => {
        player.playNext(trackId);
        toast('Tocará a seguir.');
      },
    },
    {
      key: 'queue',
      icon: 'list',
      label: 'Adicionar à fila',
      run: () => {
        const added = player.addToQueue(trackId);
        toast(added ? 'Adicionada à fila.' : 'Essa música já está na fila.');
      },
    },
    {
      key: 'playlist',
      icon: 'playlist-plus',
      label: 'Adicionar à playlist',
      run: () => openPlaylistPicker(trackId),
    },
    {
      key: 'fav',
      icon: 'heart',
      label: track.favorite ? 'Remover das curtidas' : 'Curtir',
      run: () => handleToggleFavorite(trackId),
    },
    {
      key: 'edit',
      icon: 'edit',
      label: 'Editar informações',
      run: () => openEditDialog(trackId),
    },
  ];
  if (playlistId) {
    actions.push({
      key: 'remove-playlist',
      icon: 'x',
      label: 'Remover da playlist',
      run: () => {
        store.removeFromPlaylist(playlistId, trackId);
        toast('Removida da playlist.');
        refreshCurrentView({ preserveScroll: true });
      },
    });
  }
  actions.push({
    key: 'delete',
    icon: 'trash',
    label: 'Excluir da biblioteca',
    danger: true,
    run: () => deleteTrackFlow(trackId),
  });
  openActionSheet({ title: track.title, preview: previewHtml(track), actions });
}

function openPlaylistMenu(playlistId) {
  const playlist = store.getPlaylist(playlistId);
  if (!playlist) return;
  const actions = [
    {
      key: 'rename',
      icon: 'edit',
      label: 'Renomear playlist',
      run: async () => {
        const name = await askName({
          title: 'Renomear playlist',
          value: playlist.name,
          confirmLabel: 'Salvar',
        });
        if (!name) return;
        store.renamePlaylist(playlistId, name);
        toast('Playlist renomeada.');
        refreshCurrentView({ preserveScroll: true });
      },
    },
    {
      key: 'delete',
      icon: 'trash',
      label: 'Excluir playlist',
      danger: true,
      run: async () => {
        const confirmed = await confirmAction({
          title: 'Excluir playlist?',
          message: `“${playlist.name}” será excluída. As músicas continuam na sua biblioteca.`,
          confirmLabel: 'Excluir',
          cancelLabel: 'Cancelar',
          danger: true,
        });
        if (!confirmed) return;
        store.deletePlaylist(playlistId);
        toast('Playlist excluída.');
        if (state.route.name === 'playlist' && state.route.playlistId === playlistId) {
          navigate('playlists');
        } else {
          refreshCurrentView({ preserveScroll: true });
        }
      },
    },
  ];
  openActionSheet({ title: playlist.name, preview: '', actions });
}

function openSortSheet() {
  const current = store.getSettings().sort;
  const actions = SORT_OPTIONS.map((option) => ({
    key: `sort-${option.key}`,
    icon: 'sort',
    label: option.label,
    active: current === option.key,
    run: () => {
      if (current === option.key) return;
      store.updateSettings({ sort: option.key });
      toast(`Ordenando por ${option.label.toLowerCase()}.`);
      refreshCurrentView({ preserveScroll: true });
    },
  }));
  openActionSheet({ title: 'Ordenar biblioteca', preview: '', actions });
}

function renderPlaylistPicker(trackId) {
  const track = store.getTrack(trackId);
  if (!track) return;
  state.pendingTrackId = trackId;
  const preview = $('playlist-pick-preview');
  preview.innerHTML = previewHtml(track);
  hydrateCovers(preview);
  const playlists = store.getPlaylists();
  $('playlist-pick-list').innerHTML = `<button class="action-row" type="button" data-pick-new>${icon('plus', 20)}<span>Nova playlist</span></button>
    ${
      playlists.length
        ? playlists
            .map((playlist) => {
              const has = playlist.trackIds.includes(trackId);
              return `<button class="action-row" type="button" data-pick-playlist="${esc(playlist.id)}" ${has ? 'disabled' : ''}>${icon('list', 20)}<span>${esc(playlist.name)}</span><span class="action-sub">${has ? 'Já contém' : plural(playlist.trackIds.length, 'faixa', 'faixas')}</span></button>`;
            })
            .join('')
        : `<p class="sheet-note">Você ainda não tem playlists. Crie a primeira para adicionar esta música.</p>`
    }`;
}

function openPlaylistPicker(trackId) {
  if (!store.getTrack(trackId)) return;
  renderPlaylistPicker(trackId);
  const dialog = $('playlist-pick-sheet');
  if (!dialog.open) dialog.showModal();
}

function updateImportProgress(done, total, label) {
  const bar = $('import-bar');
  const message = $('import-message');
  const current = $('import-current');
  if (bar) bar.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
  if (message) message.textContent = total ? `Importando ${Math.min(done + 1, total)} de ${total}…` : 'Preparando…';
  if (current) current.textContent = label || '';
}

async function importFiles(fileList) {
  const allFiles = Array.from(fileList || []);
  const files = allFiles.filter(isAudioFile);
  const ignored = allFiles.length - files.length;
  if (!files.length) {
    toast('Nenhum arquivo de áudio compatível encontrado.', { type: 'error' });
    return;
  }
  if (state.importRunning) {
    toast('Já existe uma importação em andamento.');
    return;
  }
  state.importRunning = true;
  const dialog = $('import-dialog');
  dialog.dataset.busy = '1';
  $('import-icon').innerHTML = icon('upload', 28);
  $('import-title').textContent = 'Importando músicas';
  $('import-message').textContent = 'Lendo arquivos e extraindo capas e metadados…';
  $('import-progress').hidden = false;
  $('import-bar').style.width = '0%';
  $('import-current').textContent = '';
  $('import-actions').hidden = true;
  if (!dialog.open) dialog.showModal();
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  } catch {
    /* ignora */
  }

  let imported = 0;
  let duplicates = 0;
  let failed = 0;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    updateImportProgress(index, files.length, file.name);
    await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      const duplicate = store.findDuplicate(file.name, file.size);
      if (duplicate) {
        duplicates += 1;
        continue;
      }
      const meta = await parseAudioFile(file);
      const id = makeId();
      await putAudio(id, file);
      let hasCover = false;
      if (meta.coverBlob) {
        try {
          await putCover(id, meta.coverBlob);
          hasCover = true;
        } catch (error) {
          console.error('Falha ao salvar capa', error);
        }
      }
      const track = store.addTrack({
        id,
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        genre: meta.genre,
        duration: meta.duration,
        fileName: file.name,
        mime: file.type || 'audio/mpeg',
        size: file.size,
        createdAt: Date.now(),
        favorite: false,
        hasCover,
      });
      if (!track) throw new Error('Não foi possível registrar a música');
      imported += 1;
    } catch (error) {
      console.error('Falha ao importar arquivo', file.name, error);
      failed += 1;
    }
  }

  const summary = { imported, duplicates, failed, ignored, total: files.length };
  state.importSummary = summary;
  state.importRunning = false;
  dialog.dataset.busy = '0';
  const title = $('import-title');
  const message = $('import-message');
  const iconEl = $('import-icon');
  iconEl.innerHTML = imported ? icon('check', 28) : icon('info', 28);
  title.textContent = imported ? 'Importação concluída' : 'Nada foi importado';
  const parts = [`${plural(imported, 'música adicionada', 'músicas adicionadas')}`];
  if (duplicates) parts.push(`${duplicates} ${duplicates === 1 ? 'duplicada' : 'duplicadas'}`);
  if (failed) parts.push(`${plural(failed, 'com falha', 'com falha')}`);
  if (ignored) parts.push(`${plural(ignored, 'arquivo ignorado', 'arquivos ignorados')}`);
  message.textContent = `${parts.join(' · ')}.`;
  $('import-progress').hidden = true;
  $('import-current').textContent = '';
  $('import-actions').hidden = false;
}

async function deleteTrackFlow(trackId) {
  const track = store.getTrack(trackId);
  if (!track) return;
  const confirmed = await confirmAction({
    title: 'Excluir música?',
    message: `“${track.title}” será removida da biblioteca, das playlists e das curtidas. Esta ação não pode ser desfeita.`,
    confirmLabel: 'Excluir',
    cancelLabel: 'Cancelar',
    danger: true,
  });
  if (!confirmed) return;
  await store.removeTrack(trackId);
  forgetCover(trackId);
  player.handleTrackDeleted(trackId);
  toast('Música excluída.');
  refreshCurrentView({ preserveScroll: true });
}

function handleToggleFavorite(trackId) {
  if (!store.getTrack(trackId)) return;
  const favorite = store.toggleFavorite(trackId);
  vibrate(8);
  syncFavoriteButtons();
  updateNowFavorite();
  if (state.route.name === 'favorites') {
    refreshCurrentView({ preserveScroll: true });
  }
  toast(favorite ? 'Adicionada às curtidas.' : 'Removida das curtidas.');
}

async function createPlaylistFlow() {
  const name = await askName({
    title: 'Nova playlist',
    hint: 'Dê um nome para organizar suas músicas.',
    placeholder: 'Ex.: Para dirigir, Foco, Festa…',
    confirmLabel: 'Criar playlist',
  });
  if (!name) return;
  const playlist = store.createPlaylist(name);
  if (!playlist) {
    toast('Não foi possível criar a playlist.', { type: 'error' });
    return;
  }
  toast('Playlist criada.');
  navigate(`playlist/${encodeURIComponent(playlist.id)}`);
}

async function createPlaylistWithTrackFlow(trackId) {
  const name = await askName({
    title: 'Nova playlist',
    hint: 'A música será adicionada à nova playlist.',
    placeholder: 'Ex.: Favoritas do mês',
    confirmLabel: 'Criar playlist',
  });
  if (!name) return;
  const playlist = store.createPlaylist(name, [trackId]);
  if (!playlist) {
    toast('Não foi possível criar a playlist.', { type: 'error' });
    return;
  }
  toast('Adicionada à nova playlist.');
  refreshCurrentView({ preserveScroll: true });
}

async function saveQueueFlow(queueIds) {
  const name = await askName({
    title: 'Salvar fila como playlist',
    hint: 'A ordem atual das músicas será mantida.',
    placeholder: 'Ex.: Sessão de agora',
    confirmLabel: 'Salvar playlist',
  });
  if (!name) return;
  const playlist = store.createPlaylist(name, queueIds);
  if (playlist) toast('Fila salva como playlist.');
  else toast('Não foi possível salvar a fila.', { type: 'error' });
}

async function confirmClearHistory() {
  if (!store.getHistory(1).length) {
    toast('O histórico já está vazio.');
    return;
  }
  const confirmed = await confirmAction({
    title: 'Limpar histórico?',
    message: 'A lista de músicas ouvidas recentemente será apagada. Suas músicas e playlists não serão alteradas.',
    confirmLabel: 'Limpar histórico',
    danger: true,
  });
  if (!confirmed) return;
  store.clearHistory();
  toast('Histórico limpo.');
  refreshCurrentView({ preserveScroll: true });
}

async function confirmWipeLibrary() {
  const stats = store.stats();
  if (!stats.total && !store.getPlaylists().length) {
    toast('A biblioteca já está vazia.');
    return;
  }
  const confirmed = await confirmAction({
    title: 'Apagar toda a biblioteca?',
    message: 'Todas as músicas, capas, playlists e o histórico serão apagados deste aparelho. Não há como desfazer.',
    confirmLabel: 'Apagar tudo',
    cancelLabel: 'Cancelar',
    danger: true,
  });
  if (!confirmed) return;
  player.clearAll();
  await store.clearLibrary();
  clearCoverCache();
  state.library = { q: '', genre: '' };
  toast('Biblioteca apagada.');
  refreshCurrentView({ preserveScroll: true });
}

// ---------- Fila e timer ----------

function renderQueueSheet() {
  const list = $('queue-list');
  const count = $('queue-count');
  if (!list) return;
  const ps = player.getState();
  if (count) count.textContent = plural(ps.queue.length, 'música', 'músicas');
  if (!ps.queue.length) {
    list.innerHTML = `<div class="empty">
      <div class="empty-icon">${icon('list', 28)}</div>
      <h2>Fila vazia</h2>
      <p>Escolha uma música na biblioteca ou use “Tocar a seguir” e “Adicionar à fila”.</p>
    </div>`;
    return;
  }
  list.innerHTML = `<div class="queue-list">${ps.queue
    .map((id, index) => {
      const track = store.getTrack(id);
      if (!track) return '';
      const current = id === ps.currentId;
      return `<div class="queue-item ${current ? 'is-current' : ''}" data-queue-row data-queue-index="${index}">
        <button class="queue-jump" type="button" data-action="queue-jump" data-index="${index}" aria-label="Tocar ${esc(track.title)}">
          <span class="queue-index">${current ? icon('play', 12) : index + 1}</span>
          <span class="queue-cover">${coverHtml(track.id, track.hasCover, track.title)}</span>
          <span class="queue-info"><strong>${esc(track.title)}</strong><span>${esc(track.artist || 'Artista desconhecido')}</span></span>
        </button>
        <span class="track-dur">${fmtTime(track.duration)}</span>
        <button class="icon-btn sm" type="button" data-action="queue-remove" data-index="${index}" aria-label="Remover da fila">${icon('x', 16)}</button>
      </div>`;
    })
    .join('')}</div>`;
  hydrateCovers(list);
}

function syncQueueSheetActive() {
  const list = $('queue-list');
  if (!list) return;
  const ps = player.getState();
  list.querySelectorAll('.queue-item').forEach((item) => {
    const index = Number(item.dataset.queueIndex);
    const current = Boolean(ps.queue[index] && ps.queue[index] === ps.currentId);
    item.classList.toggle('is-current', current);
    const indexEl = item.querySelector('.queue-index');
    if (indexEl) indexEl.innerHTML = current ? icon('play', 12) : String(index + 1);
  });
}

function openQueueSheet() {
  if (!player.getState().queue.length) {
    toast('A fila está vazia.');
    return;
  }
  renderQueueSheet();
  const dialog = $('queue-sheet');
  if (!dialog.open) dialog.showModal();
}

function renderSleepSheet() {
  const sleep = player.getState().sleep;
  const remaining = player.sleepRemaining();
  const countdown = remaining !== null ? sleepCountdownText(remaining) : '';
  const options = [
    { key: 'off', label: 'Desligado', active: sleep.mode === 'off', sub: sleep.mode === 'off' ? 'Sem timer' : '' },
    {
      key: '15',
      label: '15 minutos',
      active: sleep.mode === 'minutes' && sleep.minutes === 15,
      sub: sleep.mode === 'minutes' && sleep.minutes === 15 ? countdown : '',
    },
    {
      key: '30',
      label: '30 minutos',
      active: sleep.mode === 'minutes' && sleep.minutes === 30,
      sub: sleep.mode === 'minutes' && sleep.minutes === 30 ? countdown : '',
    },
    {
      key: '60',
      label: '1 hora',
      active: sleep.mode === 'minutes' && sleep.minutes === 60,
      sub: sleep.mode === 'minutes' && sleep.minutes === 60 ? countdown : '',
    },
    { key: 'end', label: 'Fim da faixa atual', active: sleep.mode === 'end', sub: sleep.mode === 'end' ? 'Ativado' : '' },
  ];
  $('sleep-options').innerHTML = options
    .map(
      (option) => `<button class="sleep-option ${option.active ? 'is-active' : ''}" type="button" data-sleep-option="${option.key}">
        ${icon(option.active ? 'check' : 'moon', 18)}
        <span>${option.label}</span>
        ${option.sub ? `<span class="action-sub">${esc(option.sub)}</span>` : ''}
      </button>`
    )
    .join('');
}

function openSleepSheet() {
  renderSleepSheet();
  const dialog = $('sleep-sheet');
  if (!dialog.open) dialog.showModal();
}

// ---------- Edição de metadados ----------

function cleanupEditState() {
  if (state.edit.previewUrl) {
    URL.revokeObjectURL(state.edit.previewUrl);
  }
  state.edit = { trackId: null, coverBlob: null, removeCover: false, previewUrl: null };
}

function renderEditCover() {
  const wrap = $('edit-cover-preview');
  const removeBtn = $('edit-cover-remove');
  if (!wrap || !removeBtn) return;
  const trackId = state.edit.trackId;
  const track = trackId ? store.getTrack(trackId) : null;
  const hasPreview = Boolean(state.edit.previewUrl);
  const hasExisting = Boolean(track?.hasCover) && !state.edit.removeCover && !state.edit.coverBlob;
  wrap.innerHTML = '';
  if (hasPreview) {
    const img = document.createElement('img');
    img.src = state.edit.previewUrl;
    img.alt = 'Prévia da capa';
    wrap.appendChild(img);
  } else if (hasExisting) {
    const img = document.createElement('img');
    img.alt = 'Capa atual';
    img.hidden = true;
    wrap.appendChild(img);
    const currentTrackId = track.id;
    getCoverUrl(currentTrackId).then((url) => {
      if (!url || !wrap.isConnected) return;
      if (state.edit.trackId !== currentTrackId || state.edit.previewUrl || state.edit.removeCover) return;
      img.onload = () => {
        img.hidden = false;
      };
      img.src = url;
    });
  } else {
    const holder = document.createElement('span');
    holder.className = 'edit-cover-ph';
    holder.innerHTML = icon('vinyl', 28);
    wrap.appendChild(holder);
  }
  removeBtn.hidden = !(hasPreview || hasExisting);
}

function openEditDialog(trackId) {
  const track = store.getTrack(trackId);
  if (!track) return;
  cleanupEditState();
  state.edit = { trackId, coverBlob: null, removeCover: false, previewUrl: null };
  $('edit-title').value = track.title || '';
  $('edit-artist').value = track.artist || '';
  $('edit-album').value = track.album || '';
  $('edit-genre').value = track.genre || '';
  $('edit-cover-input').value = '';
  renderEditCover();
  const dialog = $('edit-dialog');
  if (!dialog.open) dialog.showModal();
}

async function handleEditSubmit(event) {
  event.preventDefault();
  const trackId = state.edit.trackId;
  const track = trackId ? store.getTrack(trackId) : null;
  if (!track) {
    $('edit-dialog').close();
    return;
  }
  const title = $('edit-title').value.trim();
  if (!title) {
    toast('Informe um título para a música.', { type: 'error' });
    $('edit-title').focus();
    return;
  }
  const patch = {
    title,
    artist: $('edit-artist').value.trim(),
    album: $('edit-album').value.trim(),
    genre: $('edit-genre').value.trim(),
  };
  try {
    if (state.edit.coverBlob) {
      const normalized = await normalizeCover(state.edit.coverBlob);
      if (!normalized) {
        toast('Não foi possível usar essa imagem como capa.', { type: 'error' });
        return;
      }
      forgetCover(trackId);
      await putCover(trackId, normalized);
      patch.hasCover = true;
    } else if (state.edit.removeCover && track.hasCover) {
      forgetCover(trackId);
      await deleteCover(trackId);
      patch.hasCover = false;
    }
  } catch (error) {
    console.error('Falha ao salvar capa', error);
    toast('Falha ao salvar a capa.', { type: 'error' });
    return;
  }
  store.updateTrack(trackId, patch);
  const dialog = $('edit-dialog');
  cleanupEditState();
  if (dialog.open) dialog.close();
  if (player.getState().currentId === trackId) {
    player.refreshTrackVisuals();
  }
  toast('Música atualizada.');
  if (state.route.name !== 'settings') {
    refreshCurrentView({ preserveScroll: true });
  }
}

// ---------- Instalação PWA e service worker ----------

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  toast('Aplicativo instalado.');
});

async function installApp() {
  if (!deferredPrompt) {
    toast('Se o botão de instalação não aparecer, use o menu do navegador → “Instalar app” ou “Adicionar à tela inicial”.', {
      duration: 4600,
    });
    return;
  }
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  promptEvent.prompt();
  try {
    const choice = await promptEvent.userChoice;
    if (choice?.outcome === 'accepted') toast('Instalando aplicativo…');
    else toast('Instalação cancelada.');
  } catch {
    /* ignora */
  }
  if (state.route.name === 'settings') {
    refreshCurrentView({ preserveScroll: true });
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!location.protocol.startsWith('http')) return;
  if (window.VynlNative?.Capacitor?.isNativePlatform?.()) return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((error) => {
    console.warn('Service worker não registrado:', error);
  });
}

// ---------- Reprodução a partir de listas ----------

function playTrackFromElement(trackId, element) {
  const ps = player.getState();
  if (ps.currentId === trackId) {
    player.toggle();
    return;
  }
  const ids = listIdsFromElement(element);
  if (ids && ids.includes(trackId)) {
    player.playTracks(ids, trackId, false);
    return;
  }
  const fallback = store.queryTracks({}).map((track) => track.id);
  if (fallback.includes(trackId)) player.playTracks(fallback, trackId, false);
  else player.playTrack(trackId);
}

// ---------- Cliques e ações ----------

function handleClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const closer = target.closest('[data-close-dialog]');
  if (closer) {
    closer.closest('dialog')?.close();
    return;
  }

  const dialog = target.closest('dialog');
  if (dialog && target === dialog) {
    if (dialog.id === 'confirm-dialog' || dialog.id === 'name-dialog') return;
    if (dialog.id === 'import-dialog' && dialog.dataset.busy === '1') return;
    dialog.close();
    return;
  }

  const importTrigger = target.closest('[data-open-import]');
  if (importTrigger) {
    if (state.importRunning) {
      toast('Já existe uma importação em andamento.');
      return;
    }
    $('file-input').click();
    return;
  }

  const actionEl = target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.dataset.action;
    const id = actionEl.dataset.id;

    if (action === 'play-track') {
      if (id) playTrackFromElement(id, actionEl);
      return;
    }
    if (action === 'toggle-fav') {
      if (id) handleToggleFavorite(id);
      return;
    }
    if (action === 'track-menu') {
      const row = actionEl.closest('[data-track-row]');
      if (id) {
        openTrackActions(id, {
          playlistId: row?.dataset.playlistId || null,
          listEl: row || actionEl,
        });
      }
      return;
    }

    switch (action) {
      case 'go-back':
        navigate('playlists');
        break;
      case 'play-all': {
        const ids = store.queryTracks({}).map((track) => track.id);
        if (!ids.length) {
          toast('Sua biblioteca está vazia.');
          break;
        }
        player.playTracks(ids, null, false);
        break;
      }
      case 'shuffle-all': {
        const ids = store.queryTracks({}).map((track) => track.id);
        if (!ids.length) {
          toast('Sua biblioteca está vazia.');
          break;
        }
        player.playTracks(ids, null, true);
        toast('Modo aleatório ativado.');
        break;
      }
      case 'play-list': {
        const ids = idsForList(actionEl.dataset.list, actionEl);
        if (!ids.length) {
          toast('Nenhuma música para tocar.');
          break;
        }
        player.playTracks(ids, null, false);
        break;
      }
      case 'shuffle-list': {
        const ids = idsForList(actionEl.dataset.list, actionEl);
        if (!ids.length) {
          toast('Nenhuma música para tocar.');
          break;
        }
        player.playTracks(ids, null, true);
        toast('Modo aleatório ativado.');
        break;
      }
      case 'set-genre': {
        const genre = actionEl.dataset.genre || '';
        state.library.genre = genre;
        document.querySelectorAll('#genre-chips .chip').forEach((chip) => {
          chip.classList.toggle('is-active', (chip.dataset.genre || '') === genre);
        });
        refreshLibrary();
        break;
      }
      case 'genre-from-home':
        state.library = { q: '', genre: actionEl.dataset.genre || '' };
        navigate('library');
        break;
      case 'reset-filters':
        state.library = { q: '', genre: '' };
        renderRoute({ preserveScroll: true });
        break;
      case 'open-sort':
        openSortSheet();
        break;
      case 'toggle-play':
        vibrate(6);
        player.toggle();
        break;
      case 'next-track':
        player.next(false);
        break;
      case 'prev-track':
        player.prev();
        break;
      case 'toggle-shuffle': {
        const on = player.toggleShuffle();
        toast(on ? 'Aleatório ligado.' : 'Aleatório desligado.');
        break;
      }
      case 'cycle-repeat': {
        const mode = player.cycleRepeat();
        toast(
          mode === 'off'
            ? 'Repetição desligada.'
            : mode === 'all'
              ? 'Repetindo a fila.'
              : 'Repetindo uma música.'
        );
        break;
      }
      case 'open-player':
        openPlayer();
        break;
      case 'close-player':
        closePlayer();
        break;
      case 'now-more': {
        const track = player.getCurrentTrack();
        if (track) openTrackActions(track.id, { playlistId: null, listEl: null });
        break;
      }
      case 'now-fav': {
        const track = player.getCurrentTrack();
        if (track) handleToggleFavorite(track.id);
        break;
      }
      case 'now-playlist': {
        const track = player.getCurrentTrack();
        if (track) openPlaylistPicker(track.id);
        else toast('Escolha uma música primeiro.');
        break;
      }
      case 'now-edit': {
        const track = player.getCurrentTrack();
        if (track) openEditDialog(track.id);
        break;
      }
      case 'open-queue':
        openQueueSheet();
        break;
      case 'open-sleep':
        openSleepSheet();
        break;
      case 'new-playlist':
        createPlaylistFlow();
        break;
      case 'playlist-play': {
        const playlist = store.getPlaylist(id);
        const ids = playlist ? playlist.trackIds.filter((trackId) => store.getTrack(trackId)) : [];
        if (!ids.length) {
          toast('Playlist vazia. Adicione músicas primeiro.');
          break;
        }
        player.playTracks(ids, null, false);
        break;
      }
      case 'playlist-shuffle': {
        const playlist = store.getPlaylist(id);
        const ids = playlist ? playlist.trackIds.filter((trackId) => store.getTrack(trackId)) : [];
        if (!ids.length) {
          toast('Playlist vazia. Adicione músicas primeiro.');
          break;
        }
        player.playTracks(ids, null, true);
        toast('Modo aleatório ativado.');
        break;
      }
      case 'playlist-menu':
        if (id) openPlaylistMenu(id);
        break;
      case 'select-theme':
        if (actionEl.dataset.themeKey) selectTheme(actionEl.dataset.themeKey);
        break;
      case 'pick-bg-image': {
        const input = $('bg-image-input');
        if (input) {
          input.value = '';
          input.click();
        }
        break;
      }
      case 'remove-bg-image':
        removeBackgroundImage();
        break;
      case 'clear-history':
        confirmClearHistory();
        break;
      case 'wipe-library':
        confirmWipeLibrary();
        break;
      case 'install-app':
        installApp();
        break;
      case 'queue-jump':
        player.startIndex(Number(actionEl.dataset.index));
        break;
      case 'queue-remove':
        player.removeFromQueue(Number(actionEl.dataset.index));
        break;
      case 'save-queue': {
        const ids = [...player.getState().queue];
        if (!ids.length) {
          toast('A fila está vazia.');
          break;
        }
        $('queue-sheet').close();
        saveQueueFlow(ids);
        break;
      }
      case 'clear-queue': {
        const ps = player.getState();
        if (ps.queue.length <= (ps.currentId ? 1 : 0)) {
          toast('A fila só tem a música atual.');
          break;
        }
        player.clearQueue();
        toast('Fila limpa.');
        renderQueueSheet();
        break;
      }
      default:
        break;
    }
    return;
  }

  const row = target.closest('.track-row');
  if (row && !target.closest('button')) {
    const trackId = row.dataset.trackId;
    if (trackId) playTrackFromElement(trackId, row);
  }
}

function handleInput(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === 'library-search') {
    state.library.q = target.value;
    refreshLibrary();
  } else if (target.id === 'settings-volume') {
    const value = Number(target.value);
    player.setVolume(value);
    target.style.setProperty('--fill', `${Math.round(value * 100)}%`);
  }
}

function handleChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (target.id === 'settings-radio') {
    const checked = Boolean(target.checked);
    store.updateSettings({ autoRadio: checked });
    vibrate(8);
    toast(checked ? 'Rádio automática ligada.' : 'Rádio automática desligada.');
  } else if (target.id === 'bg-image-input') {
    const file = target.files?.[0];
    target.value = '';
    if (file) pickBackgroundImage(file);
  } else if (target.id === 'edit-cover-input') {
    const file = target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Escolha um arquivo de imagem.', { type: 'error' });
      target.value = '';
      return;
    }
    if (state.edit.previewUrl) URL.revokeObjectURL(state.edit.previewUrl);
    state.edit.coverBlob = file;
    state.edit.removeCover = false;
    state.edit.previewUrl = URL.createObjectURL(file);
    renderEditCover();
  }
}

function handleDialogsClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const pickPlaylist = target.closest('[data-pick-playlist]');
  if (pickPlaylist) {
    const playlistId = pickPlaylist.dataset.pickPlaylist;
    const ok = store.addToPlaylist(playlistId, state.pendingTrackId);
    $('playlist-pick-sheet').close();
    toast(ok ? 'Adicionada à playlist.' : 'Essa música já está na playlist.');
    if (state.route.name === 'playlist' || state.route.name === 'playlists') {
      refreshCurrentView({ preserveScroll: true });
    }
    return;
  }
  if (target.closest('[data-pick-new]')) {
    const trackId = state.pendingTrackId;
    $('playlist-pick-sheet').close();
    if (trackId) createPlaylistWithTrackFlow(trackId);
    return;
  }

  const sheetAction = target.closest('[data-sheet-action]');
  if (sheetAction) {
    const action = state.actions.get(sheetAction.dataset.sheetAction);
    $('action-sheet').close();
    if (action?.run) {
      Promise.resolve(action.run()).catch((error) => console.error(error));
    }
    return;
  }

  const sleepOption = target.closest('[data-sleep-option]');
  if (sleepOption) {
    const key = sleepOption.dataset.sleepOption;
    if (key === 'off') {
      player.clearSleepTimer();
      toast('Timer de sono desligado.');
    } else if (key === 'end') {
      player.setSleepEndOfTrack();
      toast('A música pausa no fim da faixa atual.');
    } else {
      const minutes = Number(key);
      player.setSleepMinutes(minutes);
      toast(`Timer de sono para ${minutes === 60 ? '1 hora' : `${minutes} minutos`}.`);
    }
    $('sleep-sheet').close();
  }
}

function bindEvents() {
  document.addEventListener('click', handleClick);
  document.addEventListener('input', handleInput);
  document.addEventListener('change', handleChange);

  $('dialogs-root').addEventListener('click', handleDialogsClick);

  $('file-input').addEventListener('change', (event) => {
    const input = event.target;
    const files = Array.from(input.files || []);
    input.value = '';
    if (files.length) importFiles(files);
  });

  $('now-seek').addEventListener('pointerdown', () => {
    state.isSeeking = true;
  });
  $('now-seek').addEventListener('input', () => {
    state.isSeeking = true;
    updateProgressUI();
  });
  $('now-seek').addEventListener('change', commitSeek);
  $('now-seek').addEventListener('keyup', commitSeek);
  window.addEventListener('pointerup', commitSeek);
  window.addEventListener('pointercancel', commitSeek);

  $('edit-cover-pick').addEventListener('click', () => {
    $('edit-cover-input').click();
  });
  $('edit-cover-remove').addEventListener('click', () => {
    if (state.edit.previewUrl) {
      URL.revokeObjectURL(state.edit.previewUrl);
      state.edit.previewUrl = null;
    }
    state.edit.coverBlob = null;
    state.edit.removeCover = true;
    $('edit-cover-input').value = '';
    renderEditCover();
  });
  $('edit-form').addEventListener('submit', handleEditSubmit);
  $('edit-dialog').addEventListener('close', cleanupEditState);

  $('import-dialog').addEventListener('cancel', (event) => {
    if ($('import-dialog').dataset.busy === '1') event.preventDefault();
  });
  $('import-dialog').addEventListener('close', () => {
    const summary = state.importSummary;
    state.importSummary = null;
    state.importRunning = false;
    if (summary) {
      if (summary.imported) {
        toast(`${plural(summary.imported, 'música adicionada', 'músicas adicionadas')}.`);
      } else if (summary.failed) {
        toast('Não foi possível importar os arquivos.', { type: 'error' });
      }
      refreshCurrentView({ preserveScroll: true });
    }
  });

  const nav = $('bottom-nav');
  nav.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[data-nav]') : null;
    if (!link) return;
    if (link.dataset.nav === state.route.name) {
      event.preventDefault();
      $('view').scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  window.addEventListener('hashchange', () => {
    renderRoute();
  });
  window.addEventListener('popstate', () => {
    if (state.playerOpen) closePlayer(true);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.playerOpen && !document.querySelector('dialog[open]')) {
      closePlayer();
    }
  });

  const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
  window.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    document.body.classList.add('is-dragging');
  });
  window.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });
  window.addEventListener('dragleave', (event) => {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) document.body.classList.remove('is-dragging');
  });
  window.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('is-dragging');
    const files = event.dataTransfer?.files;
    if (files && files.length) importFiles(files);
  });
}

// ---------- Eventos do player ----------

function subscribePlayer() {
  player.on('state', () => {
    const ps = player.getState();
    if (ps.currentId !== lastUiTrackId) {
      lastUiTrackId = ps.currentId;
      nowCoverKey = '';
      miniTrackId = null;
      renderMiniPlayer(true);
      updateNowPlayingUI();
    } else {
      renderMiniPlayer();
      updateNowControls();
    }
    syncTrackRows();
    syncQueueSheetActive();
    syncSettingsControls();
  });

  player.on('track', () => {
    const track = player.getCurrentTrack();
    lastUiTrackId = track?.id || null;
    nowCoverKey = '';
    miniTrackId = null;
    renderMiniPlayer(true);
    updateNowPlayingUI();
    syncTrackRows();
    syncFavoriteButtons();
  });

  player.on('time', () => {
    updateProgressUI();
  });

  player.on('queue', () => {
    if ($('queue-sheet')?.open) renderQueueSheet();
  });

  player.on('sleep', (detail) => {
    if (detail?.ended) toast('Timer de sono concluído.');
    updateSleepLabel();
    if ($('sleep-sheet')?.open) renderSleepSheet();
  });

  player.on('error', (detail) => {
    toast(detail?.message || 'Erro na reprodução.', { type: 'error' });
  });
}

function handleNativeBack() {
  const openDialogs = Array.from(document.querySelectorAll('dialog[open]'));
  if (openDialogs.length) {
    const top = openDialogs[openDialogs.length - 1];
    if (top.id === 'import-dialog' && top.dataset.busy === '1') return;
    top.close();
    return;
  }
  if (state.playerOpen) {
    closePlayer();
    return;
  }
  if (state.route.name === 'playlist') {
    navigate('playlists', { replace: true });
    return;
  }
  if (state.route.name !== 'home') {
    navigate('home', { replace: true });
    return;
  }
  window.VynlNative?.App?.exitApp?.();
}

function bindNativeBackButton() {
  const Native = window.VynlNative;
  if (!Native?.Capacitor?.isNativePlatform?.() || !Native.App?.addListener) return;
  try {
    Native.App.addListener('backButton', handleNativeBack)?.catch?.(() => {});
  } catch {
    /* ignora */
  }
}

// ---------- Inicialização ----------

async function init() {
  store.initStore();
  const appliedTheme = applyTheme(store.getSettings().theme);
  if (appliedTheme.key !== store.getSettings().theme) {
    store.updateSettings({ theme: appliedTheme.key });
  }
  mountDialogs();
  mountNav();
  mountMiniPlayer();
  mountPlayerSheet();
  bindEvents();
  bindNativeBackButton();
  subscribePlayer();
  renderRoute();
  updateNowPlayingUI();
  restoreBackgroundImage();
  try {
    await player.restore();
  } catch (error) {
    console.error('Falha ao restaurar player', error);
  }
  renderMiniPlayer(true);
  updateNowPlayingUI();
  renderRoute({ preserveScroll: true });
  if (document.readyState === 'complete') registerServiceWorker();
  else window.addEventListener('load', registerServiceWorker, { once: true });
}

init();
