import * as store from './store.js';
import {
  putAudio,
  putCover,
  putFolderHandle,
  getFolderHandle,
  deleteFolderHandle,
} from './db.js';
import { parseAudioFile, isAudioName, makeId } from './media.js';

const MAX_FILE_SIZE = 150 * 1024 * 1024;
const MAX_DEPTH = 16;
const AUTO_SCAN_INTERVAL = 6 * 60 * 60 * 1000;
const CHUNK_SIZE = 4 * 1024 * 1024;

function nativePlugin() {
  const Native = window.VynlNative;
  if (!Native?.Capacitor?.isNativePlatform?.()) return null;
  return Native.LocalMusic || null;
}

export function isNativeFoldersSupported() {
  return Boolean(nativePlugin());
}

export function isWebFoldersSupported() {
  return typeof window.showDirectoryPicker === 'function';
}

export function foldersSupported() {
  return isNativeFoldersSupported() || isWebFoldersSupported();
}

// ---------- Adição de pastas ----------

export async function pickNativeFolder() {
  const plugin = nativePlugin();
  if (!plugin) return { ok: false, error: 'unsupported' };
  try {
    const result = await plugin.pickFolders();
    if (!result || result.cancelled || !result.folder) return { ok: false, cancelled: true };
    const id = makeId();
    const folder = store.addFolder({
      id,
      uri: result.folder.uri,
      name: result.folder.name,
      platform: 'native',
      addedAt: Date.now(),
    });
    return { ok: true, folder };
  } catch (error) {
    console.error('Falha ao escolher pasta', error);
    return { ok: false, error: error?.message || 'Não foi possível escolher a pasta.' };
  }
}

export async function pickWebFolder() {
  if (!isWebFoldersSupported()) return { ok: false, error: 'unsupported' };
  try {
    const handle = await window.showDirectoryPicker({
      id: `vynl-folder-${Date.now().toString(36)}`,
      mode: 'read',
    });
    const id = makeId();
    const handleKey = `folder-${id}`;
    await putFolderHandle(handleKey, handle);
    const folder = store.addFolder({
      id,
      uri: `web:${handleKey}`,
      name: handle.name || 'Músicas',
      platform: 'web',
      handleKey,
      addedAt: Date.now(),
    });
    return { ok: true, folder };
  } catch (error) {
    if (error?.name === 'AbortError') return { ok: false, cancelled: true };
    console.error('Falha ao escolher pasta (web)', error);
    return { ok: false, error: error?.message || 'Não foi possível escolher a pasta.' };
  }
}

export async function pickFolder() {
  if (isNativeFoldersSupported()) return pickNativeFolder();
  if (isWebFoldersSupported()) return pickWebFolder();
  return { ok: false, error: 'unsupported' };
}

// ---------- Acesso e permissões ----------

export async function checkFolderAccess(folder) {
  if (!folder) return { ok: false, needsAuth: false };
  if (folder.platform === 'native') {
    const plugin = nativePlugin();
    if (!plugin) return { ok: false, needsAuth: false };
    try {
      const result = await plugin.hasPersistedAccess({ uri: folder.uri });
      return { ok: Boolean(result?.granted), needsAuth: false };
    } catch {
      return { ok: false, needsAuth: false };
    }
  }
  if (folder.platform === 'web') {
    try {
      const handle = await getFolderHandle(folder.handleKey);
      if (!handle) return { ok: false, needsAuth: false };
      const state = await handle.queryPermission({ mode: 'read' });
      if (state === 'granted') return { ok: true, needsAuth: false };
      if (state === 'prompt') return { ok: false, needsAuth: true };
      return { ok: false, needsAuth: false };
    } catch {
      return { ok: false, needsAuth: false };
    }
  }
  return { ok: false, needsAuth: false };
}

export async function reauthorizeWebFolder(folder) {
  if (folder?.platform !== 'web') return false;
  try {
    const handle = await getFolderHandle(folder.handleKey);
    if (!handle) return false;
    const state = await handle.requestPermission({ mode: 'read' });
    return state === 'granted';
  } catch {
    return false;
  }
}

export async function dropFolderAccess(folder) {
  if (!folder) return;
  try {
    if (folder.platform === 'native') {
      await nativePlugin()?.releaseAccess?.({ uri: folder.uri });
    }
    if (folder.handleKey) await deleteFolderHandle(folder.handleKey);
  } catch (error) {
    console.error('Falha ao liberar acesso à pasta', error);
  }
}

