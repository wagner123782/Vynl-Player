<div class="page-head">
  <div>
    <h1>Enviar música</h1>
    <p class="sub">Adicione um arquivo de áudio à sua biblioteca. Se deixar os campos em branco, título, artista, álbum, gênero, duração e capa são lidos do próprio arquivo.</p>
  </div>
  <a class="btn-ghost" href="/"><?= icon('arrow-left', 16) ?> Biblioteca</a>
</div>

<form class="form-card" method="post" action="/upload" enctype="multipart/form-data">
  <label class="dropzone" id="dropzone">
    <span class="dropzone-icon"><?= icon('upload', 20) ?></span>
    <strong>Arraste seu arquivo aqui</strong>
    <small>ou clique para escolher · MP3, WAV, OGG ou M4A · até 100 MB</small>
    <small class="dropzone-file" id="audio-name" aria-live="polite"></small>
    <input type="file" id="audio-input" name="audio" accept=".mp3,.wav,.ogg,.m4a,audio/*" hidden>
  </label>

  <div class="field-row">
    <div class="field">
      <label for="title">Título</label>
      <input class="input" id="title" type="text" name="title" placeholder="Vem do arquivo">
    </div>
    <div class="field">
      <label for="artist">Artista</label>
      <input class="input" id="artist" type="text" name="artist" placeholder="Vem do arquivo">
    </div>
  </div>
  <div class="field-row">
    <div class="field">
      <label for="album">Álbum</label>
      <input class="input" id="album" type="text" name="album" placeholder="Opcional">
    </div>
    <div class="field">
      <label for="genre">Gênero</label>
      <input class="input" id="genre" type="text" name="genre" placeholder="Ex.: Rock, Lo-fi, MPB...">
    </div>
  </div>
  <div class="field">
    <label for="cover">Capa <span class="opt">opcional</span></label>
    <input id="cover" type="file" name="cover" accept="image/*">
    <small class="help">Se não enviar, tentamos extrair a capa embutida no áudio.</small>
  </div>

  <div class="form-actions">
    <button class="btn" type="submit"><?= icon('upload', 16) ?> Enviar para a biblioteca</button>
    <a class="btn-ghost" href="/">Cancelar</a>
  </div>
</form>
<script src="/js/upload.js"></script>
