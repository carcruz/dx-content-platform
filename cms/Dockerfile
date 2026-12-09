# syntax=docker/dockerfile:1.7
# Knowledge Hub CMS: Drupal 11, headless (spec S02, decision D10).
#
# Stages:
#   ext-build  compiles the PHP extensions Drupal needs (has compilers and -dev headers)
#   base       PHP + Apache runtime: compiled extensions, runtime libraries only, no compilers
#   vendor     base + the Composer binary: installs the locked, production-only dependencies
#   runtime    base + the built application. No Composer, no dev dependencies, no build tools.
#
# Composer runs on the same PHP build as production (not inside composer:2.9.8, which ships
# a different PHP and none of gd/intl), so platform checks are real and the lockfile matches
# what runs. The pinned composer:2.9.8 image is only the source of the Composer binary.

ARG PHP_IMAGE=php:8.3.36-apache-trixie

# ---------------------------------------------------------------------------
FROM ${PHP_IMAGE} AS ext-build
# Distro packages follow the pinned base image's Debian release; pinning each
# apt version would break on every security update (hence DL3008 ignored).
# hadolint ignore=DL3008
RUN apt-get update \
 && apt-get upgrade -y \
 && apt-get install -y --no-install-recommends \
      libfreetype6-dev libicu-dev libjpeg62-turbo-dev libpng-dev libwebp-dev libzip-dev \
 && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
 && docker-php-ext-install -j"$(nproc)" gd intl pdo_mysql zip \
 && rm -rf /var/lib/apt/lists/*

# ---------------------------------------------------------------------------
FROM ${PHP_IMAGE} AS base
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
# Runtime shared libraries for the compiled extensions, the MariaDB client (Drush
# uses it for sql:* commands) and nothing else. The base image ships the
# compilers used by docker-php-ext-install ($PHPIZE_DEPS): purge them here so
# the final image carries no build tools (AC-S02-05). $PHPIZE_DEPS is a
# space-separated package list, so it is word-split on purpose (SC2086).
# hadolint ignore=DL3008,SC2086
RUN apt-get update \
 && apt-get upgrade -y \
 && apt-get install -y --no-install-recommends \
      libfreetype6 libicu76 libjpeg62-turbo libpng16-16t64 libwebp7 libzip5 mariadb-client \
 && apt-get purge -y --auto-remove ${PHPIZE_DEPS} \
 && rm -rf /var/lib/apt/lists/* /usr/src/php.tar.xz*

COPY --from=ext-build /usr/local/lib/php/extensions/ /usr/local/lib/php/extensions/
COPY --from=ext-build /usr/local/etc/php/conf.d/ /usr/local/etc/php/conf.d/
COPY docker/php/ /usr/local/etc/php/conf.d/
COPY docker/apache/drupal.conf /etc/apache2/sites-available/000-default.conf

# Apache on an unprivileged port so it runs as www-data; Drupal needs mod_rewrite.
# The last line fails the build if a required PHP extension did not load
# (single quotes on purpose: it is PHP code, not shell, hence SC2016).
# hadolint ignore=SC2016
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
 && sed -ri 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
 && a2enmod rewrite headers expires >/dev/null \
 && php -r 'foreach (["gd", "intl", "pdo_mysql", "zip", "Zend OPcache"] as $e) { if (!extension_loaded($e)) { fwrite(STDERR, "missing $e\n"); exit(1); } }'

WORKDIR /var/www/html

# ---------------------------------------------------------------------------
FROM base AS vendor
COPY --from=composer:2.9.8 /usr/bin/composer /usr/local/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1 COMPOSER_NO_INTERACTION=1
# Manifests first: this layer (the slow one) is reused until the lockfile changes (AC-S02-07).
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-progress --no-autoloader --no-scripts
# Scaffolding and the optimized autoloader need the project files.
COPY web/ web/
RUN composer install --no-dev --prefer-dist --no-progress --optimize-autoloader \
 && rm -rf /root/.composer

# ---------------------------------------------------------------------------
# Tooling image for CI and local checks only (phpcs, PHPUnit kernel tests):
#   docker build --target dev -t cms-dev cms/
# Never shipped: the runtime stage below does not build on it.
FROM vendor AS dev
COPY phpcs.xml.dist phpunit.xml.dist ./
RUN composer install --prefer-dist --no-progress
ENV PATH="/var/www/html/vendor/bin:${PATH}"

# ---------------------------------------------------------------------------
FROM base AS runtime
LABEL org.opencontainers.image.source="https://github.com/carcruz/dx-content-platform" \
      org.opencontainers.image.description="Knowledge Hub CMS (Drupal 11, headless)" \
      org.opencontainers.image.licenses="GPL-2.0-or-later"

ENV PATH="/var/www/html/vendor/bin:${PATH}" \
    DRUSH_OPTIONS_URI="http://localhost:8080"

# Application code is owned by root and read-only for Apache. Only the
# mount points for the named volumes (public files, private files, OAuth keys)
# belong to www-data, so fresh volumes inherit that ownership.
COPY --from=vendor /var/www/html/ /var/www/html/
COPY config/ config/
COPY scripts/ scripts/
COPY docker/init.sh /usr/local/bin/cms-init
RUN mkdir -p web/sites/default/files /var/www/private /var/www/keys \
 && chown www-data:www-data web/sites/default/files /var/www/private /var/www/keys \
 && chmod 0700 /var/www/keys \
 && chmod 0755 /usr/local/bin/cms-init

USER www-data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=180s --retries=5 \
  CMD curl -fsS http://localhost:8080/health || exit 1
ENTRYPOINT ["/usr/local/bin/cms-init"]
CMD ["apache2-foreground"]
