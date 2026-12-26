import { getCover } from './db.js';

const coverUrlCache = new Map();
const coverDataCache = new Map();
const AVERAGE_COVER_SIZE = 900;

export function makeId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

const AUDIO_NAME_PATTERN = /\.(mp3|wav|ogg|oga|m4a|mp4|m4b|aac|flac|opus|webm|weba|aiff?|wma|mp1|mp2|mka)$/i;

export function isAudioFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith('audio/')) return true;
  return AUDIO_NAME_PATTERN.test(file.name || '');
}

export function isAudioName(name) {
  return AUDIO_NAME_PATTERN.test(String(name || ''));
}

export function titleFromFilename(name) {
  const base = String(name || '').replace(/\.[^.]+$/, '');
  const clean = base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return clean || 'Sem título';
}

export function normalizeCover(blob) {
  if (!blob || !(blob instanceof Blob)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (value) => resolve(value);
    const objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) {
        finish(blob.size > 150000 ? null : blob);
        return;
      }
      const needsResize = Math.max(width, height) > AVERAGE_COVER_SIZE || blob.size > 600 * 1024;
      const alreadyGood = /^image\/(jpeg|png|webp)$/i.test(blob.type) && !needsResize;
      if (alreadyGood) {
        finish(blob);
        return;
      }
      try {
        const scale = Math.min(1, 720 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#f2efe7';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (result) => finish(result || blob),
          'image/jpeg',
          0.86
        );
      } catch {
        finish(blob);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      finish(blob.size > 800 * 1024 ? null : blob);
    };
    image.src = objectUrl;
  });
}

export function normalizeBackgroundImage(blob) {
  if (!blob || !(blob instanceof Blob)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (value) => resolve(value);
    const objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (!width || !height) {
        finish(null);
        return;
      }
      const maxSide = 1920;
      const scale = Math.min(1, maxSide / Math.max(width, height));
      const alreadyGood = /^image\/(jpeg|webp)$/i.test(blob.type) && scale === 1 && blob.size <= 2.5 * 1024 * 1024;
      if (alreadyGood) {
        finish(blob);
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((result) => finish(result || null), 'image/jpeg', 0.86);
      } catch {
        finish(null);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      finish(null);
    };
    image.src = objectUrl;
  });
}

function probeDuration(blob) {
  return new Promise((resolve) => {
    let settled = false;
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const done = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(value) && value > 0 ? Math.round(value) : 0);
    };
    const timer = setTimeout(() => done(0), 6000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

function cleanText(value, max = 300) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.slice(0, max);
}

export async function parseAudioFile(file) {
  const fallback = {
    title: titleFromFilename(file.name),
    artist: '',
    album: '',
    genre: '',
    duration: 0,
    year: 0,
    trackNumber: 0,
    coverBlob: null,
    parsed: false,
  };

  let meta = null;
  try {
    if (window.VynlMetadata && typeof window.VynlMetadata.parseBlob === 'function') {
      meta = await window.VynlMetadata.parseBlob(file, { duration: true, skipCovers: false });
    }
  } catch {
    meta = null;
  }

  if (!meta) {
    fallback.duration = await probeDuration(file);
    return fallback;
  }

  const common = meta.common || {};
  const format = meta.format || {};
  let genre = '';
  if (Array.isArray(common.genres) && common.genres.length) {
    genre = common.genres.filter(Boolean).join(', ');
  } else if (Array.isArray(common.genre) && common.genre.length) {
    genre = common.genre.filter(Boolean).join(', ');
  } else if (typeof common.genre === 'string') {
    genre = common.genre;
  }

  let duration = 0;
  if (Number.isFinite(format.duration) && format.duration > 0) {
    duration = Math.round(format.duration);
  }
  if (!duration) duration = await probeDuration(file);

  let year = Number(common.year) || 0;
  if (!year && typeof common.date === 'string') {
    const match = common.date.match(/(\d{4})/);
    if (match) year = Number(match[1]);
  }
  const trackNumber = Number(common.trackNumber) || 0;

  let coverBlob = null;
  const picture = Array.isArray(common.picture) && common.picture.length ? common.picture[0] : null;
  if (picture && picture.data) {
    try {
      const bytes = picture.data instanceof Uint8Array ? picture.data : new Uint8Array(picture.data);
      const type = String(picture.format || 'image/jpeg').replace(/^image\/jpe?g$/i, 'image/jpeg');
      const raw = new Blob([bytes], { type: type.startsWith('image/') ? type : 'image/jpeg' });
      if (raw.size > 0) coverBlob = await normalizeCover(raw);
    } catch {
      coverBlob = null;
    }
  }

  return {
    title: cleanText(common.title, 240) || fallback.title,
    artist: cleanText(common.artist || common.albumartist || common.artists?.join(', '), 200),
    album: cleanText(common.album, 200),
    genre: cleanText(genre, 120),
    duration,
    year: year > 1800 && year < 2200 ? year : 0,
    trackNumber: trackNumber > 0 && trackNumber < 500 ? trackNumber : 0,
    coverBlob,
    parsed: true,
  };
}

function loadCoverUrl(id) {
  if (coverUrlCache.has(id)) return coverUrlCache.get(id);
  const promise = getCover(id)
    .then((blob) => {
      if (!blob) return null;
      return URL.createObjectURL(blob);
    })
    .catch(() => null);
  coverUrlCache.set(id, promise);
  return promise;
}

export function getCoverUrl(id) {
  return loadCoverUrl(id);
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export function getCoverDataUrl(id) {
  if (coverDataCache.has(id)) return coverDataCache.get(id);
  const promise = getCover(id)
    .then((blob) => (blob ? blobToDataUrl(blob) : null))
    .catch(() => null);
  coverDataCache.set(id, promise);
  return promise;
}

export function forgetCover(id) {
  const urlPromise = coverUrlCache.get(id);
  if (urlPromise) {
    urlPromise.then((url) => {
      if (url) URL.revokeObjectURL(url);
    });
  }
  coverUrlCache.delete(id);
  coverDataCache.delete(id);
}

export function clearCoverCache() {
  coverUrlCache.forEach((promise) => {
    promise.then((url) => {
      if (url) URL.revokeObjectURL(url);
    });
  });
  coverUrlCache.clear();
  coverDataCache.clear();
}

export function hydrateCovers(root = document) {
  const images = root.querySelectorAll('img[data-cover-id]:not([data-cover-bound])');
  images.forEach((img) => {
    img.dataset.coverBound = '1';
    const id = img.dataset.coverId;
    if (!id) return;
    loadCoverUrl(id).then((url) => {
      if (!url) {
        img.closest('[data-cover-wrap]')?.classList.add('no-cover');
        return;
      }
      img.onload = () => {
        img.closest('[data-cover-wrap]')?.classList.add('has-cover');
      };
      img.onerror = () => {
        img.closest('[data-cover-wrap]')?.classList.remove('has-cover');
        img.closest('[data-cover-wrap]')?.classList.add('no-cover');
      };
      img.src = url;
    });
  });
}

export function coverHtml(id, hasCover, alt = '', className = '') {
  const safeId = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const img = hasCover
    ? `<img data-cover-id="${safeId}" alt="${alt.replace(/"/g, '&quot;')}" loading="lazy" decoding="async">`
    : '';
  return `<span class="cover ${hasCover ? '' : 'no-cover'} ${className}" data-cover-wrap>
    <span class="cover-ph" aria-hidden="true"><svg viewBox="0 0 24 24" width="42%" height="42%" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3a9 9 0 0 1 9 9"/></svg></span>
    ${img}
  </span>`;
}
