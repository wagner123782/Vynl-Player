FROM php:8.4-cli

ENV HOME=/tmp \
    PHP_CLI_SERVER_WORKERS=4

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        ffmpeg \
        python3 \
    && rm -rf /var/lib/apt/lists/* \
    && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
        -o /usr/local/bin/yt-dlp \
    && chmod a+rx /usr/local/bin/yt-dlp

RUN groupadd --gid 1000 app \
    && useradd --uid 1000 --gid 1000 --create-home --shell /bin/sh app

COPY docker/php.ini /usr/local/etc/php/conf.d/zz-vynl.ini
COPY --chown=app:app . /app

WORKDIR /app

RUN chmod +x docker/entrypoint.sh \
    && mkdir -p database public/musics public/covers public/backgrounds public/floats \
    && chown -R app:app database public/musics public/covers public/backgrounds public/floats

USER app

EXPOSE 8000

ENTRYPOINT ["/app/docker/entrypoint.sh"]
CMD ["php", "-S", "0.0.0.0:8000", "-t", "public", "public/index.php"]