// ---------- Leitura de arquivos (Android) ----------

function base64ToBytes(base64) {
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function readNativeFile(fileEntry) {
  const plugin = nativePlugin();
  if (!plugin) throw new Error('Plugin nativo indisponível.');
  const chunks = [];
  let offset = 0;
  for (;;) {
    const result = await plugin.readFileChunk({
      uri: fileEntry.fileUri,
      offset,
      length: CHUNK_SIZE,
    });
    const bytes = base64ToBytes(result?.base64);
    if (bytes.length) chunks.push(bytes);
    const read = Number(result?.read) || 0;
    offset += read;
    if (result?.eof || read <= 0) break;
  }
  const blob = new Blob(chunks, { type: fileEntry.mimeType || 'application/octet-stream' });
  return new File([blob], fileEntry.name, { type: fileEntry.mimeType || 'application/octet-stream' });
}

// ---------- Varredura web (File System Access API) ----------

async function* walkWebDirectory(dirHandle, prefix, depth) {
  if (depth > MAX_DEPTH) return;
  for await (const [name, handle] of dirHandle.entries()) {
    if (name.startsWith('.')) continue;
    if (handle.kind === 'directory') {
      yield* walkWebDirectory(handle, prefix ? `${prefix}/${name}` : name, depth + 1);
    } else if (isAudioName(name)) {
      yield { handle, name, folderPath: prefix };
    }
  }
}

async function listWebFiles(folder) {
  const handle = await getFolderHandle(folder.handleKey);
  if (!handle) throw new Error('Pasta não encontrada neste navegador.');
  const files = [];
  for await (const entry of walkWebDirectory(handle, '', 0)) {
    files.push(entry);
    if (files.length >= 20000) break;
  }
  return files;
}

// ---------- Importação de um arquivo ----------

async function importFile(file, meta, folder, originLabel = '') {
  const id = makeId();
  await putAudio(id, file);
  let hasCover = false;
  const parsed = await parseAudioFile(file);
  if (parsed.coverBlob) {
    try {
      await putCover(id, parsed.coverBlob);
      hasCover = true;
    } catch (error) {
      console.error('Falha ao salvar capa', error);
    }
  }
  const track = store.addTrack({
    id,
    title: parsed.title,
    artist: parsed.artist,
    album: parsed.album,
    genre: parsed.genre,
    duration: parsed.duration,
    year: parsed.year,
    trackNumber: parsed.trackNumber,
    fileName: file.name,
    mime: file.type || 'audio/mpeg',
    size: file.size,
    createdAt: Date.now(),
    favorite: false,
    hasCover,
    source: 'folder',
    folderId: folder?.id || '',
    folderPath: meta.folderPath || '',
    fileUri: meta.fileUri || '',
    modifiedAt: meta.lastModified || 0,
    originLabel,
  });
  if (!track) throw new Error('Não foi possível registrar a música.');
  return track;
}

function summarize(counters) {
  return {
    found: counters.found,
    imported: counters.imported,
    duplicates: counters.duplicates,
    ignored: counters.ignored,
    failed: counters.failed,
    tooLarge: counters.tooLarge,
  };
}

// ---------- Varredura de uma pasta ----------

export async function scanAndImportFolder(folder, hooks = {}) {
  const { onProgress = null } = hooks;
  if (!folder) return summarize({ found: 0, imported: 0, duplicates: 0, ignored: 0, failed: 0, tooLarge: 0 });
  const access = await checkFolderAccess(folder);
  if (!access.ok) {
    return { ...summarize({ found: 0, imported: 0, duplicates: 0, ignored: 0, failed: 0, tooLarge: 0 }), access: access.needsAuth ? 'needs-auth' : 'no-access' };
  }

  const counters = { found: 0, imported: 0, duplicates: 0, ignored: 0, failed: 0, tooLarge: 0 };
  const entries = [];

  try {
    if (folder.platform === 'native') {
      const plugin = nativePlugin();
      const result = await plugin.scanFolder({ uri: folder.uri });
      const files = Array.isArray(result?.files) ? result.files : [];
      files.forEach((file) => {
        entries.push({
          name: file.name,
          size: Number(file.size) || 0,
          folderPath: String(file.folderPath || ''),
          fileUri: String(file.uri || ''),
          lastModified: Number(file.lastModified) || 0,
          mimeType: String(file.mimeType || ''),
        });
      });
      if (result?.folder?.name && result.folder.name !== folder.name) {
        store.updateFolder(folder.id, { name: result.folder.name });
      }
    } else if (folder.platform === 'web') {
      const webFiles = await listWebFiles(folder);
      webFiles.forEach((entry) => {
        entries.push({
          name: entry.name,
          size: 0,
          folderPath: entry.folderPath,
          fileUri: store.webFileKey(folder.id, entry.folderPath ? `${entry.folderPath}/${entry.name}` : entry.name),
          lastModified: 0,
          mimeType: '',
          webHandle: entry.handle,
        });
      });
    }
  } catch (error) {
    console.error('Falha ao varrer pasta', folder.name, error);
    return { ...summarize(counters), error: error?.message || 'Falha ao ler a pasta.' };
  }

  counters.found = entries.length;
  const total = entries.length;

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (onProgress) onProgress({ done: index, total, fileName: entry.name, phase: 'scan' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      if (store.isIgnored(entry.fileUri)) {
        counters.ignored += 1;
        continue;
      }
      if (store.findByFileUri(entry.fileUri)) {
        counters.duplicates += 1;
        continue;
      }
      if (entry.webHandle) {
        const file = await entry.webHandle.getFile();
        if (file.size > MAX_FILE_SIZE) {
          counters.tooLarge += 1;
          continue;
        }
        if (store.findDuplicate(file.name, file.size)) {
          counters.duplicates += 1;
          continue;
        }
        await importFile(file, { folderPath: entry.folderPath, fileUri: entry.fileUri }, folder);
        counters.imported += 1;
        continue;
      }
      if (entry.size > MAX_FILE_SIZE) {
        counters.tooLarge += 1;
        continue;
      }
      if (store.findDuplicate(entry.name, entry.size)) {
        counters.duplicates += 1;
        continue;
      }
      const file = await readNativeFile(entry);
      await importFile(
        file,
        { folderPath: entry.folderPath, fileUri: entry.fileUri, lastModified: entry.lastModified },
        folder
      );
      counters.imported += 1;
    } catch (error) {
      console.error('Falha ao importar arquivo da pasta', entry.name, error);
      counters.failed += 1;
    }
  }

  if (onProgress) onProgress({ done: total, total, fileName: '', phase: 'done' });
  store.updateFolder(folder.id, { lastScanAt: Date.now() });
  return summarize(counters);
}

export async function rescanAllFolders(hooks = {}) {
  const folders = store.getFolders();
  const results = [];
  for (const folder of folders) {
    // eslint-disable-next-line no-await-in-loop
    const summary = await scanAndImportFolder(folder, hooks);
    results.push({ folder, summary });
  }
  const totals = results.reduce(
    (acc, item) => {
      acc.imported += item.summary.imported || 0;
      acc.found += item.summary.found || 0;
      acc.failed += item.summary.failed || 0;
      return acc;
    },
    { imported: 0, found: 0, failed: 0 }
  );
  return { results, totals };
}

// ---------- Varredura automática na abertura ----------

export async function maybeAutoScanFolders() {
  const settings = store.getSettings();
  if (!settings.autoScanFolders) return null;
  const folders = store.getFolders();
  if (!folders.length) return null;
  const now = Date.now();
  const due = folders.filter(
    (folder) => !folder.lastScanAt || now - folder.lastScanAt > AUTO_SCAN_INTERVAL
  );
  if (!due.length) return null;
  return rescanAllFolders({});
}

export function formatScanSummary(summary) {
  if (!summary) return '';
  const parts = [];
  if (summary.imported) parts.push(`${summary.imported} nova(s)`);
  if (summary.duplicates) parts.push(`${summary.duplicates} já existiam`);
  if (summary.ignored) parts.push(`${summary.ignored} ignorada(s)`);
  if (summary.tooLarge) parts.push(`${summary.tooLarge} grande(s)`);
  if (summary.failed) parts.push(`${summary.failed} com falha`);
  return parts.length ? parts.join(' · ') : 'nenhuma novidade';
}