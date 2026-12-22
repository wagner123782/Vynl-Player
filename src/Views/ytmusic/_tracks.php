<?php
/** @var array<int, array> $tracks */
/** @var array<string, bool> $likedIds */
require_once __DIR__ . '/_helpers.php';

$tracks = $tracks ?? [];
$likedIds = $likedIds ?? [];
$playlistId = $playlistId ?? null;
$listId = $listId ?? '';
$showViews = $showViews ?? false;
$emptyText = $emptyText ?? 'Nenhuma música por aqui ainda.';

if ($tracks === []) {
    echo '<p class="ytm-muted">' . htmlspecialchars($emptyText) . '</p>';
    return;
}
?>
<div class="ytm-list"<?= $listId !== '' ? ' data-ytm-list="' . htmlspecialchars($listId) . '"' : '' ?>>
  <?php foreach ($tracks as $track): ?>
    <?php
    $vId = (string) $track['id'];
    $liked = isset($likedIds[$vId]);
    $artist = $track['artist'] !== '' ? $track['artist'] : 'Artista desconhecido';
    $dur = (int) ($track['duration'] ?? 0);
    $views = (int) ($track['views'] ?? 0);
    ?>
    <div class="ytm-track"<?= ytm_track_attrs($track, $likedIds) ?>>
      <button class="ytm-track-play" type="button" data-ytm-play aria-label="Tocar <?= htmlspecialchars($track['title']) ?>">
        <?= icon('play', 16) ?><?= icon('pause', 16) ?>
      </button>
      <img class="ytm-track-cover" src="<?= htmlspecialchars(ytm_thumb($vId)) ?>" alt="" loading="lazy"
           onerror="this.onerror=null;this.src='<?= htmlspecialchars(ytm_thumb($vId, 'hqdefault')) ?>'">
      <div class="ytm-track-text">
        <span class="ytm-track-title"><?= htmlspecialchars($track['title']) ?></span>
        <span class="ytm-track-artist">
          <?= htmlspecialchars($artist) ?>
          <?php if ($showViews && $views > 0): ?> · <?= htmlspecialchars(ytm_fmt_num($views)) ?> visualizações<?php endif; ?>
        </span>
      </div>
      <span class="ytm-track-duration"><?= ytm_fmt_dur($dur) ?></span>
      <div class="ytm-track-actions">
        <button class="icon-btn ytm-act<?= $liked ? ' is-fav' : '' ?>" type="button" data-ytm-like
                aria-label="<?= $liked ? 'Remover das curtidas' : 'Curtir' ?>"
                title="<?= $liked ? 'Remover das curtidas' : 'Curtir' ?>"><?= icon('heart', 16) ?></button>
        <button class="icon-btn ytm-act" type="button" data-ytm-add
                aria-label="Adicionar à playlist" title="Adicionar à playlist"><?= icon('plus', 16) ?></button>
        <a class="icon-btn ytm-act" href="/ytmusic/watch/<?= htmlspecialchars($vId) ?>" data-ytm-watch
           aria-label="Assistir vídeo" title="Assistir vídeo"><?= icon('video', 16) ?></a>
        <?php if ($playlistId !== null): ?>
          <button class="icon-btn ytm-act" type="button" data-ytm-remove-playlist
                  data-ytm-playlist-id="<?= (int) $playlistId ?>" aria-label="Remover da playlist"
                  title="Remover da playlist"><?= icon('x', 16) ?></button>
        <?php endif; ?>
      </div>
    </div>
  <?php endforeach; ?>
</div>
