#!/bin/sh
set -eu

mkdir -p /app/database /app/public/musics /app/public/covers /app/public/backgrounds /app/public/floats

if [ ! -f /app/database/biblioteca.sqlite ]; then
    echo "Banco não encontrado; criando a partir de database/schema.sql e public/musics..."
    php /app/database/seed.php
fi

exec "$@"
