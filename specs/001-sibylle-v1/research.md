# Research: Sibylle v1

**Feature**: `001-sibylle-v1` | **Date**: 2026-11-01 | **Plan**: [plan.md](plan.md)

Le contexte technique du plan ne contient aucun « NEEDS CLARIFICATION » : les choix ouverts ont été tranchés ici, ou par Emile le 1ᵉʳ novembre 2026 (section « Règles de jeu précisées »).

## Pile technique

### R1. Framework serveur : FastAPI

- **Decision**: FastAPI sur Uvicorn, Python 3.14, dépendances gérées par uv.
- **Rationale**: déjà proposé dans le cahier des charges ; asynchrone de bout en bout, ce qui convient à la WebSocket et à `LISTEN/NOTIFY` ; génère l'OpenAPI qui sert de contrat à l'interface ; Python 3.14 et uv sont déjà installés sur la machine.
- **Alternatives considered**: Django avec Channels (admin intégrée utile, mais deux modèles de concurrence et plus lourd pour une API pure) ; Litestar (proche de FastAPI, communauté plus petite).

### R2. Base de données : PostgreSQL 18

- **Decision**: PostgreSQL 18 dans Docker, un seul schéma, migrations Alembic.
- **Rationale**: verrous de ligne pour les paris concurrents, index partiels, `LISTEN/NOTIFY` pour le bus temps réel, `FOR UPDATE SKIP LOCKED` pour la file de notifications ; tout cela sans service supplémentaire (principe V).
- **Alternatives considered**: SQLite (pas de `LISTEN/NOTIFY`, écritures concurrentes limitées) ; MariaDB (pas d'équivalent simple à `LISTEN/NOTIFY`).

### R3. Accès aux données : SQLAlchemy 2 asynchrone

- **Decision**: SQLAlchemy 2 en mode asynchrone avec asyncpg ; modèles déclaratifs typés ; Alembic pour les migrations, générées puis relues à la main.
- **Rationale**: standard de fait, transactions explicites (indispensables au registre), bon support des verrous et des index partiels.
- **Alternatives considered**: SQLModel (couche en plus, moins de contrôle sur les verrous) ; SQL brut (plus de code répétitif, pas de migrations intégrées).

### R4. Authentification et sessions

- **Decision**: sessions côté serveur. Un jeton aléatoire de 256 bits dans un cookie `HttpOnly; Secure; SameSite=Lax`, stocké haché en base, valable 30 jours et prolongé à l'usage. Contre le CSRF : `SameSite=Lax`, contrôle de l'en-tête `Origin` et en-tête maison `X-Sibylle: 1` exigé sur toute requête qui modifie. Les comptes eux-mêmes passent à Keycloak avec la fonctionnalité 002 (`specs/002-keycloak-auth/research.md`, K1 à K15) : inscription, connexion, mots de passe, liens envoyés par e-mail et freinage des échecs (10 en 15 minutes) se font dans son realm `sibylle`, dont le serveur est le client ; au retour de la connexion, il ouvre cette session. Avant, Sibylle hachait elle-même les mots de passe en Argon2id et limitait les tentatives dans le processus API : stricte par e-mail (10 échecs de connexion en 15 min, 5 demandes de réinitialisation par heure), beaucoup plus lâche par IP (100 et 50).
- **Rationale**: la révocation est immédiate (déconnexion, suppression de compte, déconnexion envoyée par Keycloak), sans jeton lisible par le JavaScript ; la WebSocket s'authentifie avec le même cookie.
- **Alternatives considered**: JWT (révocation compliquée, jeton exposé au JavaScript s'il n'est pas en cookie) ; connexion par lien magique (écartée : le cahier des charges veut e-mail et mot de passe uniquement) ; garder les comptes dans Sibylle, le choix d'avant la fonctionnalité 002, écarté par Emile le 7 novembre 2026.

### R5. Temps réel : une WebSocket et `LISTEN/NOTIFY`

- **Decision**: chaque client ouvre une seule WebSocket (`/api/ws`) et s'abonne à des sujets (`org:{id}`, `prono:{id}`). Après chaque transaction qui change l'état visible, le service publie un événement par `NOTIFY sibylle_events` ; le processus API écoute ce canal et diffuse aux abonnés autorisés. Le processus de tâches publie de la même façon. Les événements portent des identifiants et les agrégats qui changent (répartition, cagnotte), jamais de données privées ; l'interface met à jour son cache TanStack Query ou recharge la ressource. À la reconnexion, le client recharge les vues ouvertes.
- **Rationale**: le cahier des charges fixe la WebSocket ; `LISTEN/NOTIFY` relie l'API et le processus de tâches sans Redis ; les charges utiles restent bien sous la limite de 8 000 octets.
- **Alternatives considered**: Server-Sent Events (suffiraient, mais le cahier des charges fixe la WebSocket) ; Redis pub/sub (service en plus, principe V) ; interrogation périodique (latence et charge).

### R6. Tâches planifiées : un processus `worker` avec APScheduler

- **Decision**: un processus séparé, même image que l'API, lance APScheduler (planificateur asyncio) avec :
  - toutes les minutes : ouvrir les pronos programmés, clore les pronos échus, envoyer les alertes « ferme dans 2 h », les rappels de désignation, et vider la file des notifications ;
  - toutes les minutes : Pixel mystère (pixels, fin des dessins, démarrage des suivants, J4) ;
  - chaque lundi à 00:00 (Paris) : gains de la course de la boule de la semaine écoulée ;
  - chaque jour à 00:00 (Paris) : clôture de saison si une saison vient de finir ;
  - chaque nuit : vérification que les soldes en cache égalent le registre.

  Chaque tâche est idempotente : elle lit l'état en base et le fait avancer (par exemple une ligne `season_closures` unique par organisation et saison), si bien qu'un redémarrage ou une exécution en double ne verse rien deux fois.
- **Rationale**: aucune infrastructure en plus ; l'état vit en base, le planificateur n'a pas besoin de mémoire persistante.
- **Alternatives considered**: Celery ou RQ (exigent Redis) ; Procrastinate (file sur PostgreSQL, bonne option mais dépendance de plus pour peu de tâches) ; planificateur dans le processus API (doublons si l'API redémarre ou passe à plusieurs processus).

### R7. Notifications push et e-mails

- **Decision**: Web Push avec clés VAPID via pywebpush ; abonnement enregistré par appareil, seulement vers le service push d'un navigateur (le `worker` envoie à l'adresse donnée par le membre : sans cette liste, on pourrait le faire écrire n'importe où) ; un abonnement qui répond 404 ou 410 est supprimé. E-mails par le relais SMTP de Brevo avec aiosmtplib et des modèles Jinja2 en français ; le domaine publie SPF, DKIM et DMARC. Chaque notification est d'abord écrite dans une table `notifications` dans la même transaction que l'événement, puis envoyée par le `worker` avec reprises progressives.
- **Rationale**: une notification n'est jamais perdue si l'envoi échoue, et jamais envoyée pour un événement annulé ; SMTP garde Brevo remplaçable sans changer le code.
- **Alternatives considered**: API HTTP de Brevo (plus riche, mais lie le code au fournisseur) ; notifications envoyées directement dans la requête (perdues en cas d'erreur, ralentissent la réponse).
- **Note iOS**: Safari n'accepte les notifications push que pour une appli ajoutée à l'écran d'accueil (iOS 16.4 ou plus). L'interface l'explique au moment d'activer les notifications.

### R8. Interface : Vite, React, TypeScript

- **Decision**: application monopage construite par Vite, servie en fichiers statiques par nginx. React Router pour la navigation, TanStack Query pour les données serveur (pas de magasin global), CSS Modules et variables CSS pour les jetons Gazette (thèmes clair et sombre), i18next pour les textes, vite-plugin-pwa en mode `injectManifest` pour un service worker sur mesure (push, coque hors ligne). Client d'API typé généré par openapi-typescript à partir de l'OpenAPI de FastAPI, appelé avec openapi-fetch.
- **Rationale**: pas besoin de rendu serveur pour une appli derrière connexion ; un build statique est le plus simple à héberger ; les types générés empêchent l'interface et l'API de diverger.
- **Alternatives considered**: Next.js (rendu serveur inutile ici, hébergement plus lourd) ; Redux ou Zustand (inutile, l'état est surtout serveur) ; Tailwind (les maquettes reposent déjà sur une poignée de jetons et de styles propres à la Gazette).

### R9. Pixel art : avatars, logos, dessins

- **Decision**: un dessin est stocké comme sa taille (16 ou 32), une liste d'indices de palette (un octet par pixel, 0 = transparent) encodée en base64 dans l'API, et la référence de palette. Le serveur valide la taille et vérifie que chaque couleur utilisée est dans la palette de base ou débloquée par le membre. Le rendu se fait sur `<canvas>` avec `image-rendering: pixelated`. Pillow produit au besoin une image PNG (icône de notification).
- **Rationale**: validation simple des couleurs débloquées, stockage minuscule, rendu net à toutes les tailles.
- **Alternatives considered**: envoi d'images PNG (impossible de vérifier la palette, plus lourd) ; SVG (inutile pour une grille).

### R10. Images jointes aux pronos

- **Decision**: envoi limité à 5 Mo ; Pillow réencode en WebP de 1 200 px de côté au plus et retire les métadonnées (EXIF) ; fichier nommé par un identifiant aléatoire ; servi par l'API après contrôle d'appartenance à l'organisation, avec cache privé.
- **Rationale**: principe II (une image d'une rédaction n'est pas lisible par une autre) et principe I (pas de données de localisation dans les photos).
- **Alternatives considered**: fichiers publics servis par nginx (adresse devinable impossible, mais l'isolation ne serait plus vérifiée).

### R11. Concurrence des paris et des invitations

- **Decision**: un pari verrouille dans l'ordre la ligne du prono puis celle du membre (`SELECT … FOR UPDATE`) ; il vérifie l'état ouvert, l'heure du serveur et le solde, attribue le rang d'arrivée (`bet_count + 1`), écrit la mise au registre et met à jour les compteurs. Un index unique partiel `(prono_id, membership_id) WHERE superseded_at IS NULL` garantit un seul pari actif. L'utilisation d'une invitation verrouille la ligne de l'invitation.
- **Rationale**: aucun solde négatif par une mise, aucun double pari, rang lève-tôt exact, même sous des clics simultanés.
- **Alternatives considered**: isolation `SERIALIZABLE` avec reprise (plus coûteux, plus complexe à tester).

### R12. Heure, semaines et saisons

- **Decision**: tous les instants sont stockés en UTC (`timestamptz`) ; le domaine calcule les bornes en `Europe/Paris` avec `zoneinfo`, puis les convertit en UTC, ce qui gère les changements d'heure. Une table `seasons` liste les saisons (année, saison, début, fin) jusqu'en 2030 et se complète automatiquement. La semaine des mini-jeux va du lundi 00:00 au dimanche 23:59:59, heure de Paris. Un pari réglé compte dans la saison de sa résolution.
- **Rationale**: les saisons et les semaines sont définies en heure de Paris dans le cahier des charges ; une table explicite rend les classements et les trophées faciles à requêter.
- **Alternatives considered**: calculer les saisons à la volée partout (requêtes de classement plus complexes).

### R13. Classements

- **Decision**: calculés à la demande par SQL : score du mois = somme des `score_delta` du mois ; score de la saison = compteur en cache ; depuis toujours = somme des scores gravés sur les trophées plus le score de la saison en cours ; pronos gagnés = nombre de paris gagnants réglés dans la période. Égalités : même rang, rang suivant sauté (1, 1, 3). Les membres partis n'apparaissent pas ; les comptes supprimés apparaissent dans les éditions passées sous « Ancien membre », pas dans les classements.
- **Rationale**: à 50 membres, les agrégats indexés répondent en quelques millisecondes ; pas de table dérivée à maintenir.
- **Alternatives considered**: vues matérialisées (rafraîchissement à gérer pour un gain inutile à cette échelle).

### R14. Hébergement, HTTPS et sauvegardes

- **Decision**: Docker Compose sur dev-external, la VM du labnode à domicile (choix d'Emile du 6 novembre 2026) : un projet à part (`sibylle-prod`, `deploy/compose.prod.yml`) avec `sibylle` (nginx), `api`, `worker` et `db`, lancé depuis un clone du dépôt dans `/opt/sibylle` (J15). La VM a ses règles : conteneurs en lecture seule, sans capacités ni gain de privilèges, avec des limites ; un UID par application (2005 pour la base, 10001, l'utilisateur de l'image du serveur, pour l'API et le worker) ; données dans `/mnt/data/sibylle` ; aucun port publié. Le domaine, `sibylle.cc`, passe par le proxy de Cloudflare (choix d'Emile du 5 novembre 2026), dont l'enregistrement A pointe sur l'adresse IPv4 publique de la box ; la box transfère déjà ses ports 80 et 443 à la VM, où Nginx Proxy Manager (NPM), le proxy inverse de ses autres sites, termine le TLS avec un certificat d'origine de Cloudflare (valable 15 ans : rien à renouveler) et renvoie `sibylle.cc` à `http://sibylle:8443` par le réseau Docker `proxy` de la VM. Seul le conteneur `sibylle` est sur ce réseau ; l'API, le worker et la base se parlent sur un réseau interne, et l'API et le worker sortent vers Internet (SMTP de Brevo, notifications push) par un réseau à eux. Pas d'enregistrement AAAA : IPv6 n'a pas de NAT. Cloudflare ne parle au site qu'en HTTPS, en mode Full (strict). L'adresse des visiteurs est l'en-tête `CF-Connecting-IP`, que NPM transmet et que nginx lit (module realip) d'une connexion venue d'un réseau Docker ; nginx la passe à l'API dans `X-Forwarded-For` (utile à la limitation de débit). L'adresse de la box est l'origine du site : Authenticated Origin Pulls, réglé dans NPM, n'y laisse entrer que Cloudflare pour `sibylle.cc` ; sans lui, quiconque joint NPM directement peut aussi poser `CF-Connecting-IP`. Sauvegarde chaque nuit (timer systemd) et avant chaque mise à jour : `pg_dump` au format personnalisé et archive des images, 14 jours gardés sur la VM, copie chiffrée (age) de celle de la nuit sur le VPS. La restauration est répétée avant le lancement.
- **Rationale**: un seul point d'entrée, le NPM qui sert déjà les autres sites de la VM, sans détour par le VPS. Cloudflare termine le TLS à sa bordure et voit le trafic en clair : c'est un écart au principe I, accepté par Emile (plan.md, Complexity Tracking).
- **Alternatives considered**: le DNS seul, sans le proxy de Cloudflare, avec un certificat Let's Encrypt obtenu par certbot (le premier choix de ce plan, écarté par Emile le 5 novembre 2026) ; un tunnel frp depuis le VPS, où frps tourne déjà (le premier choix aussi, écarté par Emile le 6 novembre 2026 : un détour et un service de plus) ; un tunnel Cloudflare (cloudflared, écarté par Emile le 6 novembre 2026) ; le PC de développement, à qui la box aurait transféré son port 443 (choix d'Emile du 6 novembre 2026, remplacé le jour même : ce port va déjà à la VM) ; un nginx de Sibylle qui garderait son propre TLS derrière NPM (un double TLS, et Authenticated Origin Pulls ne pourrait plus s'y faire) ; Caddy, qui gère seul ses certificats (premier choix, remplacé par nginx).

### R15. En-têtes de sécurité

- **Decision**: nginx envoie `Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; connect-src 'self' wss://<domaine>; style-src 'self'; font-src 'self'; frame-ancestors 'none'`, HSTS, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff` et une `Permissions-Policy` restrictive (tout ce que l'appli n'utilise pas ; `clipboard-write` et `web-share` gardent leur valeur par défaut, le site lui-même). Ces en-têtes sont posés avec `add_header … always` dans chaque bloc `location` : dès qu'un bloc déclare son propre `add_header` (le `Cache-Control` des fichiers, par exemple), nginx n'hérite plus de ceux du bloc parent. Seule exception : `/carte/`, la carte de presse publique, qu'un autre site peut afficher dans une iframe (J11).
- **Rationale**: la CSP rend impossible l'ajout involontaire d'une ressource tierce (SC-005).

### R16. Polices et ressources graphiques

- **Decision**: Jacquard 12, Bricolage Grotesque et Geist Mono (licence OFL) installées via les paquets Fontsource et servies par Sibylle, limitées aux jeux de caractères latins. Les sprites de la boule (`crystal-ball-kit/`) sont copiés dans `frontend/public/`.
- **Rationale**: les maquettes chargent ces polices depuis Google Fonts, ce que le principe I interdit en production.

### R17. Traduction

- **Decision**: i18next côté interface, un fichier JSON par fonctionnalité dans `src/i18n/fr/` ; côté serveur, les e-mails et les notifications push passent par des modèles Jinja2 et un catalogue JSON ; la langue est enregistrée sur le compte (`fr` par défaut). Dates et nombres formatés par `Intl` avec le fuseau `Europe/Paris`.
- **Rationale**: l'anglais arrive juste après le lancement sans réécriture (principe VI).

### R18. Tests et vérifications

- **Decision**: `make check` lance ruff (format et analyse), mypy, pytest, puis côté interface Prettier, ESLint, `tsc --noEmit`, Vitest, et vérifie que `schema.d.ts` correspond à l'OpenAPI. Playwright couvre les parcours clés avec deux navigateurs simultanés (temps réel) et axe-core. Les tests d'intégration utilisent un vrai PostgreSQL via testcontainers. Une horloge injectable permet de simuler clôtures, semaines et saisons. En développement, les e-mails sont capturés par Mailpit (profil `dev` du Compose, absent en production). Sur GitHub, le workflow « Frontend » (`.github/workflows/frontend.yml`) rejoue les vérifications de l'interface à chaque push sur `main` et à chaque pull request qui touche `frontend/` ou `deploy/nginx/`, puis construit l'appli, garde `frontend/dist` 14 jours et construit l'image du site (J16). Le contrat d'API a son workflow, « API contract » (`.github/workflows/api.yml`), avec uv et Python 3.14, déclenché par `backend/` et les types de l'interface (l'OpenAPI vient du serveur). Le workflow « Backend » (`.github/workflows/backend.yml`) rejoue `make check-backend`, puis construit l'image du serveur (J14) ; Playwright viendra avec le déploiement.
- **Rationale**: principe IV ; la CI lance les mêmes commandes que `make check`, si bien qu'un `make check` vert annonce une CI verte.
- **Alternatives considered**: lancer `make check-frontend` d'un bloc (une seule étape, des journaux moins lisibles, et uv aurait été nécessaire pour tout le reste) ; Playwright dès maintenant (il lui faut la base et le serveur).

### R19. Course de la boule : contrôle des scores

- **Decision**: le serveur ouvre une partie (`run_id`, graine des obstacles, heure de début) et compte les essais de la semaine ; à la fin, l'interface envoie le score et la durée ; le serveur refuse une partie déjà terminée, une partie de plus de 30 minutes, ou un score supérieur au maximum atteignable pour la durée. Le jeu tourne entièrement dans le navigateur (canvas, 60 images par seconde).
- **Rationale**: assez pour décourager la triche facile ; sans enjeu réel, une anti-triche plus lourde ne se justifie pas.

### R20. Suppression de compte

- **Decision**: la suppression efface l'e-mail, les nom et prénom, le mot de passe, les sessions, les abonnements push et les préférences ; chaque appartenance passe à l'état `anonymized` avec le pseudo « Ancien membre » et l'avatar par défaut. Les paris et les écritures du registre restent, pour que les cagnottes et les éditions passées restent justes. Si le compte est la seule rédaction en chef d'une organisation qui a d'autres membres, il doit d'abord en nommer une autre ; s'il en est le seul membre, l'organisation est supprimée avec lui. De même, la dernière personne qui quitte une rédaction la ferme : personne ne pourrait plus y revenir. Le compte supprimé n'apparaît plus dans les invitations par e-mail qui lui étaient adressées.
- **Rationale**: principe I, sans casser l'historique des autres.

## Règles de jeu précisées

Tranchées par Emile le 1ᵉʳ novembre 2026, ou découlant du cahier des charges.

### J1. Règlement d'un prono

Notations : `G` gain de base du prono, `P` cagnotte (somme de toutes les mises du prono, y compris les mises remplacées d'un prono de date « sans fin »), `W` les paris gagnants, `s_i` la mise du pari `i`, `S_W` la somme des mises gagnantes, `N` et `p` le nombre de premiers joueurs et le pourcentage du bonus lève-tôt.

1. **Gagnants** : choix et oui/non, les paris dont la réponse est parmi les bonnes réponses ; nombre et date, les paris actifs dont l'écart à la valeur réelle est minimal (tous les ex aequo).
2. **Gain de base** : chaque gagnant reçoit `G`.
3. **Lève-tôt** : un gagnant dont le rang d'arrivée est au plus `N` reçoit `floor(G × p / 100)`.
4. **Cagnotte** : si `W` est vide ou si `S_W = 0`, la cagnotte est perdue. Sinon chaque gagnant reçoit `floor(P × s_i / S_W)` ; le reste est distribué un laurier à la fois aux gagnants classés par mise décroissante puis par rang d'arrivée.
5. **Registre** : au pari, une écriture `stake` retire `s_i` du solde (score inchangé). Au règlement : `base_gain` (+G au solde et au score), `early_bird` (idem), `pot_share` (+part au solde, +(part − s_i) au score) pour chaque gagnant ; `stake_lost` (0 au solde, −s_i au score) pour chaque perdant et pour chaque mise remplacée.
6. **Correction** : écritures inverses de tout le règlement précédent, puis nouveau règlement ; les deux sont rattachés à une ligne `settlements`.
7. **Annulation** : écritures `refund` qui rendent chaque mise, et inverses d'un éventuel règlement.

Propriétés testées avec Hypothesis : la somme des `pot_share` vaut `P` ou 0 ; aucun solde ne devient négatif par une mise ; règlement puis correction vers le même résultat laisse les soldes inchangés ; le résultat ne dépend pas de l'ordre de lecture des paris.

### J2. Score

Seuls les pronos font bouger le score (`base_gain`, `early_bird`, `pot_share`, `stake_lost` et leurs inverses). Les achats, les gains de mini-jeux et les ajustements de la rédaction en chef ne changent que le solde. Le trophée grave le score de la saison.

### J3. Course de la boule

5 essais par semaine et par membre (une partie ouverte compte, même abandonnée) ; le meilleur score compte. Le lundi, pour la semaine écoulée et par rédaction : 10 lauriers au 1er, 7 au 2e, 5 au 3e, 2 à chaque autre joueur (membre actif avec au moins une partie finie et un score positif) ; à égalité de score, la partie la plus ancienne passe devant. Versé au solde (écriture `minigame`), à partir de 00:30 plutôt que 00:00 : une partie commencée le dimanche soir peut encore finir pendant 30 min. Une rédaction dont la clôture de saison est due attend celle-ci, pour que la remise à zéro du solde n'efface pas les gains. Score : un point par 10 pixels parcourus, à une vitesse de 300 à 900 pixels par seconde, donc au plus 90 points par seconde (R19).

### J4. Pixel mystère

Un·e journaliste ou la rédaction en chef dépose un dessin (16×16 ou 32×32) et son mot (jusqu'à 4 autres mots acceptés) ; un seul jeu actif par rédaction, les suivants attendent. À la création, l'ordre de révélation des pixels est tiré au hasard et enregistré. 3 essais par jour et par membre ; la comparaison ignore majuscules, accents et espaces en trop. L'auteur·rice ne joue pas (mais voit le dessin entier et le mot). Tous les pixels comptent, transparents compris ; les pixels cachés valent 255 dans le dessin envoyé. Dans la file d'attente, un·e journaliste ne voit le mot et le dessin que des siens, pour pouvoir jouer ceux des autres.

Révisé par la carte #93 (4 décembre 2026, à la demande d'Emile), avec une seule source de vérité pour la fin du dessin : les pixels (100 %), le gain (3 lauriers) et le compte à rebours (0) arrivent au bout au même moment. Heures de Paris.

- **Manche** : un dessin qui démarre le jour J finit à 08:00 le jour J+7 (`round_ends_at`) : démarré lundi à 12:00, il finit le lundi suivant à 08:00.
- **Démarrage du suivant** : au premier 12:00 situé au moins 4 h après la fin du précédent (`next_start`) : le dessin fini à 08:00 reste affiché en entier jusqu'à 12:00, où le suivant démarre ; arrêté mercredi à 10:00 (jeu retiré du programme), le suivant démarre jeudi à 12:00. Un dessin déposé quand aucun n'est actif et que ce moment est passé démarre tout de suite (déposé mercredi à 15:00, il finit le mercredi suivant à 08:00). Un dessin arrivé à sa fin est terminé à sa fin (`finished_at` = `ends_at`), même si la tâche ne le voit qu'à la minute suivante. Ce moment est calculé à la fin du dessin et gardé (`next_start_at`, révision 0041) ; `PixelStatus.next_start_at` le donne une fois le dessin terminé, et la page dit « le prochain dessin démarre mercredi 9 décembre à 12:00 » (ou « dès qu'il est déposé » une fois ce moment passé).
- **Trouvé par tout le monde** (carte #102, 5 décembre 2026) : le dessin se termine aussitôt (mot donné, musée, `finished_at` = maintenant), mais le suivant attend comme si tout le monde n'avait pas trouvé : il compte depuis la fin effective du dessin à ce moment, la règle des 50 % appliquée, et non depuis la trouvaille. Une rédaction qui trouve vite n'a donc pas un dessin par jour. Exemples : 3 joueurs, deux trouvent mardi à 15:00 (fin avancée à jeudi 08:00), le troisième mercredi à 07:00 → fin mercredi à 07:00, suivant jeudi à 12:00 (et non mercredi 12:00) ; 2 joueurs qui trouvent lundi à 10:00 → la dernière trouvaille franchit les 50 % (fin mercredi 08:00), suivant mercredi à 12:00 (et non mardi). Même chose quand c'est le départ d'un membre qui fait que tous les joueurs restants ont trouvé (tâche de chaque minute). Les dessins finis avant la révision 0041 gardent l'ancienne règle (12:00 au moins 4 h après leur fin).
- **Règle des 50 %** : joueurs = membres actifs sauf l'auteur·rice ; trouveurs = ceux d'entre eux qui ont trouvé (un membre parti ne compte ni dans l'un ni dans l'autre). Dès que `trouveurs × 2 > joueurs`, la règle retient le premier 08:00 situé au moins 24 h après ce moment (`rush_ends_at`, gardé ensuite même si des membres arrivent) : seuil franchi mardi à 15:00 → jeudi 08:00 ; mercredi à 07:00 → jeudi 08:00 ; dimanche à 10:00 d'une manche qui finit lundi à 08:00 → la fin reste lundi 08:00. Vérifiée après chaque trouvaille et par la tâche de chaque minute (des membres peuvent partir). « Tout le monde a trouvé » termine toujours le dessin aussitôt.
- **Semaine sans Pixel mystère** : le lundi 00:00 d'une semaine à venir sans Pixel mystère arrête le dessin (J7) ; ce moment devient sa fin, recalculée chaque minute pour suivre le programme (une semaine remise au programme rend la fin d'avant).
- **Fin effective** (`ends_at`) = min(fin de manche, fin de la règle des 50 %, lundi 00:00 d'une semaine à venir sans Pixel mystère). Les pixels se dévoilent en ligne droite d'une ancre (`reveal_anchor_at`, `reveal_anchor_count`) jusqu'à la fin effective : `ancre + ceil((total − ancre) × écoulé / durée)`, borné à [ancre, total], donc tous à la fin effective. À l'ouverture l'ancre est (`started_at`, 0). Chaque fois que la fin effective change, l'ancre passe à (maintenant, pixels dévoilés maintenant) avant que la nouvelle fin soit enregistrée : aucun pixel ne disparaît, seul le rythme change (l'arrondi au supérieur peut montrer le pixel suivant un peu plus tôt). L'événement `games.pixel.revealed` part alors pour que les écrans se mettent à jour.
- **Gain** : il suit les pixels, quel que soit le rang : `50 − arrondi(47 × dévoilés / total)`, un demi arrondi au supérieur (au détriment de qui trouve) : 50 lauriers sans pixel, 3 avec tous. L'interface fait le même calcul (`frontend/src/features/games/pixel-mystere/gain.ts`) depuis l'ancre et `ends_at` pour compter le gain à la minute.
- **Récompense de l'auteur·rice** (carte #94, 4 décembre 2026) : 25 lauriers à la mise en ligne (`pixel_author_bonus`, une fois, au démarrage du dessin), puis un bonus d'au plus 25 lauriers selon la part des joueurs qui trouvent (`pixel_author_share`). Après chaque trouvaille, le bonus dû vaut `arrondi supérieur(25 × trouveurs / joueurs)`, plafonné à 25, 0 sans joueur, avec les joueurs et les trouveurs de la règle des 50 % comptés à ce moment. La trouvaille verse à l'auteur·rice ce dû moins ce que les trouvailles du dessin lui ont déjà versé (`pixel_author_find`, raison `pixel-find:{dessin}:{rang}`), et rien s'il n'y a rien à payer. Rien n'est jamais repris : des membres qui arrivent en cours de dessin baissent la part, et les trouvailles suivantes ne versent rien tant que le dû ne dépasse pas ce qui a été versé. Exemples : la moitié d'une rédaction de 50 joueurs trouve → 13 (12,5 arrondi au supérieur), soit 38 avec la base ; 4 joueurs → 7, 13, 19 puis 25 après 1, 2, 3 et 4 trouvailles (versements 7, 6, 6, 6), soit 50 en tout. `PixelStatus.author_earned` additionne la base et ces versements. Les dessins déjà payés à l'ancienne règle (5 lauriers par trouvaille) ne sont pas recalculés.
- **Fin avancée** : `PixelStatus.rushed` est vrai quand la fin effective est celle de la règle des 50 % et qu'elle vient avant la fin de manche. Le compte à rebours de la page passe alors en rouge (`--danger`) avec « PLUS DE LA MOITIÉ DE LA RÉDACTION A TROUVÉ : FIN AVANCÉE », et le temps restant de la une aussi.

La tâche `reveal_pixel_puzzles` tourne chaque minute (rattrapage après un redémarrage) : elle termine les dessins arrivés à leur fin, trouvés par tous ou hors programme, met à jour la fin des autres, enregistre leurs pixels et démarre les suivants. La révision `0040` a donné au dessin en cours au moment de la migration l'ancre (maintenant, pixels qu'il montrait) et la fin 08:00 à J+7 de son `started_at`, au moins maintenant + 1 h.

### J5. Rappels et alertes

- « Ferme dans 2 h » : une seule fois par prono et par membre, à la clôture moins 2 h, seulement s'il n'a pas parié ; jamais pour un prono de date « sans fin ».
- Rappel de désignation : au créateur journaliste, ou au ou à la journaliste qui a validé la proposition ; à la date de résultat attendu (ou le lendemain de la clôture sans cette date), puis à J+1, J+3, J+7, puis chaque semaine, jusqu'à la désignation, la relance ou l'annulation.
- Rappel du Wordle (carte #92, 29 novembre 2026, à la demande d'Emile : « recevoir une notif si pas fait le wordle avant 18h ») : à 18:00 (Paris), à chaque membre qui l'a allumé et dont la partie du jour n'est pas finie (pas commencée, ou commencée sans être gagnée ni perdue), une fois par jour et par rédaction. Ses deux interrupteurs sont coupés par défaut, les seuls : un rappel quotidien ne part pas sans qu'on l'ait demandé. La tâche `wordle_reminders` tourne chaque minute jusqu'à minuit, comme les autres : un `worker` redémarré après 18:00 l'envoie encore, et qui l'allume dans la soirée a celui du jour. Il dit ce qui reste à jouer (pas encore joué, ou les essais restants) et, dès 2 victoires d'affilée, la chaîne qui attend. Il ne part plus si la partie est finie entre-temps ou si minuit est passé, et le push n'attend un appareil éteint que jusqu'à minuit. Il ne mène à aucun prono : aucune bulle de l'appli ne le compte.

### J6. Pièces

Les lauriers servent à miser et à se classer ; les pièces servent à acheter dans la collection, pour ne plus mélanger les deux. Lauriers verts = solde (ce qu'on peut miser) ; lauriers en or = solde plus mises des paris actifs pas encore réglés (une mise remplacée sur un prono de date « sans fin » ne compte plus). Chaque lundi à 00:00 (Paris), la tâche `grant_weekly_coins` donne à chaque membre actif arrivé avant ce moment autant de pièces que ses lauriers en or (0 s'ils sont négatifs) ; les lauriers restent. Elle tourne chaque minute et ne verse qu'une fois par membre et par semaine (unique (`membership_id`, `week_start`)), comme la clôture de saison : un `worker` arrêté le lundi rattrape la semaine à son retour, avec les lauriers en or de ce moment-là. Elle verrouille les membres avec `SKIP LOCKED` et ne les attend jamais : un membre occupé par un règlement passe à la minute suivante. Une correction ou une annulation postérieure ne reprend pas les pièces déjà versées. Les pièces ne repartent pas à zéro en fin de saison. Prix : couleur 400, cadre 600 pièces (les prix en lauriers multipliés par 10, pour garder environ un objet toutes les 1 à 4 semaines). Les boules ne s'achètent plus (révision `0016_showcase`) : on les gagne en fin de saison (le trophée gravé) ou par code secret, pour qu'une boule garde sa valeur de souvenir. La fenêtre « Bonne nouvelle » s'affiche à la première ouverture après la conversion ; `memberships.coins_seen_week` retient le dernier lundi annoncé.

### J7. Programme des jeux

Tranché par Emile le 4 novembre 2026. La rédaction en chef choisit les jeux de la semaine en cours et des 3 suivantes (`game_weeks`). Une semaine sans programme propre prend ceux d'une semaine ordinaire (`game_defaults`), les deux jeux au départ ; une semaine peut n'avoir aucun jeu. La semaine ordinaire est datée : un changement vaut à partir du lundi suivant. Ainsi la semaine en cours, et la semaine passée que le lundi n'a pas encore payée, ne changent jamais de jeux sans que la rédaction en chef les touche une à une.

Retirer un jeu de la semaine en cours annule sa semaine. La course n'ouvre ni ne termine plus de partie, et le lundi ne la paie pas : `pay_runner_week` lit le programme de la semaine payée, figé puisqu'elle est passée. Pixel mystère arrête aussitôt le dessin en cours : il passe à `finished` et donne son mot, sans reprendre les lauriers gagnés. Une semaine qui commence sans Pixel mystère arrête de même le dessin en cours, à la première minute du lundi (tâche `reveal_pixel_puzzles`) ; d'ici là, les propositions sont déjà refusées. Les dessins déposés attendent une semaine avec Pixel mystère, puis démarrent selon J4 (au premier 12:00 au moins 4 h après la fin du précédent, ou tout de suite). La fin d'un dessin en cours suit le programme des semaines à venir : elle passe au lundi 00:00 d'une semaine sans Pixel mystère, et revient si cette semaine le retrouve.

Un jeu remis dans la semaine en cours reprend : la course avec les essais déjà joués (5 en tout), Pixel mystère avec le dessin suivant. Une partie commencée le dimanche soir compte pour sa semaine, même si la suivante n'a pas la course. Hors programme, `GET …/games` rend `runner: null` et, pour Pixel mystère, seulement le dernier dessin terminé : le mot d'un dessin arrêté reste lisible sur sa page.

### J10. Promotion de la semaine

Choix par défaut du 4 novembre 2026, à la demande d'Emile. Chaque rédaction a, chaque semaine (du lundi 00:00 au dimanche 23:59, heure de Paris), une promotion : un objet à vendre (une couleur, jamais un cadre ni une boule) et un pourcentage parmi 20, 30, 40 et 50 %, tirés au hasard. Depuis le 27 novembre 2026, à la demande d'Emile, la promo ne porte plus que sur les couleurs. Le tirage est gardé dans `weekly_deals` dès la première lecture de la collection ou le premier achat de la semaine (`INSERT … ON CONFLICT DO NOTHING`, donc un seul tirage même à plusieurs) : la promotion ne bouge plus de la semaine, même si le catalogue change, et le `worker` n'a rien à faire. Le prix réduit est arrondi à la pièce inférieure (`prix × (100 − %) ÷ 100`, au moins 1). L'achat envoie le prix affiché ; s'il ne correspond plus (la semaine a changé entre-temps), le serveur répond `409 price_changed` et l'écran recharge la collection.

### J8. Chaîne de victoires

Choix par défaut du 4 novembre 2026, à la demande d'Emile. La chaîne se calcule à la demande, sans colonne à tenir à jour : on prend les paris actifs (`superseded_at IS NULL`) du membre dont l'issue est `won` ou `lost`, rangés selon le premier règlement de leur prono (`settlements` de `seq = 1`, dont l'identifiant UUIDv7 suit l'ordre de création, même quand deux règlements tombent au même instant de l'horloge simulée). La chaîne en cours compte les `won` qui suivent le dernier `lost` ; le record est la plus longue suite de `won`. Un remboursement (`refunded`) n'est ni une victoire ni une défaite. Une correction change l'issue des paris sans déplacer le prono dans l'ordre, puisque le premier règlement reste le même. Pour les listes (classement, une, membres), une seule requête par rédaction calcule la chaîne en cours de chacun avec `row_number()` ; la carte de presse lit les issues d'un seul membre et calcule aussi son record.

La flamme s'allume à partir de 2 victoires d'affilée : une victoire seule n'est pas une chaîne. C'est un dessin de 8 × 10 pixels en trois images, que l'interface fait défiler en CSS (`steps`), immobile sous `.reduce-motion` comme toutes les animations.

### J9. Discussion d'un prono

Choix par défaut du 4 novembre 2026, à la demande d'Emile. Une discussion par prono, sans fils de réponses : des messages de 1 à 500 caractères, du plus ancien au plus récent, servis par pages de 20 à partir du plus récent (`before` = l'identifiant du plus ancien message déjà affiché ; les UUIDv7 suivent l'ordre d'écriture). Aimer est une bascule, comme les réactions (`message_likes`, une ligne par membre et par message ; aimer son propre message est permis). Un message supprimé l'est pour de bon, avec ses « J'aime » : par son auteur·rice, ou par la rédaction en chef qui modère selon la charte (`MODERATE_MESSAGES`). Les écrans suivent la discussion par le sujet `prono:<id>` : les événements `message.*` portent des identifiants, et chaque écran recharge la discussion, puisque `liked` et `can_delete` dépendent de qui regarde. La suppression d'un compte efface ses messages (le texte peut dire qui l'a écrit) et garde ses « J'aime », comptés sous « Ancien membre ».

### J11. Carte de presse publique

Choix par défaut du 5 novembre 2026, à la demande d'Emile. Une carte se rend publique rédaction par rédaction (`memberships.card_public`, faux par défaut). Son adresse est `/carte/<jeton>`, un jeton aléatoire de 16 caractères (`secrets.token_urlsafe(12)`, 96 bits) tiré à la première mise en public puis gardé : un lien partagé ou une iframe remarche quand la carte redevient publique. Le jeton n'est pas un secret, l'interrupteur seul décide. Quitter la rédaction remet la carte en privé ; un compte supprimé rend ses appartenances `anonymized`, donc sans carte. `GET /api/public/cards/{token}` répond sans session, et `404 not_found` pour une carte privée comme pour un jeton inconnu. Il est limité à 600 lectures par IP en 10 minutes, assez pour un bureau entier qui ouvre une page en montrant plusieurs. La réponse ne contient que la carte elle-même : ni l'identifiant du membre, ni ses trophées et sa collection en dehors des objets mis en avant.

La page publique est une route de l'application monopage, hors de la session et du cadre de l'appli : elle ne lit pas `/api/me`, n'ouvre pas de WebSocket et n'enregistre pas de service worker (dans l'iframe d'un autre site, il téléchargerait toute l'appli dans le stockage de ce site). Le service worker de l'appli laisse `/carte/` aller au serveur au lieu de servir l'`index.html` en cache, dont les en-têtes interdisent l'affichage dans un cadre. nginx sert `/carte/` avec les en-têtes de R15, sauf `frame-ancestors *` au lieu de `'none'`, plus `X-Robots-Tag: noindex` ; la page pose aussi `<meta name="robots" content="noindex">`. Le code d'intégration proposé est une iframe de 400 × 470 pixels, assez pour la carte et trois objets mis en avant à la largeur d'un téléphone.

### J12. Notifications après une action

Choix par défaut du 5 novembre 2026, à la demande d'Emile. Une action dit son résultat dans une notification en haut à droite (`frontend/src/ui/Toaster.tsx`), pas dans la page. Le cache des mutations de TanStack Query (`frontend/src/app/queryClient.ts`) en est le point unique : chaque mutation dit son succès par `meta.success` (une clé de traduction), ou l'écran le dit lui-même avec `toast` quand les mots dépendent de l'action (« Rôle de Hugo : journaliste ») ; toute erreur devient une notification d'erreur avec le message traduit du serveur, sauf les codes que l'écran explique lui-même (`meta.shown`, comme `last_editor`, avec son lien) et les appels que personne n'a demandés (`meta.quiet`). Les erreurs d'un champ restent sous ce champ ; une erreur `validation_error` dit seulement « Vérifie les champs signalés ».

La pile est une région `aria-live="polite"` nommée « Infos » (« Notifications » est déjà le nom des réglages des notifications) ; une réussite est un `status`, une erreur une `alert`. Trois notes au plus, la même jamais deux fois. Un minuteur décide du départ (4 s, 6,5 s pour une erreur), pas l'animation de la barre : sous « couper les animations », la barre reste immobile et la note part quand même. Elle attend tant que sa croix a le focus. Les notes laissent passer les clics vers la page (`pointer-events: none`), sauf leur croix : une note ne cache jamais un bouton, ni pour une personne ni pour les tests.

### J13. Logo par défaut

Choix par défaut du 5 novembre 2026, à la demande d'Emile. `organisations.logo` devient obligatoire : une rédaction créée sans logo prend le premier modèle (`DEFAULT_LOGO` de `backend/src/sibylle/domain/content.py`, l'île de Sophia Office), la révision 0021 le donne aux rédactions qui n'en avaient pas, et retirer un logo le remet. L'initiale qui en tenait lieu disparaît de l'interface. Dans les réglages, le bouton s'appelle « Modifier le logo » : on part du logo en place.

### J14. Image du serveur et registre

Choix du 5 novembre 2026, à la demande d'Emile. Une seule image sert l'API et le worker. `backend/Dockerfile` installe le serveur avec uv 0.13.5 dans une étape de construction (environnement `/app`, paquet installé sans mode éditable : migrations, modèles d'e-mails et catalogues viennent du paquet), sur Python 3.14 slim, sous un utilisateur `sibylle` sans droits qui n'écrit que dans `/data/uploads`. `sibylle serve`, la commande par défaut, applique les migrations puis lance uvicorn ; le worker est `sibylle worker`.

Le workflow « Backend » construit l'image à chaque pull request. Depuis `main`, une fois ruff, mypy et pytest passés, il l'envoie dans le registre du projet, `registry.labnode.ovh/sibylle/backend`, taguée `main` et `sha-<commit court>` (de quoi revenir à une version précise). Les identifiants du registre sont des secrets du dépôt (`REGISTRY_USERNAME`, `REGISTRY_PASSWORD`), qu'une pull request venue d'un fork ne voit pas ; les actions qui les voient sont figées par leur commit. Le registre passe par le proxy de Cloudflare, qui refuse les envois de plus de 100 Mo : la plus grosse couche de l'image en fait 45 une fois compressée. La machine de production est un PC x86_64, pour lequel les runners de GitHub construisent directement.

Écartés : une image par processus (tout serait en double) ; ghcr.io (le projet a son registre) ; construire sur la machine de production (rien n'y arriverait testé) ; le tag `latest` (il ne dit pas de quel commit vient l'image).

### J15. Déploiement par crochet

Choix du 5 novembre 2026, à la demande d'Emile. La production tourne sur la VM dev-external (R14) : elle vit dans `/opt/sibylle`, un clone du dépôt public, sous un utilisateur système `sibylle` (groupe `docker`), et son projet Compose `sibylle-prod` n'a aucun port publié.

Après l'envoi de l'image, le job « Deploy » de la CI appelle `https://sibylle.cc/hooks/deploy`, que nginx relaie à webhook (adnanh/webhook, paquet Debian) : il tourne sur la VM et n'écoute que sur son pont Docker (`172.30.0.1`), qu'une règle ufw ouvre aux réseaux Docker. La requête porte le commit et sa signature HMAC-SHA256 avec un secret partagé (`DEPLOY_WEBHOOK_SECRET` côté GitHub, `/etc/sibylle/webhook.env` côté VM). webhook lance un seul script, `deploy/update.sh` : le clone passe sur `main` (le commit doit y être), l'image est tirée, la base et les images envoyées sont sauvegardées, puis les services redémarrent et doivent se dire en bonne santé ; sinon, c'est le retour à la version précédente (dépôt et image), avec la commande qui restaure la base d'avant. Le journal revient à GitHub, dont le job échoue avec la mise à jour. Qui volerait le secret ne pourrait que redéployer ce qui est déjà sur `main`, ou lire le journal d'une mise à jour.

Cloudflare, gardé devant `sibylle.cc`, coupe une réponse qui tarde plus de 100 s (erreur 524), et une mise à jour dure plus longtemps (sauvegarde, puis jusqu'à 5 min pour la santé des services) ; aucune version de webhook (2.8.3 en février 2026) ne renvoie la sortie d'une commande au fil de l'eau. Le crochet `deploy` répond donc tout de suite (202) et lance la mise à jour en arrière-plan (`deploy/webhook/deploy.sh`), sous un identifiant propre à l'essai du job (`<run>-<essai>`) : son journal et son issue restent dans `deploy-logs/`, 30 jours. La CI interroge toutes les 10 s un second crochet signé, `deploy-status`, qui rend l'état et le journal. Chaque mise à jour faite ou manquée est aussi postée sur un salon Discord (`DISCORD_WEBHOOK_URL`), aussi quand `update.sh` est lancé à la main.

Les sauvegardes passent par `deploy/backup/backup.sh`, chaque nuit (un timer systemd remplace la tâche `backup` du Compose prévue d'abord) et avant chaque mise à jour.

Écartés : interroger le registre à intervalles réguliers (un délai à chaque mise à jour, et rien dans GitHub) ; Watchtower (projet d'origine archivé en décembre 2025 ; mise à jour conteneur par conteneur, sans sauvegarde ni retour arrière) ; un runner GitHub sur la machine (un dépôt public l'exposerait aux pull requests venues de forks) ; SSH depuis GitHub (un accès de plus à ouvrir par le VPS).

### J16. Image du site et nginx

Choix du 5 novembre 2026, à la demande d'Emile. L'interface et nginx forment une seule image, `registry.labnode.ovh/sibylle/web` (`deploy/nginx/Dockerfile`) : l'interface est construite avec le Node de `frontend/.nvmrc`, sur Debian comme les runners, puis servie par nginx 1.30 sur Alpine avec sa configuration de production (`deploy/nginx/templates/`). L'image se construit depuis la racine du dépôt, que `deploy/nginx/Dockerfile.dockerignore` réduit à `frontend/` et `deploy/nginx/`. Au démarrage, l'entrée de l'image tire le domaine de `PUBLIC_ORIGIN` (l'adresse que le serveur compare déjà à l'en-tête `Origin`), remplit les modèles avec envsubst (les seules variables `SIBYLLE_*` : celles de nginx restent intactes). nginx répond en HTTP simple sur 8443, sous son propre utilisateur, à NPM qui termine le TLS devant lui (R14).

Le workflow « Frontend » la construit à chaque pull request et, depuis `main`, l'envoie taguée `main` et `sha-<commit court>`, comme l'image du serveur. Le contrat d'API quitte ce workflow pour le sien : un changement du seul serveur ne reconstruit ni ne redéploie l'image du site. Les deux workflows appellent le même workflow « Deploy » (`.github/workflows/deploy.yml`), qu'on lance aussi à la main pour redéployer `main`. Quand un push touche les deux, la VM enchaîne deux mises à jour (une à la fois) ; la seconde apporte ce que la première n'a pas encore trouvé. `deploy/update.sh` suit les deux images ensemble : tirées, gardées en `previous`, remises en cas d'échec. L'image d'avant est lue sur le conteneur en service plutôt que sur le tag, qu'un `pull` a pu déplacer (une mise à jour arrêtée après avoir tiré, ou un `pull` à la main) : sinon la mise à jour suivante se croirait à jour et redémarrerait sans sauvegarde ni retour arrière possible. Le job « Deploy » interroge l'état à travers nginx, que la mise à jour peut redémarrer : il patiente 6 minutes sans réponse avant d'abandonner, de quoi couvrir le retour arrière d'un nginx cassé.

nginx résout `api` par le DNS de Docker (`resolve`, nginx 1.27.3 et plus) : un redéploiement recrée le conteneur de l'API sans qu'il faille redémarrer nginx. Un écouteur interne sur 8080, non publié, sert au contrôle de santé du conteneur. La carte de presse publique (`/carte/`, J11) est servie sur place, sans redirection interne, pour garder ses propres en-têtes.

Écartés : une image nginx qui monterait l'interface construite par la CI (la VM devrait recevoir des fichiers en plus de l'image) ; certbot (Cloudflare garde son proxy, R14) ; un seul workflow pour l'interface et le serveur, qui ne déploierait qu'une fois par push (il faudrait détecter à la main ce qui a changé dans chaque job).

### J17. Réactions en emoji, d'après des GIF

Choix du 6 novembre 2026, à la demande d'Emile. Les réactions rapides sont cinq emoji en pixel art de 16 × 16, dessinés d'après cinq GIF qu'il a choisis, dans cet ordre : `jackpot` (« Jackpot », la machine à sous : levier, rouleaux qui tournent, 7 7 7 et pièces), `yes` (« Yes ! », grand sourire et poing levé), `enfin` (« Enfin ! », les deux mains vers le ciel sous des étincelles), `serieux` (« Sérieux ? », les lunettes qui glissent et le sourcil qui monte) et `malaise` (« Malaise », la tête qui recule dans la haie). Ce sont des dessins originaux qui reprennent le geste de chaque GIF, sans ses personnages ni ses images, dans le style « Gazette » (principe VI) : la palette de la flamme (J8) et un contour à l'encre. Chacun a une image fixe et une animation. Au repos, la barre montre l'image fixe, pour qu'un fil de pronos ne bouge pas de partout ; l'animation se joue sous la souris (sur les écrans qui en ont une) ou le focus clavier, et une fois quand on vient de réagir. Sous « couper les animations », l'image fixe reste.

Les dessins sont du texte dans `frontend/src/ui/reactions/frames.ts`, une lettre par pixel comme la flamme, et une séquence dit quel dessin montrer à chaque pas. L'interface en fait une fois pour toutes une bande SVG (`data:`) que le CSS fait défiler pas à pas (`steps`) : rien à télécharger (principe I), et net à toutes les tailles. La révision 0022 convertit les réactions déjà données, une pour une, vers la plus proche : `bien_vu` → `jackpot`, `bravo` → `yes`, `rire` → `enfin`, `choc` → `serieux`, `doute` → `malaise`.

Écartés : les GIF eux-mêmes, dans une balise `<img>` (rien ne les arrête sous « couper les animations », et 3,9 Mo à charger) ou recadrés en bandes WebP (146 Ko, des photos illisibles à 32 pixels, hors du pixel art, et cinq boucles sous chaque prono) ; garder les anciennes clés en ne changeant que l'image (`rire` aurait montré « Enfin ! »).

### J18. Notifications proposées par l'appli installée

Choix du 7 novembre 2026, à la demande d'Emile (spec FR-102). Quand l'appli installée s'ouvre sur une rédaction (ajoutée à l'écran d'accueil depuis Chrome sur Android ou Safari sur iPhone, ou installée sur un ordinateur : `display-mode: standalone`), une fenêtre « Activer les notifications ? » propose les notifications push (`frontend/src/features/notifications/InstalledPushDialog.tsx`). Son bouton fait poser la question par le navigateur, toujours après un clic (T123). La fenêtre se ferme quand le navigateur a sa réponse ; elle reste ouverte si la question du navigateur a été écartée sans réponse ou si l'abonnement a échoué, pour réessayer ou choisir « Plus tard ». Une fois répondue (« Activer les notifications », « Plus tard », Échap ou le geste retour du téléphone), elle ne revient plus sur cet appareil (`localStorage`) : les réglages et l'offre après un pari restent pour changer d'avis. Rien n'est proposé quand les notifications sont déjà actives ou refusées dans le navigateur ; sans push dans le navigateur ou sur le serveur, la fenêtre attend une prochaine ouverture. Elle passe après la bonne nouvelle des pièces du lundi (J6), jamais par-dessus. Dans un onglet du navigateur, rien ne change : pas de fenêtre, et l'iPhone garde son explication (ajouter d'abord l'appli à l'écran d'accueil).

Écartés : demander l'autorisation du navigateur dès l'ouverture, sans clic (Safari et Firefox ne la demandent qu'après un geste, et un refus du navigateur est définitif : seuls ses réglages le changent) ; reposer la question à chaque ouverture tant que les notifications sont coupées (une fenêtre de plus à chaque lancement) ; la proposer aussi dans un onglet (les notifications push passent par l'appli installée, FR-100).

### J19. « Tuto » et « Charte » en pixel art

Choix du 20 novembre 2026, à la demande d'Emile (carte #27). « Tuto » est sur la une, au bout de la ligne de la petite carte de la rédaction : à gauche de la navigation sur un ordinateur, à droite de la carte sur un téléphone (« Installer l'appli », dans un onglet du navigateur, passe sous la carte quand la place manque). « Charte » est sur « La rédaction », dans la carte de la rédaction, à droite de son nom, et seulement si la rédaction a une charte. Ce sont deux dessins en pixel art, sans mot dessous : le livre ouvert sur sa couverture bleue, son signet rouge qui dépasse, et la charte, un parchemin entre deux rouleaux aux bouts dorés, avec son titre, ses lignes, une signature et un sceau de cire rouge. Ce sont de petites icônes fixes de 32 × 32, montrées à 32 pixels : un pixel de l'écran par pixel du dessin, nettes sur tous les écrans, chacune au milieu d'un carré de 44 pixels à toucher ; la fenêtre de la charte reprend le parchemin, deux fois plus grand. Les lecteurs d'écran disent ce que chacun ouvre, la souris aussi au survol : « Tuto : revoir les bases du jeu », « Charte : relire la charte de la rédaction ».

Les dessins sont du texte dans `frontend/src/features/welcome/art.ts`, une lettre par pixel comme les réactions (J17), dont `frontend/src/ui/pixelStrip.ts` fait une fois pour toutes une image SVG : rien à télécharger (principe I), net à toutes les tailles. À la même demande, la fenêtre de bienvenue a perdu son étape sur le classement et les saisons : le jeu y tient en cinq étapes, la dernière sur le rôle.

Écartés : les deux dessins côte à côte au milieu de leur colonne, sous le mot de la rédaction en chef de la une (ou à sa place) et en bas de « La rédaction » (Emile les a voulus chacun à sa place : les règles sur la page d'accueil, la charte sur « La rédaction ») ; deux boutons encadrés, chacun avec une icône de 12 × 12 et son mot (Emile a demandé à la place « des gif en pixel art », centrés) ; des dessins de 16 × 16 animés en boucle comme des GIF, au-dessus de leur mot, le livre qui tournait une page et le parchemin qui se roulait puis recevait son sceau (« c'est pas le bon design » : Emile a demandé d'enlever l'animation, de redessiner avec plus de pixels et d'enlever les mots) ; de vrais fichiers GIF (rien ne les arrête sous « couper les animations », comme en J17) ; les mêmes dessins montrés à 64 pixels, chaque pixel en faisant deux (Emile les a voulus plus petits).

### J20. Neige de Noël

Choix du 9 décembre 2026, à la demande d'Emile (carte #105 « Thème Noël ») : une neige en pixel art, du 1ᵉʳ décembre au 31 janvier. Elle suit la date de l'appareil (le mois de décembre ou de janvier), sans rien demander au serveur, et s'arrête d'elle-même dans la minute où février commence. Les flocons tombent sur toutes les pages, par-dessus la page et la barre d'onglets, sous les menus, la gerbe d'une partie gagnée, les notifications et les fenêtres ; ils ne disent rien aux lecteurs d'écran et laissent passer les clics. Il y en a quatre, du plus lointain au plus proche : un point, un grain de 2 × 2, une croix de 3 × 3 et un flocon de 5 × 5 à huit branches, de plus en plus grands et rapides ; chacun se balance un peu de gauche à droite. Ils sont bleu pâle à cœur lavande sur le papier clair, où le blanc disparaîtrait, blancs sur le papier sombre. Une vingtaine tombe sur un téléphone, environ soixante-dix sur un ordinateur.

Le pixel art vient d'un canevas trois fois plus petit que l'écran, que le navigateur agrandit sans lisser (`image-rendering: pixelated`) : chaque pixel d'un flocon est un carré de 3 × 3 px, et un flocon descend d'un tel carré à la fois, quinze fois par seconde, comme dans un vieux jeu (`frontend/src/ui/snowfall.ts`, `frontend/src/ui/Snow.tsx`). Les dessins sont du texte, une lettre par pixel, comme la flamme (J8) et les réactions (J17). Rien à télécharger (principe I), et le canevas s'arrête avec l'onglet caché (`requestAnimationFrame`).

Pas de neige dans les jeux (course, Pixel mystère et son musée, Wordle), dans les éditeurs de pixels (avatar, logo de la rédaction, dessin de Pixel mystère), où un pixel qui tombe pourrait passer pour un pixel du dessin, ni sur la carte de presse publique, souvent dans l'iframe d'un autre site. Sous « couper les animations » ou `prefers-reduced-motion`, rien ne tombe. Pendant la saison, « Neige de Noël » dans « Mes réglages » (Affichage) la coupe sur cet appareil (`localStorage`) ; l'interrupteur dit quand les animations coupées l'arrêtent déjà, et disparaît hors saison.

Écartés : des flocons en éléments HTML animés par le CSS (une centaine d'animations à suivre, et des flocons qui glissent en douceur plutôt que pixel par pixel) ; la neige derrière la page (les cartes la cachent presque toute sur un téléphone) ; un réglage enregistré sur le compte, comme le thème (une colonne et une révision de la base pour deux mois par an) ; une neige à activer soi-même (personne ne la verrait sans aller dans les réglages).

## Contenus à produire pendant l'implémentation

Ils ne bloquent pas la conception : la charte par défaut, les textes des e-mails, le jeu de réactions rapides (cinq emoji, J17), le catalogue de la collection et ses prix (couleurs, cadres ; les boules se gagnent), les codes secrets, les modèles d'avatars et les fonds de carte d'organisation.
