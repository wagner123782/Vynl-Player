import { isAudioName } from './media.js';

// ---------- YouTube (somente busca via API oficial; sem extração de áudio) ----------

export function youtubeSearchUrl(query) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(String(query || ''))}`;
}

export function youtubeWatchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(String(videoId || ''))}`;
}

function parseIsoDuration(value) {
  const match = String(value || '').match(/^P(?:([\d.]+)D)?T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?$/);
  if (!match) return 0;
  const days = Number(match[1]) || 0;
  const hours = Number(match[2]) || 0;
  const minutes = Number(match[3]) || 0;
  const seconds = Number(match[4]) || 0;
  return Math.round(days * 86400 + hours * 3600 + minutes * 60 + seconds);
}

export async function searchYouTube(query, apiKey) {
  const clean = String(query || '').trim();
  if (!clean) throw new Error('Digite o que você quer buscar.');
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('no-key');

  const searchUrl =
    'https://www.googleapis.com/youtube/v3/search' +
    `?part=snippet&type=video&videoCategoryId=10&maxResults=25&q=${encodeURIComponent(clean)}&key=${encodeURIComponent(key)}`;
  const searchRes = await fetch(searchUrl);
  if (!searchRes.ok) {
    let detail = '';
    try {
      const body = await searchRes.json();
      detail = body?.error?.message || '';
    } catch {
      /* ignora */
    }
    if (searchRes.status === 400 || searchRes.status === 403) {
      throw new Error(detail || 'Chave da API do YouTube inválida ou sem permissão para a busca.');
    }
    throw new Error(`Falha na busca do YouTube (${searchRes.status}).`);
  }
  const searchData = await searchRes.json();
  const items = Array.isArray(searchData.items) ? searchData.items : [];
  const videoIds = items.map((item) => item?.id?.videoId).filter(Boolean);

  const detailsById = new Map();
  if (videoIds.length) {
    try {
      const detailsUrl =
        'https://www.googleapis.com/youtube/v3/videos' +
        `?part=contentDetails,statistics&id=${videoIds.join(',')}&key=${encodeURIComponent(key)}`;
      const detailsRes = await fetch(detailsUrl);
      if (detailsRes.ok) {
        const detailsData = await detailsRes.json();
        (detailsData.items || []).forEach((item) => {
          detailsById.set(item.id, {
            duration: parseIsoDuration(item?.contentDetails?.duration),
            views: Number(item?.statistics?.viewCount) || 0,
          });
        });
      }
    } catch {
      // Duração/visualizações são opcionais.
    }
  }

  return items.map((item) => {
    const snippet = item?.snippet || {};
    const details = detailsById.get(item?.id?.videoId) || {};
    const thumbnails = snippet.thumbnails || {};
    const thumb = thumbnails.high?.url || thumbnails.medium?.url || thumbnails.default?.url || '';
    return {
      videoId: String(item?.id?.videoId || ''),
      title: String(snippet.title || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#39;/g, "'"),
      channel: String(snippet.channelTitle || ''),
      thumbnail: thumb,
      duration: details.duration || 0,
      views: details.views || 0,
      publishedAt: String(snippet.publishedAt || ''),
      watchUrl: youtubeWatchUrl(item?.id?.videoId),
    };
  });
}

// ---------- Internet Archive (fonte que permite download legal) ----------

function sanitizeSolrQuery(value) {
  return String(value || '')
    .replace(/[+\-&&||!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function searchArchive(query) {
  const clean = sanitizeSolrQuery(query);
  if (!clean) throw new Error('Digite o que você quer buscar.');
  const solr = `mediatype:(audio) AND (${clean})`;
  const url =
    'https://archive.org/advancedsearch.php' +
    `?q=${encodeURIComponent(solr)}` +
    '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=year' +
    '&fl%5B%5D=licenseurl&fl%5B%5D=downloads&fl%5B%5D=mediatype' +
    '&rows=20&page=1&output=json';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha na busca no Internet Archive (${res.status}).`);
  const data = await res.json();
  const docs = data?.response?.docs || [];
  return docs.map((doc) => ({
    identifier: String(doc.identifier || ''),
    title: String(doc.title || doc.identifier || 'Sem título'),
    creator: Array.isArray(doc.creator) ? doc.creator.join(', ') : String(doc.creator || ''),
    year: doc.year ? String(doc.year) : '',
    licenseUrl: String(doc.licenseurl || ''),
    downloads: Number(doc.downloads) || 0,
  }));
}

export async function archiveItemInfo(identifier) {
  const url = `https://archive.org/metadata/${encodeURIComponent(identifier)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar os arquivos do item (${res.status}).`);
  const data = await res.json();
  const meta = data?.metadata || {};
  const files = (Array.isArray(data?.files) ? data.files : [])
    .filter((file) => file && file.name && isAudioName(file.name))
    .map((file) => ({
      name: String(file.name),
      size: Number(file.size) || 0,
      format: String(file.format || file.name.split('.').pop()?.toUpperCase() || ''),
      length: Number(file.length) || 0,
      title: String(file.title || ''),
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(file.name)}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return {
    title: String(meta.title || ''),
    creator: meta.creator || '',
    year: meta.year ? String(meta.year) : '',
    licenseUrl: String(meta.licenseurl || ''),
    rights: String(meta.rights || ''),
    files,
  };
}

export async function downloadArchiveFile(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha no download (${res.status}).`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (res.body && typeof res.body.getReader === 'function' && onProgress) {
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      // eslint-disable-next-line no-await-in-loop
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onProgress({ received, total });
    }
    const blob = new Blob(chunks, { type: res.headers.get('content-type') || 'application/octet-stream' });
    if (blob.size === 0) throw new Error('Arquivo vazio.');
    return blob;
  }
  const blob = await res.blob();
  if (!blob.size) throw new Error('Arquivo vazio.');
  return blob;
}