(() => {
  'use strict';

  const VIDEO_RE = /^[A-Za-z0-9_-]{11}$/;
  const STORAGE_KEY = 'ytmPlayerV1';
  const RECENT_KEY = 'ytmRecentSearches';
  const YT_SCRIPT = 'https://www.youtube.com/iframe_api';

  const $ = (id) => document.getElementById(id);

  const fmtTime = (value) => {
    const total = Math.max(0, Math.floor(Number(value) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const thumbUrl = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;
  const fallbackThumbUrl = (id) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;

  let ytData = { playlists: [], likedIds: [], likedCount: 0 };
  const liked = new Set();

  const state = {
    queue: [],
    current: null,
    position: 0,
    shuffle: false,
    repeat: 'off',
    radio: true,
    volume: 80,
    muted: false,
  };

  let player = null;
  let playerReady = false;
  let playerState = -1;
  let loadedId = null;
  let wantPlay = false;
  let ytLoading = null;
  let pendingWatchId = null;
  let pendingAddTrack = null;
  let radioBusy = false;
  const radioTried = new Set();
  const likeBusy = new Set();
  let seeking = false;
  let navController = null;
  let navSeq = 0;
  let videoOpen = false;
  let toastTimer = 0;
  let saveTimer = 0;
  let lastPositionSave = 0;

  const normalizeTrack = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id ?? raw.video_id ?? '').trim();
    if (!VIDEO_RE.test(id)) return null;
    return {
      id,
      title: String(raw.title ?? '').trim() || 'Sem título',
      artist: String(raw.artist ?? '').trim(),
      duration: Math.max(0, Math.floor(Number(raw.duration) || 0)),
      views: Math.max(0, Math.floor(Number(raw.views) || 0)),
      thumbnail: thumbUrl(id),
    };
  };

  const trackFromElement = (el) => {
    if (!el || !el.dataset) return null;
    return normalizeTrack({
      id: el.dataset.videoId,
      title: el.dataset.title,
      artist: el.dataset.artist,
      duration: el.dataset.duration,
      thumbnail: el.dataset.thumbnail,
    });
  };

  const currentTrack = () => state.queue.find((track) => track.id === state.current) || null;
  const currentIndex = () => state.queue.findIndex((track) => track.id === state.current);

  const toast = (message) => {
    const el = $('ytm-toast');
    if (!el) return;
    el.textContent = String(message);
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 3000);
  };

  const loadInitialData = () => {
    const node = $('ytm-data');
    if (node) {
      try {
        const parsed = JSON.parse(node.textContent || '{}');
        if (parsed && typeof parsed === 'object') {
          ytData = {
            playlists: Array.isArray(parsed.playlists)
              ? parsed.playlists
                  .map((pl) => ({ id: Number(pl.id), name: String(pl.name ?? '') }))
                  .filter((pl) => Number.isInteger(pl.id) && pl.id > 0)
              : [],
            likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds.map(String) : [],
            likedCount: Number(parsed.likedCount) || 0,
          };
        }
      } catch {}
    }
    ytData.likedIds.forEach((id) => {
      if (VIDEO_RE.test(id)) liked.add(id);
    });
    ytData.likedCount = liked.size;
  };

  const loadState = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return;
      const seen = new Set();
      const queue = [];
      if (Array.isArray(raw.queue)) {
        raw.queue.slice(0, 500).forEach((item) => {
          const track = normalizeTrack(item);
          if (track && !seen.has(track.id)) {
            seen.add(track.id);
            queue.push(track);
          }
        });
      }
      state.queue = queue;
      const savedCurrent = typeof raw.current === 'string' ? raw.current : '';
      state.current = seen.has(savedCurrent) ? savedCurrent : (queue[0]?.id ?? null);
      state.position = Math.max(0, Number(raw.position) || 0);
      state.shuffle = Boolean(raw.shuffle);
      state.repeat = ['off', 'all', 'one'].includes(raw.repeat) ? raw.repeat : 'off';
      state.radio = raw.radio !== false;
      const volume = Number(raw.volume);
      state.volume = Number.isFinite(volume) ? Math.max(0, Math.min(100, Math.round(volume))) : 80;
      state.muted = Boolean(raw.muted);
    } catch {}
  };

  const saveState = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        queue: state.queue,
        current: state.current,
        position: state.position,
        shuffle: state.shuffle,
        repeat: state.repeat,
        radio: state.radio,
        volume: state.volume,
        muted: state.muted,
      }));
    } catch {}
  };

  const scheduleSave = () => {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      saveState();
    }, 250);
  };

  const getRecentSearches = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(raw) ? raw.map(String).filter(Boolean).slice(0, 8) : [];
    } catch {
      return [];
    }
  };

  const addRecentSearch = (term) => {
    const clean = String(term ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (!clean) return;
    const list = getRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase());
    list.unshift(clean);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
    } catch {}
  };

  const renderRecentSearches = () => {
    const containers = document.querySelectorAll('[data-ytm-recent-searches]');
    const list = getRecentSearches();
    containers.forEach((box) => {
      box.innerHTML = '';
      box.hidden = list.length === 0;
      if (!list.length) return;
      const label = document.createElement('span');
      label.className = 'ytm-recent-label';
      label.textContent = 'Buscas recentes';
      box.append(label);
      list.forEach((term) => {
        const a = document.createElement('a');
        a.className = 'chip';
        a.href = `/ytmusic/search?q=${encodeURIComponent(term)}`;
        a.textContent = term;
        box.append(a);
      });
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'chip-clear';
      clear.dataset.ytmRecentClear = '';
      clear.textContent = 'Limpar';
      box.append(clear);
    });
  };

  const listIcon = (size = 15) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'icon icon-list');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    [
      'M8 6h13',
      'M8 12h13',
      'M8 18h13',
      'M3.5 6h.01',
      'M3.5 12h.01',
      'M3.5 18h.01',
    ].forEach((d, index) => {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      if (index >= 3) path.setAttribute('stroke-width', '2.6');
      svg.append(path);
    });
    return svg;
  };

  const renderSidebarPlaylists = () => {
    const ul = $('ytm-side-playlists');
    if (!ul) return;
    ul.innerHTML = '';
    if (!ytData.playlists.length) {
      const li = document.createElement('li');
      li.className = 'ytm-side-empty';
      li.textContent = 'Nenhuma playlist ainda';
      ul.append(li);
      return;
    }
    ytData.playlists.forEach((pl) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `/ytmusic/p/${pl.id}`;
      a.dataset.ytmNav = '';
      if (location.pathname === `/ytmusic/p/${pl.id}`) a.classList.add('is-active');
      const span = document.createElement('span');
      span.textContent = pl.name;
      a.append(listIcon(15), span);
      li.append(a);
      ul.append(li);
    });
  };

  const renderDialogPlaylists = () => {
    const box = $('ytm-dialog-playlists');
    if (!box) return;
    box.innerHTML = '';
    if (!ytData.playlists.length) {
      const p = document.createElement('p');
      p.className = 'ytm-dialog-empty';
      p.textContent = 'Nenhuma playlist ainda. Crie uma abaixo.';
      box.append(p);
      return;
    }
    ytData.playlists.forEach((pl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ytm-dialog-pl';
      btn.dataset.ytmDialogPlaylist = String(pl.id);
      const name = document.createElement('span');
      name.textContent = pl.name;
      const action = document.createElement('small');
      action.textContent = 'Adicionar';
      btn.append(name, action);
      box.append(btn);
    });
  };

  const addPlaylistLocal = (pl) => {
    const id = Number(pl.id);
    if (!Number.isInteger(id) || id <= 0) return;
    const name = String(pl.name ?? '').trim() || 'Nova playlist';
    ytData.playlists = ytData.playlists.filter((item) => item.id !== id);
    ytData.playlists.unshift({ id, name });
    renderSidebarPlaylists();
    renderDialogPlaylists();
  };

  const updatePlaylistCount = (playlistId, count) => {
    const page = document.querySelector('[data-ytm-playlist-page]');
    if (!page || Number(page.dataset.playlistId) !== Number(playlistId)) return;
    const el = page.querySelector('[data-ytm-pl-count]');
    if (!el) return;
    const total = Math.max(0, Number(count) || 0);
    el.textContent = `${total} ${total === 1 ? 'faixa' : 'faixas'}`;
  };

  const updateLikeCountBadge = () => {
    const count = liked.size;
    ytData.likedCount = count;
    ytData.likedIds = Array.from(liked);
    const navLink = document.querySelector('.ytm-nav a[href="/ytmusic/likes"]');
    if (!navLink) return;
    let badge = navLink.querySelector('.ytm-nav-count');
    if (count <= 0) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'ytm-nav-count';
      navLink.append(badge);
    }
    badge.textContent = String(count);
  };

  const setLikeButtonState = (button, isLiked) => {
    if (!button) return;
    button.classList.toggle('is-fav', isLiked);
    button.setAttribute('aria-label', isLiked ? 'Remover das curtidas' : 'Curtir');
    button.title = isLiked ? 'Remover das curtidas' : 'Curtir';
  };

  const updateCurrentLikeUI = () => {
    const button = $('ytm-like-current');
    if (!button) return;
    const track = currentTrack();
    if (!track) {
      button.hidden = true;
      return;
    }
    button.hidden = false;
    setLikeButtonState(button, liked.has(track.id));
  };

  const syncAllLikedDOM = () => {
    document.querySelectorAll('.ytm-track[data-ytm-track]').forEach((row) => {
      const isLiked = liked.has(row.dataset.videoId);
      row.dataset.liked = isLiked ? '1' : '0';
      setLikeButtonState(row.querySelector('[data-ytm-like]'), isLiked);
    });
    document.querySelectorAll('[data-ytm-watch-main]').forEach((hero) => {
      const isLiked = liked.has(hero.dataset.videoId);
      hero.dataset.liked = isLiked ? '1' : '0';
      setLikeButtonState(hero.querySelector('[data-ytm-like]'), isLiked);
    });
    updateCurrentLikeUI();
    updateLikeCountBadge();
  };

  const applyLiked = (videoId, isLiked) => {
    if (isLiked) liked.add(videoId);
    else liked.delete(videoId);
    syncAllLikedDOM();
  };

  const renderQueue = () => {
    const list = $('ytm-queue-list');
    const count = $('ytm-queue-count');
    if (count) {
      count.textContent = state.queue.length
        ? `${state.queue.length} ${state.queue.length === 1 ? 'faixa' : 'faixas'}`
        : '';
    }
    if (!list) return;
    list.innerHTML = '';
    if (!state.queue.length) {
      const empty = document.createElement('li');
      empty.className = 'ytm-queue-empty';
      empty.textContent = 'A fila está vazia. Toque em uma música ou playlist para começar.';
      list.append(empty);
      return;
    }
    state.queue.forEach((track, index) => {
      const li = document.createElement('li');
      li.className = `ytm-queue-item${track.id === state.current ? ' is-active' : ''}`;
      li.dataset.videoId = track.id;
      li.dataset.queueIndex = String(index);

      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'ytm-queue-pick';
      pick.dataset.ytmQueuePick = '';
      pick.dataset.index = String(index);
      pick.setAttribute('aria-label', `Tocar ${track.title}`);

      const img = document.createElement('img');
      img.src = thumbUrl(track.id);
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => {
        img.onerror = null;
        img.src = fallbackThumbUrl(track.id);
      };
      pick.append(img);

      const text = document.createElement('span');
      text.className = 'ytm-q-text';
      const title = document.createElement('span');
      title.className = 'ytm-q-title';
      title.textContent = track.title;
      const artist = document.createElement('span');
      artist.className = 'ytm-q-artist';
      artist.textContent = track.artist || 'Artista desconhecido';
      text.append(title, artist);
      pick.append(text);

      const duration = document.createElement('span');
      duration.className = 'ytm-q-dur';
      duration.textContent = fmtTime(track.duration);
      pick.append(duration);
      li.append(pick);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-btn ytm-queue-remove';
      remove.dataset.ytmQueueRemove = '';
      remove.dataset.index = String(index);
      remove.setAttribute('aria-label', `Remover ${track.title} da fila`);
      remove.title = 'Remover da fila';
      remove.innerHTML = '<svg class="icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
      li.append(remove);
      list.append(li);
    });
  };

  const syncActiveUI = (playingOverride = null) => {
    const playing = playingOverride === null
      ? Boolean(playerReady && loadedId === state.current && playerState === 1)
      : Boolean(playingOverride);
    document.querySelectorAll('.ytm-track[data-ytm-track]').forEach((row) => {
      const active = Boolean(state.current && row.dataset.videoId === state.current);
      row.classList.toggle('is-active', active);
      row.classList.toggle('is-playing', active && playing);
    });
    document.querySelectorAll('.ytm-queue-item').forEach((item) => {
      item.classList.toggle('is-active', Boolean(state.current && item.dataset.videoId === state.current));
    });
  };

  const setPlayUI = (playing) => {
    const button = $('ytm-play');
    if (button) {
      button.classList.toggle('is-playing', Boolean(playing));
      button.setAttribute('aria-label', playing ? 'Pausar' : 'Tocar');
      button.title = playing ? 'Pausar' : 'Tocar';
    }
    syncActiveUI(Boolean(playing));
  };

  const updateControlsUI = () => {
    const shuffle = $('ytm-shuffle');
    if (shuffle) {
      shuffle.classList.toggle('is-on', state.shuffle);
      shuffle.setAttribute('aria-pressed', state.shuffle ? 'true' : 'false');
      shuffle.title = state.shuffle ? 'Aleatório: ligado' : 'Aleatório: desligado';
    }
    const repeat = $('ytm-repeat');
    if (repeat) {
      const labels = { off: 'desligado', all: 'todas', one: 'uma' };
      repeat.classList.toggle('is-on', state.repeat !== 'off');
      repeat.setAttribute('aria-label', `Repetir: ${labels[state.repeat]}`);
      repeat.title = `Repetir: ${labels[state.repeat]}`;
      const badge = repeat.querySelector('.mode-badge');
      if (badge) badge.hidden = state.repeat !== 'one';
    }
    const mute = $('ytm-mute');
    if (mute) {
      mute.classList.toggle('is-muted', state.muted);
      mute.setAttribute('aria-label', state.muted ? 'Ativar som' : 'Silenciar');
      mute.title = state.muted ? 'Ativar som' : 'Silenciar';
    }
    const volume = $('ytm-volume');
    if (volume && Number(volume.value) !== state.volume) volume.value = String(state.volume);
    const radio = $('ytm-radio-toggle');
    if (radio) radio.checked = state.radio;
  };

  const updateNowPlayingUI = () => {
    const track = currentTrack();
    const title = $('ytm-now-title');
    const artist = $('ytm-now-artist');
    const cover = $('ytm-now-cover');
    const placeholder = $('ytm-now-cover-ph');
    const like = $('ytm-like-current');
    const add = $('ytm-add-current');
    const dockTitle = $('ytm-dock-title');

    if (!track) {
      if (title) title.textContent = 'Nada tocando';
      if (artist) artist.textContent = 'Escolha uma música para ouvir';
      if (cover) {
        cover.hidden = true;
        cover.removeAttribute('src');
      }
      if (placeholder) placeholder.hidden = false;
      if (like) like.hidden = true;
      if (add) add.hidden = true;
      if (dockTitle) dockTitle.textContent = 'Vídeo';
      return;
    }

    if (title) title.textContent = track.title;
    if (artist) artist.textContent = track.artist || 'Artista desconhecido';
    if (placeholder) placeholder.hidden = false;
    if (cover) {
      cover.hidden = true;
      cover.onload = () => {
        cover.hidden = false;
        if (placeholder) placeholder.hidden = true;
      };
      cover.onerror = () => {
        cover.hidden = true;
        if (placeholder) placeholder.hidden = false;
      };
      cover.src = thumbUrl(track.id);
    }
    if (add) add.hidden = false;
    if (dockTitle) dockTitle.textContent = track.title;
    updateCurrentLikeUI();
  };

  const effectiveDuration = () => {
    if (playerReady && loadedId === state.current) {
      try {
        const duration = player.getDuration();
        if (Number.isFinite(duration) && duration > 0) return duration;
      } catch {}
    }
    const track = currentTrack();
    return track ? track.duration : 0;
  };

  const updateProgressUI = (current, duration) => {
    const currentEl = $('ytm-current-time');
    const durationEl = $('ytm-duration');
    const range = $('ytm-progress');
    const cur = Math.max(0, Number(current) || 0);
    const dur = Math.max(0, Number(duration) || 0);
    if (currentEl) currentEl.textContent = fmtTime(cur);
    if (durationEl) durationEl.textContent = fmtTime(dur);
    if (range && !seeking) {
      range.value = dur > 0 ? String(Math.min(100, (cur / dur) * 100)) : '0';
    }
  };

  const mediaSession = () => ('mediaSession' in navigator ? navigator.mediaSession : null);

  const updateMediaMetadata = () => {
    const ms = mediaSession();
    if (!ms) return;
    const track = currentTrack();
    if (!track) {
      try {
        ms.metadata = null;
        ms.playbackState = 'none';
      } catch {}
      return;
    }
    try {
      ms.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist || 'Artista desconhecido',
        album: 'YouTube Music',
        artwork: [
          { src: thumbUrl(track.id), sizes: '320x180', type: 'image/jpeg' },
          { src: fallbackThumbUrl(track.id), sizes: '480x360', type: 'image/jpeg' },
        ],
      });
    } catch {}
  };

  const updateMediaPlayback = (value) => {
    const ms = mediaSession();
    if (!ms) return;
    try {
      ms.playbackState = value;
    } catch {}
  };

  const updateMediaPosition = (current, duration) => {
    const ms = mediaSession();
    if (!ms || typeof ms.setPositionState !== 'function') return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      ms.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.max(0, Math.min(duration, Number(current) || 0)),
      });
    } catch {}
  };

  const applyVolume = () => {
    if (playerReady && player) {
      try {
        player.setVolume(state.volume);
        if (state.muted || state.volume === 0) player.mute();
        else player.unMute();
      } catch {}
    }
    const mute = $('ytm-mute');
    if (mute) {
      mute.classList.toggle('is-muted', state.muted);
      mute.setAttribute('aria-label', state.muted ? 'Ativar som' : 'Silenciar');
      mute.title = state.muted ? 'Ativar som' : 'Silenciar';
    }
    const volume = $('ytm-volume');
    if (volume && Number(volume.value) !== state.volume) volume.value = String(state.volume);
  };

  const syncPositionFromPlayer = () => {
    if (!playerReady || loadedId !== state.current) return;
    try {
      const time = player.getCurrentTime();
      if (Number.isFinite(time)) state.position = Math.max(0, time);
    } catch {}
  };

  const syncPlayerIfNeeded = () => {
    if (!playerReady || !player || !state.current || !wantPlay) return;
    const track = currentTrack();
    let start = Math.max(0, Number(state.position) || 0);
    if (track && track.duration > 0) start = Math.min(start, Math.max(0, track.duration - 1));
    if (loadedId !== state.current) {
      loadedId = state.current;
      state.position = start;
      try {
        player.loadVideoById({ videoId: state.current, startSeconds: start });
      } catch {
        loadedId = null;
      }
      return;
    }
    try {
      if (player.getPlayerState() !== 1) player.playVideo();
    } catch {}
  };

  const handlePlayerReady = () => {
    playerReady = true;
    applyVolume();
    syncPlayerIfNeeded();
  };

  const finishQueue = () => {
    wantPlay = false;
    state.position = 0;
    loadedId = null;
    setPlayUI(false);
    updateProgressUI(0, effectiveDuration() || (currentTrack()?.duration ?? 0));
    updateMediaPlayback('paused');
    saveState();
  };

  const randomOtherIndex = () => {
    const total = state.queue.length;
    if (total === 0) return -1;
    if (total === 1) return 0;
    const origin = currentIndex();
    let candidate = origin;
    let guard = 0;
    while (candidate === origin && guard < 30) {
      candidate = Math.floor(Math.random() * total);
      guard++;
    }
    return candidate;
  };

  const handleTrackEnded = async () => {
    const endedId = state.current;
    if (!endedId) return;
    if (state.repeat === 'one') {
      state.position = 0;
      loadedId = null;
      wantPlay = true;
      setPlayUI(true);
      syncPlayerIfNeeded();
      updateProgressUI(0, effectiveDuration() || (currentTrack()?.duration ?? 0));
      return;
    }
    const total = state.queue.length;
    if (total > 0) {
      if (state.shuffle && total > 1) {
        startTrackAt(randomOtherIndex());
        return;
      }
      const index = currentIndex();
      if (index >= 0 && index < total - 1) {
        startTrackAt(index + 1);
        return;
      }
      if (state.repeat === 'all') {
        startTrackAt(0);
        return;
      }
    }
    if (state.radio) {
      const additions = await extendRadio(endedId, false);
      if (state.current !== endedId) return;
      if (additions.length) {
        const index = state.queue.findIndex((track) => track.id === additions[0].id);
        if (index >= 0) {
          startTrackAt(index);
          return;
        }
      }
    }
    if (state.current === endedId) finishQueue();
  };

  const handlePlayerStateChange = (event) => {
    playerState = typeof event.data === 'number' ? event.data : -1;
    if (playerState === 1) {
      wantPlay = true;
      setPlayUI(true);
      updateMediaPlayback('playing');
      scheduleSave();
    } else if (playerState === 2) {
      wantPlay = false;
      syncPositionFromPlayer();
      setPlayUI(false);
      updateMediaPlayback('paused');
      saveState();
    } else if (playerState === 0) {
      wantPlay = false;
      setPlayUI(false);
      updateMediaPlayback('paused');
      handleTrackEnded();
    } else if (playerState === 3) {
      setPlayUI(wantPlay);
    }
  };

  const handlePlayerError = () => {
    wantPlay = false;
    loadedId = null;
    setPlayUI(false);
    updateMediaPlayback('paused');
    toast('Não foi possível reproduzir este vídeo.');
    scheduleSave();
  };

  const createPlayer = () => {
    if (player) return;
    const mount = $('ytm-yt-player');
    if (!mount || !(window.YT && typeof window.YT.Player === 'function')) return;
    try {
      player = new window.YT.Player('ytm-yt-player', {
        width: '100%',
        height: '100%',
        playerVars: {
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
          fs: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: handlePlayerReady,
          onStateChange: handlePlayerStateChange,
          onError: handlePlayerError,
        },
      });
    } catch {
      player = null;
      toast('Não foi possível iniciar o player do YouTube.');
    }
  };

  const ensurePlayer = () => {
    if (player) return;
    if (window.YT && typeof window.YT.Player === 'function') {
      createPlayer();
      return;
    }
    if (ytLoading) return;
    ytLoading = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (typeof previous === 'function') {
          try {
            previous();
          } catch {}
        }
        resolve();
      };
      const script = document.createElement('script');
      script.src = YT_SCRIPT;
      script.async = true;
      script.onerror = () => reject(new Error('Falha ao carregar a API do YouTube.'));
      document.head.append(script);
    });
    ytLoading
      .then(() => {
        ytLoading = null;
        createPlayer();
      })
      .catch(() => {
        ytLoading = null;
        toast('Não foi possível carregar o player do YouTube. Verifique a conexão.');
      });
  };

  const commandPlay = () => {
    if (!state.current) {
      if (state.queue.length) startTrackAt(0);
      return;
    }
    wantPlay = true;
    setPlayUI(true);
    ensurePlayer();
    syncPlayerIfNeeded();
    scheduleSave();
  };

  const commandPause = () => {
    wantPlay = false;
    if (playerReady && loadedId === state.current) {
      syncPositionFromPlayer();
      try {
        player.pauseVideo();
      } catch {}
    }
    setPlayUI(false);
    updateMediaPlayback('paused');
    saveState();
  };

  const togglePlay = () => {
    if (!state.current) {
      if (state.queue.length) startTrackAt(0);
      return;
    }
    if (playerReady && loadedId === state.current) {
      try {
        const status = player.getPlayerState();
        if (status === 1 || status === 3) commandPause();
        else commandPlay();
        return;
      } catch {}
    }
    if (wantPlay) commandPause();
    else commandPlay();
  };

  const seekTo = (seconds) => {
    const track = currentTrack();
    const duration = effectiveDuration() || (track ? track.duration : 0);
    let target = Math.max(0, Number(seconds) || 0);
    if (duration > 0) target = Math.min(target, Math.max(0, duration - 0.5));
    state.position = target;
    if (playerReady && loadedId === state.current) {
      try {
        player.seekTo(target, true);
      } catch {}
    }
    updateProgressUI(target, duration);
    scheduleSave();
  };

  const seekBy = (delta) => {
    let position = state.position;
    if (playerReady && loadedId === state.current) {
      try {
        const current = player.getCurrentTime();
        if (Number.isFinite(current)) position = current;
      } catch {}
    }
    seekTo(position + Number(delta || 0));
  };

  const startTrackAt = (index) => {
    const track = state.queue[index];
    if (!track) return;
    state.current = track.id;
    state.position = 0;
    loadedId = null;
    wantPlay = true;
    updateNowPlayingUI();
    updateProgressUI(0, track.duration);
    updateMediaMetadata();
    setPlayUI(true);
    renderQueue();
    ensurePlayer();
    syncPlayerIfNeeded();
    saveState();
    fetch('/ytmusic/api/played', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(track),
      keepalive: true,
    }).catch(() => {});
    if (state.radio && index === state.queue.length - 1) {
      extendRadio(track.id, false);
    }
  };

  const shuffleTracks = (tracks) => {
    const copy = tracks.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const dedupeTracks = (rawTracks) => {
    const seen = new Set();
    const result = [];
    rawTracks.forEach((raw) => {
      const track = normalizeTrack(raw);
      if (!track || seen.has(track.id)) return;
      seen.add(track.id);
      result.push(track);
    });
    return result;
  };

  const playTracks = (rawTracks, startId = null, shuffleMode = undefined) => {
    let tracks = dedupeTracks(Array.isArray(rawTracks) ? rawTracks : []);
    if (!tracks.length) {
      toast('Nenhuma faixa para tocar.');
      return;
    }
    if (shuffleMode === true) {
      state.shuffle = true;
      tracks = shuffleTracks(tracks);
    } else if (shuffleMode === false) {
      state.shuffle = false;
    }
    state.queue = tracks;
    let index = 0;
    if (typeof startId === 'string') {
      const found = tracks.findIndex((track) => track.id === startId);
      if (found >= 0) index = found;
    }
    renderQueue();
    updateControlsUI();
    startTrackAt(index);
  };

  const playNext = (manual = false) => {
    if (!state.queue.length) return;
    const total = state.queue.length;
    if (state.shuffle && total > 1) {
      startTrackAt(randomOtherIndex());
      return;
    }
    const index = currentIndex();
    let next = index < 0 ? 0 : index + 1;
    if (next >= total) {
      if (state.repeat === 'all' || manual) next = 0;
      else return;
    }
    startTrackAt(next);
  };

  const playPrevious = () => {
    if (!state.queue.length) return;
    if (playerReady && loadedId === state.current) {
      try {
        if (player.getCurrentTime() > 4) {
          seekTo(0);
          return;
        }
      } catch {}
    }
    const total = state.queue.length;
    if (state.shuffle && total > 1) {
      startTrackAt(randomOtherIndex());
      return;
    }
    const index = currentIndex();
    let previous = index > 0 ? index - 1 : 0;
    if (index <= 0 && state.repeat === 'all') previous = total - 1;
    startTrackAt(previous);
  };

  const removeQueueItem = (index) => {
    const track = state.queue[index];
    if (!track) return;
    const removingCurrent = track.id === state.current;
    state.queue.splice(index, 1);
    if (removingCurrent) {
      if (state.queue.length) {
        const nextIndex = Math.min(index, state.queue.length - 1);
        renderQueue();
        startTrackAt(nextIndex);
        return;
      }
      state.current = null;
      state.position = 0;
      loadedId = null;
      wantPlay = false;
      renderQueue();
      updateNowPlayingUI();
      updateProgressUI(0, 0);
      setPlayUI(false);
      updateMediaMetadata();
      updateMediaPlayback('none');
      if (playerReady && player) {
        try {
          player.stopVideo();
        } catch {}
      }
      saveState();
      return;
    }
    renderQueue();
    syncActiveUI();
    saveState();
  };

  const clearQueue = () => {
    if (!state.queue.length) return;
    const track = currentTrack();
    state.queue = track ? [track] : [];
    renderQueue();
    syncActiveUI();
    saveState();
    toast(track ? 'Fila limpa; a música atual continua.' : 'Fila limpa.');
  };

  const extendRadio = async (seedId, notifyError = false) => {
    if (!VIDEO_RE.test(seedId) || radioBusy || radioTried.has(seedId)) return [];
    radioBusy = true;
    radioTried.add(seedId);
    try {
      const response = await fetch(`/ytmusic/api/radio/${encodeURIComponent(seedId)}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.ok || !Array.isArray(data.tracks)) {
        if (!response.ok) radioTried.delete(seedId);
        if (notifyError) toast((data && data.error) || 'Não foi possível carregar a rádio.');
        return [];
      }
      const seen = new Set(state.queue.map((track) => track.id));
      const additions = [];
      data.tracks.forEach((raw) => {
        const track = normalizeTrack(raw);
        if (!track || seen.has(track.id)) return;
        seen.add(track.id);
        state.queue.push(track);
        additions.push(track);
      });
      if (additions.length) {
        renderQueue();
        syncActiveUI();
        saveState();
      }
      return additions;
    } catch {
      radioTried.delete(seedId);
      if (notifyError) toast('Não foi possível carregar a rádio.');
      return [];
    } finally {
      radioBusy = false;
    }
  };

  const postJson = async (url, payload) => {
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {}
    if (!response.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || 'Não foi possível concluir a ação.');
    }
    return data;
  };

  const copyText = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.append(area);
        area.select();
        const copied = document.execCommand('copy');
        area.remove();
        if (!copied) throw new Error();
      }
      toast('Link copiado.');
    } catch {
      toast('Não foi possível copiar o link.');
    }
  };

  const handleLike = async (button) => {
    const context = button.closest('[data-ytm-track], [data-ytm-watch-main]');
    const track = context ? trackFromElement(context) : currentTrack();
    if (!track || likeBusy.has(track.id)) return;
    likeBusy.add(track.id);
    try {
      const data = await postJson('/ytmusic/api/like', track);
      applyLiked(track.id, Boolean(data.liked));
      toast(data.liked ? 'Adicionada às curtidas.' : 'Removida das curtidas.');
    } catch (error) {
      toast(error.message);
    } finally {
      likeBusy.delete(track.id);
    }
  };

  const openDialog = (id) => {
    const dialog = $(id);
    if (!dialog) return null;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    return dialog;
  };

  const closeDialog = (id) => {
    const dialog = $(id);
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  };

  const openAddDialog = (track) => {
    if (!track) {
      toast('Escolha uma música primeiro.');
      return;
    }
    pendingAddTrack = track;
    const label = $('ytm-dialog-track');
    if (label) label.textContent = track.artist ? `${track.title} — ${track.artist}` : track.title;
    renderDialogPlaylists();
    const input = $('ytm-add-new-name');
    if (input) input.value = '';
    openDialog('ytm-add-dialog');
    if (input) setTimeout(() => input.focus(), 0);
  };

  const openSaveDialog = () => {
    if (!state.queue.length) {
      toast('A fila está vazia.');
      return;
    }
    const count = $('ytm-save-count');
    if (count) count.textContent = `${state.queue.length} ${state.queue.length === 1 ? 'faixa' : 'faixas'}`;
    const input = $('ytm-save-name');
    if (input) input.value = '';
    openDialog('ytm-save-dialog');
    if (input) setTimeout(() => input.focus(), 0);
  };

  const handleDialogPlaylistClick = async (button) => {
    if (!pendingAddTrack || button.classList.contains('is-adding')) return;
    const playlistId = Number(button.dataset.ytmDialogPlaylist);
    if (!Number.isInteger(playlistId) || playlistId <= 0) return;
    button.classList.add('is-adding');
    button.disabled = true;
    try {
      const data = await postJson(`/ytmusic/api/playlist/${playlistId}/add`, pendingAddTrack);
      if (data.added) toast(`Adicionada a “${data.name}”.`);
      else toast(`Já estava em “${data.name}”.`);
      updatePlaylistCount(playlistId, data.count);
      closeDialog('ytm-add-dialog');
    } catch (error) {
      toast(error.message);
      button.classList.remove('is-adding');
      button.disabled = false;
    }
  };

  const submitAddNew = async (form) => {
    if (!pendingAddTrack) return;
    const input = $('ytm-add-new-name');
    const name = String(input?.value ?? '').trim();
    if (!name) {
      if (input) input.focus();
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const data = await postJson('/ytmusic/api/playlist/new', { name, track: pendingAddTrack });
      addPlaylistLocal({ id: data.id, name: data.name });
      closeDialog('ytm-add-dialog');
      toast(`Playlist “${data.name}” criada.`);
    } catch (error) {
      toast(error.message);
    } finally {
      if (submit) submit.disabled = false;
    }
  };

  const submitSaveQueue = async (form) => {
    if (!state.queue.length) {
      toast('A fila está vazia.');
      return;
    }
    const input = $('ytm-save-name');
    const name = String(input?.value ?? '').trim();
    if (!name) {
      if (input) input.focus();
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const data = await postJson('/ytmusic/api/queue-playlist', {
        name,
        tracks: state.queue,
      });
      addPlaylistLocal({ id: data.id, name: data.name });
      closeDialog('ytm-save-dialog');
      const total = Number(data.count) || state.queue.length;
      toast(`Playlist “${data.name}” salva com ${total} ${total === 1 ? 'faixa' : 'faixas'}.`);
    } catch (error) {
      toast(error.message);
    } finally {
      if (submit) submit.disabled = false;
    }
  };

  const removePlaylistItem = async (button) => {
    if (button.dataset.busy === '1') return;
    const row = button.closest('.ytm-track[data-ytm-track]');
    if (!row) return;
    const playlistId = Number(button.dataset.ytmPlaylistId);
    const videoId = row.dataset.videoId || '';
    if (!Number.isInteger(playlistId) || playlistId <= 0 || !VIDEO_RE.test(videoId)) return;
    button.dataset.busy = '1';
    try {
      const data = await postJson(`/ytmusic/api/playlist/${playlistId}/remove`, { video_id: videoId });
      row.remove();
      updatePlaylistCount(playlistId, data.count);
      toast('Removida da playlist.');
    } catch (error) {
      delete button.dataset.busy;
      toast(error.message);
    }
  };

  const toggleShuffle = () => {
    state.shuffle = !state.shuffle;
    updateControlsUI();
    saveState();
    toast(state.shuffle ? 'Aleatório ativado.' : 'Aleatório desativado.');
  };

  const cycleRepeat = () => {
    state.repeat = state.repeat === 'off' ? 'all' : (state.repeat === 'all' ? 'one' : 'off');
    updateControlsUI();
    saveState();
    const labels = { off: 'desligado', all: 'todas', one: 'uma' };
    toast(`Repetir: ${labels[state.repeat]}.`);
  };

  const setQueueOpen = (open) => {
    const panel = $('ytm-queue-panel');
    const button = $('ytm-queue-toggle');
    if (!panel) return;
    panel.hidden = !open;
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) renderQueue();
  };

  const setVideoOpen = (open) => {
    videoOpen = Boolean(open);
    document.body.classList.toggle('ytm-video-open', videoOpen);
    const button = $('ytm-video-toggle');
    if (button) {
      button.classList.toggle('is-on', videoOpen);
      button.setAttribute('aria-pressed', videoOpen ? 'true' : 'false');
      button.setAttribute('aria-label', videoOpen ? 'Ocultar vídeo' : 'Mostrar vídeo');
      button.title = videoOpen ? 'Ocultar vídeo' : 'Mostrar vídeo';
    }
    const dockTitle = $('ytm-dock-title');
    if (dockTitle) {
      const track = currentTrack();
      dockTitle.textContent = track ? track.title : 'Vídeo';
    }
    if (videoOpen) ensurePlayer();
  };

  const setMobileMenuOpen = (open) => {
    document.body.classList.toggle('ytm-menu-open', Boolean(open));
    const backdrop = $('ytm-backdrop');
    if (backdrop) backdrop.hidden = !open;
    const button = $('ytm-menu-btn');
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const isYtmUrl = (url) => {
    if (url.origin !== location.origin) return false;
    if (url.pathname.startsWith('/ytmusic/api/')) return false;
    return url.pathname === '/ytmusic' || url.pathname.startsWith('/ytmusic/');
  };

  const decodeTitle = (raw) => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };

  const updateActiveNav = (url) => {
    const path = url.pathname;
    const playlistsSection = path === '/ytmusic/playlists' || path.startsWith('/ytmusic/p/');
    document.querySelectorAll('.ytm-nav a[data-ytm-nav]').forEach((link) => {
      const target = new URL(link.href, location.href).pathname;
      let active = false;
      if (target === '/ytmusic') active = path === '/ytmusic' || path === '/ytmusic/';
      else if (target === '/ytmusic/playlists') active = playlistsSection;
      else active = path === target;
      link.classList.toggle('is-active', active);
    });
    document.querySelectorAll('.ytm-side-head a[data-ytm-nav]').forEach((link) => {
      link.classList.toggle('is-active', playlistsSection);
    });
    document.querySelectorAll('#ytm-side-playlists a').forEach((link) => {
      const target = new URL(link.href, location.href).pathname;
      link.classList.toggle('is-active', target === path);
    });
  };

  const collectTracks = (list) => {
    if (!list) return [];
    return Array.from(list.querySelectorAll('.ytm-track[data-ytm-track]'))
      .map(trackFromElement)
      .filter(Boolean);
  };

  const findList = (id) => Array.from(document.querySelectorAll('.ytm-list[data-ytm-list]'))
    .find((el) => el.dataset.ytmList === id) || null;

  const afterNavigate = (url) => {
    const params = url.searchParams;
    const q = url.pathname === '/ytmusic/search' ? (params.get('q') || '') : '';
    const input = document.querySelector('.ytm-search input[name="q"]');
    if (input) input.value = q;
    const flashes = document.querySelector('.ytm-flashes');
    if (flashes) flashes.innerHTML = '';
    updateActiveNav(url);
    setMobileMenuOpen(false);
    window.scrollTo(0, 0);
    const scroll = $('ytm-scroll');
    if (scroll) scroll.scrollTop = 0;
    if (q.trim() !== '') addRecentSearch(q);
    renderRecentSearches();
    syncAllLikedDOM();
    const ok = params.get('ok');
    const erro = params.get('erro');
    if (erro) toast(erro);
    else if (ok) toast(ok);
    if (pendingWatchId) {
      const id = pendingWatchId;
      pendingWatchId = null;
      const hero = document.querySelector(`[data-ytm-watch-main][data-video-id="${id}"]`);
      if (hero) {
        setVideoOpen(true);
        playWatchHero(hero);
      }
    }
  };

  const navigateTo = async (rawUrl, options = {}) => {
    let target;
    try {
      target = new URL(rawUrl, location.href);
    } catch {
      return;
    }
    if (!isYtmUrl(target)) {
      location.href = target.href;
      return;
    }
    const seq = ++navSeq;
    if (navController) navController.abort();
    navController = new AbortController();
    const view = $('ytm-view');
    if (view) view.classList.add('is-loading');
    try {
      const response = await fetch(target.href, {
        headers: { 'X-YTM-Partial': '1', Accept: 'text/html' },
        credentials: 'same-origin',
        signal: navController.signal,
      });
      if (seq !== navSeq) return;
      const titleHeader = response.headers.get('X-YTM-Title');
      if (!response.ok || titleHeader === null) throw new Error('partial unavailable');
      const html = await response.text();
      if (seq !== navSeq) return;
      const finalUrl = new URL(response.url || target.href);
      if (view) view.innerHTML = html;
      const title = decodeTitle(titleHeader) || 'YouTube Music';
      document.title = `${title} · YouTube Music · Vynl`;
      if (options.push !== false && finalUrl.href !== location.href) {
        history.pushState({ ytm: true }, '', finalUrl.href);
      }
      afterNavigate(finalUrl);
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      if (seq !== navSeq) return;
      location.href = target.href;
    } finally {
      if (seq === navSeq && view) view.classList.remove('is-loading');
    }
  };

  const isPlainLeftClick = (event, link) => {
    if (event.defaultPrevented || event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    if (link.target && link.target !== '_self') return false;
    if (link.hasAttribute('download')) return false;
    return true;
  };

  const playWatchHero = (hero) => {
    const base = trackFromElement(hero);
    if (!base) return;
    const mixList = findList('ytm-mix');
    const tracks = [base, ...collectTracks(mixList)];
    setVideoOpen(true);
    playTracks(tracks, base.id, false);
  };

  const playWatchShuffle = (hero) => {
    const mix = collectTracks(findList('ytm-mix'));
    const base = trackFromElement(hero);
    const tracks = mix.length ? mix : (base ? [base] : []);
    if (!tracks.length) {
      toast('Nenhuma faixa para tocar.');
      return;
    }
    setVideoOpen(true);
    playTracks(tracks, null, true);
  };

  const playRow = (button) => {
    const row = button.closest('.ytm-track[data-ytm-track]');
    if (!row) return;
    const track = trackFromElement(row);
    if (!track) return;
    if (state.current === track.id && (playerState === 1 || playerState === 3)) {
      commandPause();
      return;
    }
    const list = row.closest('.ytm-list');
    const tracks = list ? collectTracks(list) : [track];
    if (!tracks.length) tracks.push(track);
    playTracks(tracks, track.id, undefined);
  };

  const toggleMute = () => {
    state.muted = !state.muted;
    if (!state.muted && state.volume === 0) state.volume = 50;
    applyVolume();
    updateControlsUI();
    scheduleSave();
  };

  const handleClick = (event) => {
    if (!(event.target instanceof Element)) return;
    const target = event.target;

    const dialogClose = target.closest('[data-ytm-dialog-close]');
    if (dialogClose) {
      event.preventDefault();
      const dialog = dialogClose.closest('dialog');
      if (dialog) {
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else dialog.removeAttribute('open');
      }
      return;
    }

    const copy = target.closest('[data-copy-link]');
    if (copy) {
      event.preventDefault();
      copyText(copy.dataset.copyLink || '');
      return;
    }

    const recentClear = target.closest('[data-ytm-recent-clear]');
    if (recentClear) {
      event.preventDefault();
      try {
        localStorage.removeItem(RECENT_KEY);
      } catch {}
      renderRecentSearches();
      return;
    }

    const dialogPlaylist = target.closest('[data-ytm-dialog-playlist]');
    if (dialogPlaylist) {
      event.preventDefault();
      handleDialogPlaylistClick(dialogPlaylist);
      return;
    }

    const queuePick = target.closest('[data-ytm-queue-pick]');
    if (queuePick) {
      event.preventDefault();
      const index = Number(queuePick.dataset.index);
      if (Number.isInteger(index) && index >= 0) startTrackAt(index);
      return;
    }

    const queueRemove = target.closest('[data-ytm-queue-remove]');
    if (queueRemove) {
      event.preventDefault();
      const index = Number(queueRemove.dataset.index);
      if (Number.isInteger(index) && index >= 0) removeQueueItem(index);
      return;
    }

    const likeButton = target.closest('[data-ytm-like]');
    if (likeButton) {
      event.preventDefault();
      handleLike(likeButton);
      return;
    }

    const addButton = target.closest('[data-ytm-add]');
    if (addButton) {
      event.preventDefault();
      const context = addButton.closest('[data-ytm-track], [data-ytm-watch-main]');
      const track = context ? trackFromElement(context) : null;
      if (track) openAddDialog(track);
      return;
    }

    const removeFromPlaylist = target.closest('[data-ytm-remove-playlist]');
    if (removeFromPlaylist) {
      event.preventDefault();
      removePlaylistItem(removeFromPlaylist);
      return;
    }

    const playListButton = target.closest('[data-ytm-play-list]');
    if (playListButton) {
      event.preventDefault();
      const list = findList(playListButton.dataset.ytmPlayList || '');
      const tracks = collectTracks(list);
      if (!tracks.length) {
        toast('Nenhuma faixa para tocar.');
        return;
      }
      playTracks(tracks, null, false);
      return;
    }

    const shuffleListButton = target.closest('[data-ytm-shuffle-list]');
    if (shuffleListButton) {
      event.preventDefault();
      const list = findList(shuffleListButton.dataset.ytmShuffleList || '');
      const tracks = collectTracks(list);
      if (!tracks.length) {
        toast('Nenhuma faixa para tocar.');
        return;
      }
      playTracks(tracks, null, true);
      return;
    }

    const watchPlay = target.closest('[data-ytm-watch-play]');
    if (watchPlay) {
      event.preventDefault();
      const hero = watchPlay.closest('[data-ytm-watch-main]');
      if (hero) playWatchHero(hero);
      return;
    }

    const watchShuffle = target.closest('[data-ytm-watch-shuffle]');
    if (watchShuffle) {
      event.preventDefault();
      const hero = watchShuffle.closest('[data-ytm-watch-main]');
      if (hero) playWatchShuffle(hero);
      return;
    }

    const radioSeed = target.closest('[data-ytm-radio-seed]');
    if (radioSeed) {
      event.preventDefault();
      const track = trackFromElement(radioSeed);
      if (!track) return;
      state.radio = true;
      updateControlsUI();
      saveState();
      playTracks([track], track.id, undefined);
      return;
    }

    const playButton = target.closest('[data-ytm-play]');
    if (playButton) {
      event.preventDefault();
      playRow(playButton);
      return;
    }

    const watchLink = target.closest('a[data-ytm-watch]');
    if (watchLink) {
      if (!isPlainLeftClick(event, watchLink)) return;
      event.preventDefault();
      const row = watchLink.closest('.ytm-track[data-ytm-track]');
      let id = row ? (row.dataset.videoId || '') : '';
      if (!VIDEO_RE.test(id)) {
        const match = new URL(watchLink.href, location.href).pathname.match(/\/ytmusic\/watch\/([A-Za-z0-9_-]{11})$/);
        id = match ? match[1] : '';
      }
      pendingWatchId = VIDEO_RE.test(id) ? id : null;
      navigateTo(watchLink.href);
      return;
    }

    const anchor = target.closest('a[href]');
    if (anchor) {
      if (!isPlainLeftClick(event, anchor)) return;
      let url;
      try {
        url = new URL(anchor.href, location.href);
      } catch {
        return;
      }
      if (!isYtmUrl(url)) return;
      event.preventDefault();
      setMobileMenuOpen(false);
      navigateTo(url.href);
      return;
    }

    const row = target.closest('.ytm-track[data-ytm-track]');
    if (row && !target.closest('button, a, input, select, textarea')) {
      const play = row.querySelector('[data-ytm-play]');
      if (play) playRow(play);
    }
  };

  const handleSubmit = (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.matches('[data-ytm-search]')) {
      event.preventDefault();
      const input = form.querySelector('input[name="q"]');
      const q = String(input?.value ?? '').trim();
      navigateTo(q ? `/ytmusic/search?q=${encodeURIComponent(q)}` : '/ytmusic/search');
      return;
    }
    if (form.matches('[data-confirm]')) {
      if (!window.confirm(form.dataset.confirm || 'Confirmar?')) event.preventDefault();
      return;
    }
    if (form.id === 'ytm-add-new-form') {
      event.preventDefault();
      submitAddNew(form);
      return;
    }
    if (form.id === 'ytm-save-form') {
      event.preventDefault();
      submitSaveQueue(form);
    }
  };

  const handleKeydown = (event) => {
    if (event.key === 'Escape') {
      setMobileMenuOpen(false);
      setQueueOpen(false);
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.isContentEditable) return;
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (event.code === 'Space' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      togglePlay();
      return;
    }
    if (event.altKey && event.key === 'ArrowRight') {
      event.preventDefault();
      playNext(true);
      return;
    }
    if (event.altKey && event.key === 'ArrowLeft') {
      event.preventDefault();
      playPrevious();
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      toggleMute();
    }
  };

  const setupMediaSession = () => {
    const ms = mediaSession();
    if (!ms) return;
    const set = (action, handler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {}
    };
    set('play', commandPlay);
    set('pause', commandPause);
    set('previoustrack', playPrevious);
    set('nexttrack', () => playNext(true));
    set('seekbackward', (details) => {
      seekBy(-((details && details.seekOffset) || 10));
    });
    set('seekforward', (details) => {
      seekBy((details && details.seekOffset) || 10);
    });
    set('seekto', (details) => {
      if (details && typeof details.seekTime === 'number') seekTo(details.seekTime);
    });
    set('stop', commandPause);
  };

  const bindStatic = () => {
    const on = (id, type, handler) => {
      const el = $(id);
      if (el) el.addEventListener(type, handler);
    };

    on('ytm-play', 'click', togglePlay);
    on('ytm-prev', 'click', playPrevious);
    on('ytm-next', 'click', () => playNext(true));
    on('ytm-shuffle', 'click', toggleShuffle);
    on('ytm-repeat', 'click', cycleRepeat);
    on('ytm-mute', 'click', toggleMute);

    const volume = $('ytm-volume');
    if (volume) {
      volume.addEventListener('input', () => {
        const value = Math.max(0, Math.min(100, Math.round(Number(volume.value) || 0)));
        state.volume = value;
        state.muted = value === 0;
        applyVolume();
        updateControlsUI();
        scheduleSave();
      });
    }

    const progress = $('ytm-progress');
    if (progress) {
      progress.addEventListener('input', () => {
        if (!state.current) return;
        seeking = true;
        const duration = effectiveDuration() || (currentTrack()?.duration ?? 0);
        const preview = (Number(progress.value) / 100) * duration;
        const currentTime = $('ytm-current-time');
        if (currentTime) currentTime.textContent = fmtTime(preview);
      });
      const finishSeek = () => {
        if (!state.current) {
          seeking = false;
          return;
        }
        const duration = effectiveDuration() || (currentTrack()?.duration ?? 0);
        const target = (Number(progress.value) / 100) * duration;
        seeking = false;
        seekTo(target);
      };
      progress.addEventListener('change', finishSeek);
      progress.addEventListener('blur', () => {
        if (seeking) finishSeek();
      });
    }

    on('ytm-queue-toggle', 'click', () => {
      const panel = $('ytm-queue-panel');
      setQueueOpen(Boolean(panel && panel.hidden));
    });
    on('ytm-queue-close', 'click', () => setQueueOpen(false));
    on('ytm-queue-clear', 'click', clearQueue);
    on('ytm-queue-save', 'click', openSaveDialog);
    on('ytm-video-toggle', 'click', () => setVideoOpen(!videoOpen));
    on('ytm-dock-close', 'click', () => setVideoOpen(false));
    on('ytm-radio-toggle', 'change', () => {
      const toggle = $('ytm-radio-toggle');
      state.radio = Boolean(toggle?.checked);
      updateControlsUI();
      saveState();
      if (state.radio && state.current && currentIndex() === state.queue.length - 1) {
        extendRadio(state.current, false);
      }
    });
    on('ytm-menu-btn', 'click', () => {
      setMobileMenuOpen(!document.body.classList.contains('ytm-menu-open'));
    });
    on('ytm-backdrop', 'click', () => setMobileMenuOpen(false));
    on('ytm-like-current', 'click', (event) => {
      event.preventDefault();
      const button = $('ytm-like-current');
      if (button) handleLike(button);
    });
    on('ytm-add-current', 'click', (event) => {
      event.preventDefault();
      openAddDialog(currentTrack());
    });

    document.querySelectorAll('dialog.ytm-dialog').forEach((dialog) => {
      dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else dialog.removeAttribute('open');
      });
      dialog.addEventListener('close', () => {
        if (dialog.id === 'ytm-add-dialog') pendingAddTrack = null;
      });
    });
  };

  const tick = () => {
    if (!state.current) return;
    const track = currentTrack();
    let current = state.position;
    let duration = track ? track.duration : 0;
    if (playerReady && loadedId === state.current) {
      try {
        const time = player.getCurrentTime();
        if (Number.isFinite(time)) current = time;
        const total = player.getDuration();
        if (Number.isFinite(total) && total > 0) duration = total;
      } catch {}
    }
    if (playerState === 1 || playerState === 3) state.position = current;
    if (!seeking) updateProgressUI(current, duration);
    const now = Date.now();
    if (playerState === 1 && now - lastPositionSave > 5000) {
      lastPositionSave = now;
      state.position = current;
      saveState();
      updateMediaPosition(current, duration);
    }
  };

  const init = () => {
    loadInitialData();
    loadState();
    renderQueue();
    renderRecentSearches();
    updateNowPlayingUI();
    updateControlsUI();
    syncAllLikedDOM();
    setPlayUI(false);
    const track = currentTrack();
    updateProgressUI(state.position, track ? track.duration : 0);
    bindStatic();
    setupMediaSession();
    document.addEventListener('click', handleClick);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('popstate', () => {
      const path = location.pathname;
      if (path === '/ytmusic' || path.startsWith('/ytmusic/')) {
        navigateTo(location.href, { push: false });
      } else {
        location.reload();
      }
    });
    window.addEventListener('beforeunload', saveState);
    ensurePlayer();
    setInterval(tick, 500);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
