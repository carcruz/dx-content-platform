# syntax=docker/dockerfile:1.7
# PLACEHOLDER (Wave 0): a minimal, healthy stand-in so the stack and the test
# harness can run before Drupal lands. Replaced entirely by spec S02
# (docs/specs/S02-cms-image-install.md).
FROM php:8.3.36-apache-trixie

LABEL org.opencontainers.image.source="https://github.com/carcruz/dx-content-platform" \
      org.opencontainers.image.description="Knowledge Hub CMS (placeholder)"

# Listen on an unprivileged port so Apache can run as www-data.
RUN sed -ri 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
 && sed -ri 's/<VirtualHost \*:80>/<VirtualHost *:8080>/' /etc/apache2/sites-available/000-default.conf \
 && echo 'Alias /health /var/www/html/health.php' > /etc/apache2/conf-enabled/health.conf

COPY --chown=root:root placeholder/ /var/www/html/

USER www-data
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD curl -fsS http://localhost:8080/health || exit 1
