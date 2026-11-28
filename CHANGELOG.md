# Changelog

Toutes les modifications notables du projet. Format : date — résumé.

## [Unreleased] — 2026-11-28 (session téléphone, sans Supabase)

### Added
- Squelette du projet : structure de dossiers, `.gitignore` (secrets, `.env`, exports, bases locales), `README.md`, ce fichier.
- Choix technique : site statique sans build (HTML + modules ES + CSS), publié par GitHub Pages.
- Workflow `deploy.yml` : tests → construction de `_site/` → publication GitHub Pages (aucun secret requis).
- Workflow `keep-alive.yml` : écrit mais **désactivé** jusqu'à l'existence de Supabase.
- Garde-fous : `tools/build-site.sh` refuse de publier une clé `service_role` ; `tools/check-no-secrets.sh`.
- Nom du dépôt : `math-fahchouch` (base GitHub Pages `/math-fahchouch/`).
