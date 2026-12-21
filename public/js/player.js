// Player: fila = todos os elementos [data-audio] visíveis na página.
// Extras: shuffle/repeat, painel da fila, MediaSession, retoma última faixa/posição,
// barra de buffer, tempo restante, e modo expandido (tela cheia) sincronizado.
(() => {
    const audio = document.getElementById('audio');
    if (!audio) return;

    const queue = [...document.querySelectorAll('[data-audio]')];
    const titleEl = document.getElementById('now-title');
    const artistEl = document.getElementById('now-artist');
    const playBtn = document.getElementById('play-pause');
    const prevBtn = document.getElementById('prev');
    const nextBtn = document.getElementById('next');
    const progress = document.getElementById('progress');
    const volume = document.getElementById('volume');
    const muteBtn = document.getElementById('mute');
    const curTimeEl = document.getElementById('time-current');
    const totalTimeEl = document.getElementById('time-total');
    const coverImg = document.getElementById('player-cover-img');
    const coverPh = document.querySelector('.player-cover-ph');
    const favBtn = document.getElementById('player-fav');
    const shuffleBtn = document.getElementById('btn-shuffle');
    const repeatBtn = document.getElementById('btn-repeat');
    const queueBtn = document.getElementById('btn-queue');
    const queuePanel = document.getElementById('queue-panel');
    const queueList = document.getElementById('queue-list');
    const queueCount = document.getElementById('queue-count');
    const queueClose = document.getElementById('queue-close');

    // Elementos do modo expandido
    const player = document.getElementById('player');
    const expandBtn = document.getElementById('player-expand');
    const collapseBtn = document.getElementById('player-collapse');
    const compactWrap = player?.querySelector('.player-compact');
    const fullWrap = player?.querySelector('.player-full');
    const titleFull = document.getElementById('now-title-full');
    const artistFull = document.getElementById('now-artist-full');
    const playBtnFull = document.getElementById('play-pause-full');
    const prevBtnFull = document.getElementById('prev-full');
    const nextBtnFull = document.getElementById('next-full');
    const progressFull = document.getElementById('progress-full');
    const volumeFull = document.getElementById('volume-full');
    const muteBtnFull = document.getElementById('mute-full');
    const curTimeFull = document.getElementById('time-current-full');
    const totalTimeFull = document.getElementById('time-total-full');
    const coverImgFull = document.getElementById('player-full-cover-img');
    const coverPhFull = fullWrap?.querySelector('.player-cover-ph');
    const shuffleBtnFull = document.getElementById('btn-shuffle-full');
    const repeatBtnFull = document.getElementById('btn-repeat-full');

    let current = -1;
    let seekTo = 0;
    let showRemaining = false;
    let lastSavedAt = 0;

    // ----- modos: shuffle + repeat (off/all/one) -----
    let modes = { shuffle: false, repeat: 'off' };
    try {
        const savedModes = JSON.parse(localStorage.getItem('playerModes') || 'null');
        if (savedModes) {
            modes = {
                shuffle: !!savedModes.shuffle,
                repeat: ['off', 'all', 'one'].includes(savedModes.repeat)
                    ? savedModes.repeat
                    : 'off',
            };
        }
    } catch {
        /* ignora */
    }
    const saveModes = () => localStorage.setItem('playerModes', JSON.stringify(modes));

    const fmt = (s) => {
        if (!Number.isFinite(s) || s < 0) return '0:00';
        s = Math.floor(s);
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = String(s % 60).padStart(2, '0');
        return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
    };

    const setFill = (input, pct) => {
        if (!input) return;
        input.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
    };
    const setBuffer = (pct) => {
        progress.style.setProperty('--buffer', Math.max(0, Math.min(100, pct)) + '%');
    };

    const encodePath = (path) => '/' + path.split('/').map(encodeURIComponent).join('/');

    const setCover = (cover) => {
        if (cover) {
            const src = encodePath(cover);
            coverImg.src = src;
            coverImg.hidden = false;
            coverPh.hidden = true;
            if (coverImgFull) {
                coverImgFull.src = src;
                coverImgFull.hidden = false;
            }
            if (coverPhFull) coverPhFull.hidden = true;
        } else {
            coverImg.hidden = true;
            coverImg.removeAttribute('src');
            coverPh.hidden = false;
            if (coverImgFull) {
                coverImgFull.hidden = true;
                coverImgFull.removeAttribute('src');
            }
            if (coverPhFull) coverPhFull.hidden = false;
        }
    };

    const updateTotal = () => {
        if (!Number.isFinite(audio.duration) || !audio.duration) {
            totalTimeEl.textContent = '0:00';
            if (totalTimeFull) totalTimeFull.textContent = '0:00';
            return;
        }
        const text = showRemaining
            ? '-' + fmt(Math.max(0, audio.duration - audio.currentTime))
            : fmt(Math.round(audio.duration));
        totalTimeEl.textContent = text;
        if (totalTimeFull) totalTimeFull.textContent = text;
    };

    const currentEl = () => (current >= 0 ? queue[current] : null);

    const updateFavUI = () => {
        const el = currentEl();
        if (!favBtn) return;
        const hasId = !!(el && el.dataset.id);
        favBtn.hidden = !hasId;
        if (hasId) {
            const isFav = el.dataset.favorite === '1';
            favBtn.classList.toggle('is-fav', isFav);
            favBtn.setAttribute(
                'aria-label',
                isFav ? 'Remover das favoritas' : 'Adicionar às favoritas'
            );
        }
    };

    const refreshModesUI = () => {
        const apply = (btn) => {
            if (!btn) return;
            btn.classList.toggle(
                'is-on',
                (modes.repeat !== 'off' && btn === repeatBtn) || btn === repeatBtnFull
                    ? modes.repeat !== 'off'
                    : modes.shuffle
            );
            if (btn === repeatBtn || btn === repeatBtnFull) {
                btn.classList.toggle('is-on', modes.repeat !== 'off');
                btn.classList.toggle('is-one', modes.repeat === 'one');
                const badge = btn.querySelector('.mode-badge');
                if (badge) badge.hidden = modes.repeat !== 'one';
                const label =
                    modes.repeat === 'one'
                        ? 'Repetir esta faixa'
                        : modes.repeat === 'all'
                          ? 'Repetir tudo'
                          : 'Repetir: desligado';
                btn.setAttribute('aria-label', label);
                btn.title = label;
            } else {
                btn.classList.toggle('is-on', modes.shuffle);
                btn.setAttribute('aria-pressed', String(modes.shuffle));
            }
        };
        apply(shuffleBtn);
        apply(shuffleBtnFull);
        apply(repeatBtn);
        apply(repeatBtnFull);
    };

    // ----- fila (painel) -----
    let queueItems = [];
    const buildQueuePanel = () => {
        if (!queueList) return;
        queueItems = [];
        queueList.innerHTML = '';
        if (queueCount) {
            queueCount.textContent = queue.length
                ? `${queue.length} ${queue.length === 1 ? 'música' : 'músicas'}`
                : '';
        }
        if (queue.length === 0) {
            const li = document.createElement('li');
            li.className = 'queue-empty';
            li.textContent = 'Nenhuma música nesta página.';
            queueList.appendChild(li);
            return;
        }
        queue.forEach((el, i) => {
            const li = document.createElement('li');
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'queue-item';
            const thumb = document.createElement('span');
            thumb.className = 'queue-thumb';
            if (el.dataset.cover) {
                const img = document.createElement('img');
                img.src = encodePath(el.dataset.cover);
                img.alt = '';
                img.loading = 'lazy';
                thumb.appendChild(img);
            } else {
                thumb.textContent = '♪';
            }
            const text = document.createElement('span');
            text.className = 'queue-text';
            const t = document.createElement('span');
            t.className = 'queue-title';
            t.textContent = el.dataset.title || 'Sem título';
            const a = document.createElement('span');
            a.className = 'queue-artist';
            a.textContent = el.dataset.artist || 'Artista desconhecido';
            text.append(t, a);
            const dur = document.createElement('span');
            dur.className = 'queue-dur';
            dur.textContent = el.dataset.duration
                ? fmt(parseInt(el.dataset.duration, 10))
                : '--:--';
            btn.append(thumb, text, dur);
            btn.addEventListener('click', () => {
                if (i === current) toggle();
                else play(i);
            });
            li.appendChild(btn);
            queueList.appendChild(li);
            queueItems.push(btn);
        });
    };

    const setQueuePanelOpen = (open) => {
        if (!queuePanel || !queueBtn) return;
        queuePanel.hidden = !open;
        queueBtn.classList.toggle('is-on', open);
        queueBtn.setAttribute('aria-expanded', String(open));
        if (open) {
            const active = queueItems[current];
            if (active) active.scrollIntoView({ block: 'center' });
        }
    };

    const refresh = () => {
        const playing = current >= 0 && !audio.paused && !audio.ended;
        queue.forEach((el, i) => {
            el.classList.toggle('is-active', i === current);
            el.classList.toggle('is-playing', i === current && playing);
        });
        queueItems.forEach((btn, i) => {
            btn.classList.toggle('is-active', i === current);
            btn.classList.toggle('is-playing', i === current && playing);
        });
        playBtn.classList.toggle('is-playing', playing);
        playBtn.setAttribute('aria-label', playing ? 'Pausar' : 'Tocar');
        if (playBtnFull) {
            playBtnFull.classList.toggle('is-playing', playing);
            playBtnFull.setAttribute('aria-label', playing ? 'Pausar' : 'Tocar');
        }
        updateFavUI();
    };

    // ----- MediaSession -----
    const updateMediaSession = (el) => {
        if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
        const artwork = el.dataset.cover
            ? [
                  {
                      src: location.origin + encodePath(el.dataset.cover),
                      sizes: '512x512',
                      type: 'image/jpeg',
                  },
              ]
            : [];
        navigator.mediaSession.metadata = new MediaMetadata({
            title: el.dataset.title || 'Sem título',
            artist: el.dataset.artist || 'Artista desconhecido',
            album: el.dataset.album || '',
            artwork,
        });
    };
    if ('mediaSession' in navigator) {
        const on = (name, fn) => {
            try {
                navigator.mediaSession.setActionHandler(name, fn);
            } catch {
                /* ignora */
            }
        };
        on('play', () => audio.play().catch(() => refresh()));
        on('pause', () => audio.pause());
        on('stop', () => {
            audio.pause();
            audio.currentTime = 0;
        });
        on('previoustrack', () => prev());
        on('nexttrack', () => next());
        on('seekbackward', () => {
            audio.currentTime = Math.max(0, audio.currentTime - 10);
        });
        on('seekforward', () => {
            if (Number.isFinite(audio.duration))
                audio.currentTime = Math.min(audio.duration, audio.currentTime + 10);
        });
    }

    // ----- última faixa/posição -----
    const saveLast = () => {
        const el = currentEl();
        if (!el) return;
        try {
            localStorage.setItem(
                'playerLast',
                JSON.stringify({ audio: el.dataset.audio, pos: audio.currentTime || 0 })
            );
        } catch {
            /* ignora */
        }
    };

    const loadTrack = (i, startAt = 0) => {
        if (i < 0 || i >= queue.length) return;
        current = i;
        seekTo = startAt || 0;
        const el = queue[i];
        audio.src = encodePath(el.dataset.audio);
        const title = el.dataset.title || 'Sem título';
        const artist = el.dataset.artist || 'Artista desconhecido';
        titleEl.textContent = title;
        artistEl.textContent = artist;
        if (titleFull) titleFull.textContent = title;
        if (artistFull) artistFull.textContent = artist;
        setCover(el.dataset.cover || '');
        updateMediaSession(el);
        progress.value = 0;
        setFill(progress, 0);
        if (progressFull) {
            progressFull.value = 0;
            setFill(progressFull, 0);
        }
        setBuffer(0);
        curTimeEl.textContent = '0:00';
        totalTimeEl.textContent = '0:00';
        if (curTimeFull) curTimeFull.textContent = '0:00';
        if (totalTimeFull) totalTimeFull.textContent = '0:00';
        refresh();
    };

    const play = (i) => {
        loadTrack(i);
        saveLast();
        audio.play().catch(() => refresh());
        refresh();
        if (queuePanel && !queuePanel.hidden) {
            const active = queueItems[current];
            if (active) active.scrollIntoView({ block: 'center' });
        }
    };

    const toggle = () => {
        if (current < 0) {
            if (queue.length) play(0);
            return;
        }
        if (audio.paused) audio.play().catch(() => refresh());
        else audio.pause();
    };

    const next = (auto = false) => {
        if (!queue.length) return;
        if (modes.shuffle && queue.length > 1) {
            let pick = current;
            while (pick === current) pick = Math.floor(Math.random() * queue.length);
            play(pick);
            return;
        }
        if (current + 1 < queue.length) {
            play(current + 1);
            return;
        }
        if (modes.repeat === 'all') play(0);
        else if (!auto) {
            audio.currentTime = 0;
        } else refresh();
    };

    const prev = () => {
        if (current < 0) return;
        if (audio.currentTime > 3) audio.currentTime = 0;
        else if (current > 0) play(current - 1);
    };

    queue.forEach((el, i) => {
        const rowPlay = el.querySelector('.track-play');
        if (rowPlay) {
            rowPlay.addEventListener('click', (e) => {
                e.stopPropagation();
                if (i === current) toggle();
                else play(i);
            });
        }
        el.addEventListener('click', (e) => {
            if (e.target.closest('a, button, form, input, label')) return;
            if (i === current) toggle();
            else play(i);
        });
    });

    playBtn.addEventListener('click', toggle);
    prevBtn.addEventListener('click', prev);
    nextBtn.addEventListener('click', () => next());

    // Controles do modo expandido — disparam os mesmos handlers
    if (playBtnFull) playBtnFull.addEventListener('click', toggle);
    if (prevBtnFull) prevBtnFull.addEventListener('click', prev);
    if (nextBtnFull) nextBtnFull.addEventListener('click', () => next());

    // Shuffle / repeat (compacto + expandido)
    const bindShuffle = (btn) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
            modes.shuffle = !modes.shuffle;
            saveModes();
            refreshModesUI();
        });
    };
    const bindRepeat = (btn) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
            modes.repeat = modes.repeat === 'off' ? 'all' : modes.repeat === 'all' ? 'one' : 'off';
            saveModes();
            refreshModesUI();
        });
    };
    bindShuffle(shuffleBtn);
    bindShuffle(shuffleBtnFull);
    bindRepeat(repeatBtn);
    bindRepeat(repeatBtnFull);

    if (queueBtn) {
        if (queue.length === 0) queueBtn.hidden = true;
        queueBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            setQueuePanelOpen(queuePanel.hidden);
        });
    }
    if (queueClose) queueClose.addEventListener('click', () => setQueuePanelOpen(false));
    if (queuePanel) {
        document.addEventListener('click', (e) => {
            if (
                !queuePanel.hidden &&
                !queuePanel.contains(e.target) &&
                e.target !== queueBtn &&
                !queueBtn?.contains(e.target)
            ) {
                setQueuePanelOpen(false);
            }
        });
    }

    // Favorito pelo player
    if (favBtn) {
        favBtn.addEventListener('click', async () => {
            const el = currentEl();
            if (!el || !el.dataset.id) return;
            const id = el.dataset.id;
            const wasFav = el.dataset.favorite === '1';
            try {
                const res = await fetch(`/music/${id}/favorite`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({ return: location.pathname + location.search }),
                });
                if (!res.ok) throw new Error('falha');
                const nowFav = !wasFav;
                el.dataset.favorite = nowFav ? '1' : '0';
                document.querySelectorAll(`[data-fav-id="${CSS.escape(id)}"]`).forEach((btn) => {
                    btn.classList.toggle('is-fav', nowFav);
                });
                updateFavUI();
            } catch {
                /* mantém o estado atual */
            }
        });
    }

    audio.addEventListener('play', refresh);
    audio.addEventListener('pause', () => {
        refresh();
        saveLast();
    });
    audio.addEventListener('ended', () => {
        if (modes.repeat === 'one') {
            audio.currentTime = 0;
            audio.play().catch(() => refresh());
            return;
        }
        next(true);
    });

    audio.addEventListener('loadedmetadata', () => {
        updateTotal();
        if (seekTo > 0 && Number.isFinite(audio.duration) && seekTo < audio.duration - 5) {
            audio.currentTime = seekTo;
        }
        seekTo = 0;
    });

    audio.addEventListener('progress', () => {
        if (!Number.isFinite(audio.duration) || !audio.duration || !audio.buffered.length) return;
        try {
            setBuffer((audio.buffered.end(audio.buffered.length - 1) / audio.duration) * 100);
        } catch {
            /* buffer indisponível */
        }
    });

    audio.addEventListener('timeupdate', () => {
        if (!Number.isFinite(audio.duration) || !audio.duration) return;
        const pct = (audio.currentTime / audio.duration) * 100;
        const cur = fmt(audio.currentTime);
        const total = showRemaining
            ? '-' + fmt(Math.max(0, audio.duration - audio.currentTime))
            : fmt(Math.round(audio.duration));

        progress.value = pct;
        setFill(progress, pct);
        curTimeEl.textContent = cur;
        totalTimeEl.textContent = total;

        if (progressFull) {
            progressFull.value = pct;
            setFill(progressFull, pct);
        }
        if (curTimeFull) curTimeFull.textContent = cur;
        if (totalTimeFull) totalTimeFull.textContent = total;

        const now = Date.now();
        if (now - lastSavedAt > 5000) {
            lastSavedAt = now;
            saveLast();
        }
    });

    // Tempo total clicável (compacto + expandido)
    const toggleRemaining = () => {
        showRemaining = !showRemaining;
        updateTotal();
    };
    totalTimeEl.addEventListener('click', toggleRemaining);
    if (totalTimeFull) totalTimeFull.addEventListener('click', toggleRemaining);

    // Seek (compacto + expandido)
    const onSeek = (input) => {
        setFill(input, input.value);
        if (!Number.isFinite(audio.duration) || !audio.duration) return;
        const t = (input.value / 100) * audio.duration;
        audio.currentTime = t;
        const cur = fmt(t);
        curTimeEl.textContent = cur;
        if (curTimeFull) curTimeFull.textContent = cur;
        if (progressFull && input !== progressFull) {
            progressFull.value = input.value;
            setFill(progressFull, input.value);
        }
        if (input !== progress) {
            progress.value = input.value;
            setFill(progress, input.value);
        }
        if (showRemaining) updateTotal();
    };
    progress.addEventListener('input', () => onSeek(progress));
    if (progressFull) progressFull.addEventListener('input', () => onSeek(progressFull));

    // Volume
    let saved = parseFloat(localStorage.getItem('volume'));
    let initial = Number.isFinite(saved) ? saved : 0.8;
    initial = Math.min(1, Math.max(0, initial));
    audio.volume = initial;
    volume.value = initial;
    setFill(volume, initial * 100);
    if (volumeFull) {
        volumeFull.value = initial;
        setFill(volumeFull, initial * 100);
    }

    const onVolume = (input) => {
        const v = parseFloat(input.value);
        audio.volume = v;
        audio.muted = v === 0;
        if (muteBtn) muteBtn.classList.toggle('is-muted', audio.muted);
        if (muteBtnFull) muteBtnFull.classList.toggle('is-muted', audio.muted);
        setFill(volume, audio.volume * 100);
        if (volumeFull) setFill(volumeFull, audio.volume * 100);
        localStorage.setItem('volume', String(audio.volume));
    };
    volume.addEventListener('input', () => onVolume(volume));
    if (volumeFull) volumeFull.addEventListener('input', () => onVolume(volumeFull));

    const toggleMute = () => {
        audio.muted = !audio.muted;
        if (muteBtn) muteBtn.classList.toggle('is-muted', audio.muted);
        if (muteBtnFull) muteBtnFull.classList.toggle('is-muted', audio.muted);
    };
    if (muteBtn) muteBtn.addEventListener('click', toggleMute);
    if (muteBtnFull) muteBtnFull.addEventListener('click', toggleMute);

    // Atalhos
    document.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
            if (queuePanel && !queuePanel.hidden) {
                setQueuePanelOpen(false);
                return;
            }
            if (player?.dataset.mode === 'full') {
                setPlayerMode('compact');
                return;
            }
        }
        const t = e.target;
        const tag = (t.tagName || '').toLowerCase();
        if (t.isContentEditable || ['input', 'textarea', 'select', 'button', 'a'].includes(tag))
            return;
        if (e.code === 'Space') {
            e.preventDefault();
            toggle();
        } else if (e.code === 'ArrowRight') {
            next();
        } else if (e.code === 'ArrowLeft') {
            prev();
        } else if (e.code === 'KeyM') {
            toggleMute();
        }
    });

    window.addEventListener('beforeunload', saveLast);

    buildQueuePanel();
    refreshModesUI();

    // Retomar a última faixa
    try {
        const last = JSON.parse(localStorage.getItem('playerLast') || 'null');
        if (last && last.audio) {
            const idx = queue.findIndex((el) => el.dataset.audio === last.audio);
            if (idx >= 0 && idx !== current) {
                loadTrack(idx, parseFloat(last.pos) || 0);
                refresh();
            }
        }
    } catch {
        /* ignora */
    }

    refresh();

    // =========================================================
    // MODO EXPANDIDO (tela cheia)
    // =========================================================
    function setPlayerMode(mode) {
        if (!player) return;
        const isFull = mode === 'full';
        player.dataset.mode = isFull ? 'full' : 'compact';
        if (compactWrap) compactWrap.hidden = isFull;
        if (fullWrap) fullWrap.hidden = !isFull;
        document.body.style.overflow = isFull ? 'hidden' : '';
        // mantém o foco acessível
        if (isFull && collapseBtn) collapseBtn.focus();
        else if (!isFull && expandBtn) expandBtn.focus();
    }

    if (expandBtn) expandBtn.addEventListener('click', () => setPlayerMode('full'));
    if (collapseBtn) collapseBtn.addEventListener('click', () => setPlayerMode('compact'));

    // Inicia sempre em compacto
    if (player && player.dataset.mode !== 'full') {
        player.dataset.mode = 'compact';
    }
})();
