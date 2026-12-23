# Sibylle

Jeu de pronostics pour les rédactions : on pronostique, on mise des lauriers et on se classe par saison.

- Spécification, plan et tâches : `specs/001-sibylle-v1/`
- Lancer et valider l'appli : `specs/001-sibylle-v1/quickstart.md`
- Serveur (Python, FastAPI) : `backend/` ; interface (React) : `frontend/` ; site vitrine (une page
  HTML et CSS) : `site/` ; hébergement : `deploy/`

## Démarrer en local

Prérequis : Docker avec Compose, Python 3.14 avec uv, Node.js 24 ou plus avec npm.

```bash
make setup   # première fois : deploy/.env, dépendances, base, migrations, données de démo
make dev     # serveur, worker et interface ensemble ; Ctrl+C pour tout arrêter
```

Puis ouvrir http://localhost:5173 et se connecter avec un compte de démonstration, par exemple
`ines@demo.sibylle.test` (rédaction en chef), mot de passe `lauriers-de-demo` (liste complète dans
`backend/seed/README.md`). Les e-mails envoyés en local arrivent dans Mailpit : http://localhost:8025.

Si les ports 5173 ou 8000 sont déjà pris : `make dev WEB_PORT=5199 API_PORT=8010`. Les tests de
bout en bout ont leurs propres ports (API 8001, interface 5180) et peuvent tourner pendant
`make dev`.

Pour ouvrir l'appli depuis un téléphone du même réseau : `make dev UI_HOST=192.168.71.12` (l'IP du
PC), ou `UI_HOST=192.168.71.12` dans `deploy/.env`, puis http://192.168.71.12:5173, y compris sur
le PC lui-même. Le pare-feu du PC doit laisser passer le port 5173.

Les features en cours (la roue de la fortune…) se montrent ou se cachent dans
`deploy/features.env`, que `make setup` crée depuis `deploy/features.env.example` ; relancer le
serveur après un changement. Celles de la production sont dans `deploy/k8s/features.env`.

Les fois suivantes, `make dev` suffit ; après avoir récupéré de nouvelles migrations, lancer
`make migrate`. `make stop` arrête la base et Mailpit sans perdre les données. `make` seul liste
toutes les commandes.

Le site vitrine se lance à part : `make site`, puis http://localhost:5175. Ses liens mènent à l'appli
en ligne ; pour l'essayer avec celle du PC : `VITE_APP_ORIGIN=http://localhost:5173 make site`.

## Vérifier

```bash
make check   # formatage, analyse, types, tests du serveur et de l'interface, page du site vitrine
make e2e     # parcours de bout en bout dans le navigateur (Playwright)
```

Test de charge (100 membres, 20 pronos ouverts, SC-002 et SC-004), pendant que `make dev` tourne :
`cd backend && uv run python tests/load/run_load.py` (options dans l'en-tête du script).

## Mise en production

L'appli (https://app.sibylle.cc) et le site vitrine (https://www.sibylle.cc) tournent dans le k3s de
la VM dev-external, où Argo CD déploie `deploy/k8s/` depuis `main`.
[`deploy/README.md`](deploy/README.md) dit comment une mise à jour arrive, comment changer un réglage
et où sont les sauvegardes. `make setup` et `make dev` servent au développement seulement.

## Licence

[MIT](LICENSE). Le thème Keycloak reprend en partie le thème de base de Keycloak (Apache 2.0) et
embarque des polices sous OFL, et les fichiers de Spec Kit sont sous MIT : le détail est dans
[NOTICE](NOTICE).
