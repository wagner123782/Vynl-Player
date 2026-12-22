<?php
/** @var array{id:int, name:string, item_count:int, total_duration:int, covers:array<int,string>} $card */
require_once __DIR__ . '/_helpers.php';

$covers = array_slice($card['covers'] ?? [], 0, 4);
$total = ytm_fmt_total_dur((int) ($card['total_duration'] ?? 0));
?>
<a class="ytm-pl-card" href="/ytmusic/p/<?= (int) $card['id'] ?>" data-ytm-nav>
  <div class="ytm-pl-mosaic" data-covers="<?= count($covers) ?>">
    <?php if ($covers): ?>
      <?php foreach ($covers as $videoId): ?>
        <img src="<?= htmlspecialchars(ytm_thumb((string) $videoId)) ?>" alt="" loading="lazy"
             onerror="this.onerror=null;this.src='<?= htmlspecialchars(ytm_thumb((string) $videoId, 'hqdefault')) ?>'">
      <?php endforeach; ?>
    <?php else: ?>
      <span class="ytm-pl-empty"><?= icon('music', 28) ?></span>
    <?php endif; ?>
  </div>
  <strong><?= htmlspecialchars($card['name']) ?></strong>
  <span>
    <?= (int) $card['item_count'] ?> <?= (int) $card['item_count'] === 1 ? 'faixa' : 'faixas' ?>
    <?php if ($total !== ''): ?> · <?= htmlspecialchars($total) ?><?php endif; ?>
  </span>
</a>
