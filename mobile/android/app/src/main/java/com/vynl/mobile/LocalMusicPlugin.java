package com.vynl.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Acesso às pastas de música do aparelho via Storage Access Framework (SAF).
 *
 * - pickFolders: abre o seletor de pastas do Android e persiste a permissão de leitura.
 * - scanFolder: percorre a pasta (e subpastas) e lista os arquivos de áudio compatíveis.
 * - readFileChunk: lê um trecho de um arquivo (base64) para copiar para a biblioteca do app.
 * - deleteDocument: exclui um arquivo original (somente se o usuário tiver dado permissão de escrita).
 * - hasPersistedAccess / releaseAccess: consulta e libera permissões persistidas.
 */
@CapacitorPlugin(name = "LocalMusic")
public class LocalMusicPlugin extends Plugin {

    private static final String CALLBACK_PICK = "pickFoldersCallback";
    private static final int DEFAULT_CHUNK = 4 * 1024 * 1024;
    private static final int MAX_CHUNK = 16 * 1024 * 1024;
    private static final int MAX_DEPTH = 16;
    private static final int MAX_FILES = 20000;

    private static final Set<String> AUDIO_EXTENSIONS = new HashSet<>(Arrays.asList(
        "mp3", "mp4", "m4a", "m4b", "aac", "flac", "wav", "ogg", "oga", "opus",
        "webm", "weba", "aiff", "aif", "wma", "mp1", "mp2", "mka"
    ));

    // ---------- Escolha de pastas ----------

    @PluginMethod
    public void pickFolders(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addCategory(Intent.CATEGORY_DEFAULT);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        intent.addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try {
            startActivityForResult(call, intent, CALLBACK_PICK);
        } catch (ActivityNotFoundException error) {
            call.reject("O seletor de pastas não está disponível neste aparelho.");
        }
    }

    @ActivityCallback
    private void pickFoldersCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        ContentResolver resolver = getActivity().getContentResolver();
        try {
            try {
                resolver.takePersistableUriPermission(
                    treeUri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                );
            } catch (SecurityException ignored) {
                resolver.takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
        } catch (SecurityException ignored) {
            // A permissão pode já ter sido persistida anteriormente.
        }
        JSObject folder = new JSObject();
        folder.put("uri", treeUri.toString());
        folder.put("name", getDisplayName(resolver, treeUri));
        call.resolve(new JSObject().put("folder", folder));
    }

    // ---------- Varredura ----------

