<?php
$duration = $music['duration'] ? gmdate('i:s', (int) $music['duration']) : '--:--';
$addedAt = substr((string) $music['created_at'], 0, 10);
$artistName = $music['artist'] !== '' ? $music['artist'] : 'Artista desconhecido';
?>
<div class="page-head">
  <div>
    <h1>Editar música</h1>
    <p class="sub">Altere os dados da faixa ou remova-a da sua biblioteca.</p>
  </div>
  <a class="btn-ghost" href="/"><?= icon('arrow-left', 16) ?> Biblioteca</a>
</div>

<div class="edit-grid">
  <aside class="edit-side">
    <?php if ($music['cover'] !== ''): ?>
      <img class="edit-cover" src="/<?= htmlspecialchars($music['cover']) ?>" alt="Capa de <?= htmlspecialchars($music['title']) ?>">
    <?php else: ?>
      <div class="edit-cover edit-cover-ph"><?= icon('music', 38) ?></div>
    <?php endif; ?>

    <button class="btn-ghost preview-btn" type="button"
            data-audio="<?= htmlspecialchars($music['file_path']) ?>"
            data-title="<?= htmlspecialchars($music['title']) ?>"
            data-artist="<?= htmlspecialchars($artistName) ?>"
            data-cover="<?= $music['cover'] !== '' ? htmlspecialchars($music['cover']) : '' ?>">
      <?= icon('play', 16) ?> Tocar prévia
    </button>

    <div class="meta-list">
      <div><span>Arquivo</span><strong title="<?= htmlspecialchars($music['original_name']) ?>"><?= htmlspecialchars($music['original_name']) ?></strong></div>
      <div><span>Duração</span><strong><?= $duration ?></strong></div>
      <div><span>Adicionada em</span><strong><?= htmlspecialchars($addedAt) ?></strong></div>
    </div>
  </aside>

  <div class="edit-forms">
    <form class="form-card" method="post" action="/music/<?= (int) $music['id'] ?>/update" enctype="multipart/form-data">
      <h2 class="card-title">Informações</h2>
      <div class="field-row">
        <div class="field">
          <label for="title">Título</label>
          <input class="input" id="title" type="text" name="title" required value="<?= htmlspecialchars($music['title']) ?>">
        </div>
        <div class="field">
          <label for="artist">Artista</label>
          <input class="input" id="artist" type="text" name="artist" value="<?= htmlspecialchars($music['artist']) ?>">
        </div>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="album">Álbum</label>
          <input class="input" id="album" type="text" name="album" value="<?= htmlspecialchars($music['album']) ?>">
        </div>
        <div class="field">
          <label for="genre">Gênero</label>
          <input class="input" id="genre" type="text" name="genre" value="<?= htmlspecialchars($music['genre']) ?>" placeholder="Ex.: Rock, Lo-fi...">
        </div>
      </div>
      <div class="field">
        <label for="cover">Trocar capa <span class="opt">opcional</span></label>
        <input id="cover" type="file" name="cover" accept="image/*">
      </div>
      <label class="check">
        <input type="checkbox" name="favorite" value="1" <?= $music['favorite'] ? 'checked' : '' ?>>
        <span>Marcar como favorita</span>
      </label>
      <div class="form-actions">
        <button class="btn" type="submit"><?= icon('check', 16) ?> Salvar alterações</button>
        <a class="btn-ghost" href="/">Cancelar</a>
      </div>
    </form>

    <form class="form-card danger-card" method="post" action="/music/<?= (int) $music['id'] ?>/delete"
          data-confirm="Excluir esta música e apagar o arquivo de áudio e a capa?">
      <div>
        <h2 class="card-title">Excluir música</h2>
        <p class="sub">Remove o registro e apaga o arquivo de áudio e a capa do disco. Não dá para desfazer.</p>
      </div>
      <button class="btn-danger" type="submit"><?= icon('trash', 16) ?> Excluir</button>
    </form>
  </div>
</div>