    @PluginMethod
    public void scanFolder(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null || uriString.trim().isEmpty()) {
            call.reject("Informe a pasta (uri) para varredura.");
            return;
        }
        Uri treeUri = Uri.parse(uriString);
        ContentResolver resolver = getActivity().getContentResolver();
        JSArray files = new JSArray();
        int[] counter = new int[]{0};
        try {
            String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
            if (rootDocId == null) {
                call.reject("A pasta não é mais válida. Adicione-a novamente.");
                return;
            }
            String rootName = getDisplayName(resolver, treeUri);
            walkDirectory(resolver, treeUri, rootDocId, "", files, counter, 0);
            JSObject folder = new JSObject();
            folder.put("uri", uriString);
            folder.put("name", rootName);
            JSObject result = new JSObject();
            result.put("folder", folder);
            result.put("files", files);
            result.put("truncated", counter[0] >= MAX_FILES);
            call.resolve(result);
        } catch (SecurityException error) {
            call.reject("Sem permissão de acesso a esta pasta. Adicione-a novamente.");
        } catch (Exception error) {
            call.reject("Falha ao ler a pasta: " + error.getMessage());
        }
    }

    private void walkDirectory(
        ContentResolver resolver,
        Uri treeUri,
        String docId,
        String relativePath,
        JSArray files,
        int[] counter,
        int depth
    ) {
        if (depth > MAX_DEPTH || counter[0] >= MAX_FILES) return;
        Uri childrenUri;
        try {
            childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
        } catch (Exception error) {
            return;
        }
        String[] projection = new String[]{
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED,
        };
        try (Cursor cursor = resolver.query(childrenUri, projection, null, null, null)) {
            if (cursor == null) return;
            int idIndex = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameIndex = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int mimeIndex = cursor.getColumnIndexOrThrow(DocumentsContract.Document.COLUMN_MIME_TYPE);
            int sizeIndex = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_SIZE);
            int modifiedIndex = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);
            while (cursor.moveToNext()) {
                String childId = cursor.getString(idIndex);
                String name = cursor.getString(nameIndex);
                String mime = cursor.getString(mimeIndex);
                long size = sizeIndex >= 0 && !cursor.isNull(sizeIndex) ? cursor.getLong(sizeIndex) : -1;
                long modified = modifiedIndex >= 0 && !cursor.isNull(modifiedIndex) ? cursor.getLong(modifiedIndex) : 0;
                if (childId == null || name == null || name.startsWith(".")) continue;
                boolean isDirectory =
                    DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)
                        || (mime == null && childId.contains(":"));
                String childRelative = relativePath.isEmpty() ? name : relativePath + "/" + name;
                if (isDirectory) {
                    walkDirectory(resolver, treeUri, childId, childRelative, files, counter, depth + 1);
                } else if (counter[0] < MAX_FILES && isAudio(mime, name)) {
                    if (size < 0) size = queryFileSize(resolver, treeUri, childId);
                    if (size <= 0) continue;
                    Uri documentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId);
                    JSObject file = new JSObject();
                    file.put("uri", documentUri.toString());
                    file.put("name", name);
                    file.put("folderPath", relativePath);
                    file.put("relativePath", childRelative);
                    file.put("size", size);
                    file.put("lastModified", modified);
                    file.put("mimeType", mime == null ? "" : mime);
                    files.put(file);
                    counter[0] += 1;
                }
            }
        } catch (SecurityException ignored) {
            // Subpasta sem permissão: segue o tour sem interromper a varredura.
        } catch (Exception ignored) {
            // Falha pontual em uma pasta: não interrompe a varredura inteira.
        }
    }

    private boolean isAudio(String mime, String name) {
        if (mime != null && mime.toLowerCase(Locale.ROOT).startsWith("audio/")) return true;
        String lower = name.toLowerCase(Locale.ROOT);
        int dot = lower.lastIndexOf('.');
        if (dot < 0 || dot == lower.length() - 1) return false;
        return AUDIO_EXTENSIONS.contains(lower.substring(dot + 1));
    }

    private long queryFileSize(ContentResolver resolver, Uri treeUri, String docId) {
        try {
            Uri documentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            try (Cursor cursor = resolver.query(documentUri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int index = cursor.getColumnIndex(OpenableColumns.SIZE);
                    if (index >= 0 && !cursor.isNull(index)) return cursor.getLong(index);
                }
            }
        } catch (Exception ignored) {
            // Sem tamanho disponível.
        }
        return 0;
    }

    private String getDisplayName(ContentResolver resolver, Uri uri) {
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int index = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (index >= 0 && !cursor.isNull(index)) {
                    String name = cursor.getString(index);
                    if (name != null && !name.trim().isEmpty()) return name.trim();
                }
            }
        } catch (Exception ignored) {
            // Usa o último trecho do uri como nome.
        }
        String value = uri.toString();
        int slash = value.lastIndexOf('/');
        return slash >= 0 && slash < value.length() - 1 ? value.substring(slash + 1) : "Músicas";
    }

    // ---------- Leitura de arquivos ----------

    @PluginMethod
    public void readFileChunk(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null || uriString.trim().isEmpty()) {
            call.reject("Informe o arquivo (uri) para leitura.");
            return;
        }
        Long offsetValue = call.getLong("offset");
        long offset = offsetValue == null ? 0 : Math.max(0, offsetValue);
        Integer lengthValue = call.getInt("length");
        int length = lengthValue == null ? DEFAULT_CHUNK : Math.max(1024, Math.min(MAX_CHUNK, lengthValue));
        Uri uri = Uri.parse(uriString);
        try (InputStream input = getActivity().getContentResolver().openInputStream(uri)) {
            if (input == null) {
                call.reject("Não foi possível abrir o arquivo.");
                return;
            }
            long skipped = 0;
            while (skipped < offset) {
                long step = input.skip(offset - skipped);
                if (step <= 0) break;
                skipped += step;
            }
            byte[] buffer = new byte[length];
            int read = 0;
            while (read < length) {
                int current = input.read(buffer, read, length - read);
                if (current < 0) break;
                read += current;
            }
            byte[] data = read == length ? buffer : Arrays.copyOf(buffer, read);
            JSObject result = new JSObject();
            result.put("base64", Base64.encodeToString(data, Base64.NO_WRAP));
            result.put("read", read);
            result.put("eof", read < length);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Falha ao ler o arquivo: " + error.getMessage());
        }
    }

    // ---------- Exclusão e permissões ----------

    @PluginMethod
    public void deleteDocument(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null || uriString.trim().isEmpty()) {
            call.reject("Informe o arquivo (uri) para exclusão.");
            return;
        }
        Uri uri = Uri.parse(uriString);
        try {
            int rows = getActivity().getContentResolver().delete(uri, null, null);
            call.resolve(new JSObject().put("deleted", rows > 0));
        } catch (SecurityException error) {
            JSObject result = new JSObject();
            result.put("deleted", false);
            result.put("error", "no-write-permission");
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Falha ao excluir o arquivo: " + error.getMessage());
        }
    }

    @PluginMethod
    public void hasPersistedAccess(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null || uriString.trim().isEmpty()) {
            call.resolve(new JSObject().put("granted", false));
            return;
        }
        Uri uri = Uri.parse(uriString);
        boolean granted = false;
        for (UriPermission permission : getContext().getContentResolver().getPersistedUriPermissions()) {
            if (permission.isReadPermission() && uri.equals(permission.getUri())) {
                granted = true;
                break;
            }
        }
        call.resolve(new JSObject().put("granted", granted));
    }

    @PluginMethod
    public void releaseAccess(PluginCall call) {
        String uriString = call.getString("uri");
        if (uriString == null || uriString.trim().isEmpty()) {
            call.resolve();
            return;
        }
        Uri uri = Uri.parse(uriString);
        try {
            getContext()
                .getContentResolver()
                .releasePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                );
        } catch (Exception ignored) {
            // Permissão já liberada ou inexistente.
        }
        call.resolve();
    }
}