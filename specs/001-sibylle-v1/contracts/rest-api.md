# Contrat REST : Sibylle v1

**Feature**: `001-sibylle-v1` | **Plan**: [../plan.md](../plan.md) | **Modèle**: [../data-model.md](../data-model.md)

Ce document fixe les routes, les droits et les charges utiles. L'OpenAPI généré par FastAPI (`/api/openapi.json`) en est la forme exécutable ; l'interface en tire ses types (`frontend/src/api/schema.d.ts`), vérifiés à jour en CI.

## Conventions

- Base : `https://<domaine>/api`. JSON en UTF-8, champs en `snake_case`, instants en ISO 8601 UTC, dates en `AAAA-MM-JJ`.
- Authentification : cookie de session `sibylle_session` (`HttpOnly; Secure; SameSite=Lax`). Toute requête qui modifie (`POST`, `PUT`, `PATCH`, `DELETE`) exige l'en-tête `X-Sibylle: 1` et un `Origin` égal au domaine.
- Droits : colonne **Qui**. `Public` = sans session ; `Compte` = session valide ; `Membre` = membre actif de `{org}` ; `Journaliste` = rôle `journalist` ou `editor` ; `Réd. chef` = rôle `editor`.
- Isolation : une ressource d'une autre organisation répond `404`, jamais `403`, pour ne pas révéler son existence.
- Pagination : `?cursor=<opaque>&limit=<1..100>` ; réponse `{ "items": [...], "next_cursor": "..." | null }`.
- Erreurs : `{ "error": { "code": "<code>", "message": "<texte traduit>", "fields": { "<champ>": "<code>" } } }`.

| HTTP | code | Quand |
|---|---|---|
| 401 | `not_authenticated` | pas de session valide |
| 401 | `invalid_credentials` | e-mail ou mot de passe incorrect à la connexion |
| 403 | `forbidden` | rôle insuffisant dans l'organisation |
| 404 | `not_found` | absent ou hors de l'organisation |
| 409 | `invalid_state` | transition interdite (prono non ouvert, déjà résolu…) |
| 409 | `already_bet`, `insufficient_balance`, `insufficient_coins`, `pseudo_taken`, `email_taken`, `invitation_invalid`, `token_invalid`, `last_editor`, `attempts_exhausted`, `game_not_scheduled` | règles métier (`token_invalid` : lien de vérification ou de réinitialisation expiré ou déjà utilisé ; `game_not_scheduled` : jeu absent du programme de la semaine) |
| 413 | `too_large` | image > 5 Mo |
| 422 | `validation_error` | champs invalides (`fields`) |
| 429 | `rate_limited` | trop de tentatives |

## Comptes et session

L'inscription, la connexion, les mots de passe et la confirmation d'adresse passent par Keycloak
depuis la fonctionnalité 002 : les routes `/auth/*` et celles de `/me` qui en dépendent sont
décrites dans `specs/002-keycloak-auth/contracts/auth.md`, qui remplace ici `POST /auth/signup`,
`POST /auth/login`, `POST /auth/verify-email`, `POST /auth/password-reset`,
`POST /auth/password-reset/confirm` et `POST /me/password` (retirées).

| Méthode | Route | Qui | Corps → Réponse |
|---|---|---|---|
| GET | `/auth/login`, `/auth/callback` | Public | l'aller-retour par Keycloak : `specs/002-keycloak-auth/contracts/auth.md` |
| POST | `/auth/logout` | Compte | → `204` ; ferme aussi la session Keycloak (002) |
| POST | `/auth/verify-email/resend` | Compte | → `204` ; Keycloak envoie l'e-mail (002) |
| GET | `/me` | Compte | → `Me` |
| PATCH | `/me` | Compte | `{theme?, reduce_motion?, locale?}` → `Me` ; les noms changent dans Keycloak (002) |
| GET | `/me/export` | Compte | → fichier JSON `sibylle-mes-donnees-AAAA-MM-JJ.json` (compte, rédactions, paris, relevés de lauriers et de pièces, collections, trophées, signalements, préférences, appareils sans leur adresse push) ; les paris, lauriers, messages et signalements d'un prono supprimé y restent, marqués par `prono_deleted_at` |
| DELETE | `/me` | Compte | `{confirm: true}` → `204` (cookie effacé) ; `409 last_editor` avec `fields.org_id` si seule rédaction en chef d'une rédaction qui a d'autres membres |
| GET | `/me/notification-prefs` | Compte | → `[{type, channel, enabled}]` |
| PUT | `/me/notification-prefs` | Compte | `[{type, channel, enabled}]` → idem |
| GET | `/push/vapid-public-key` | Compte | → `{key}` (`null` si le serveur n'a pas de clés VAPID) |
| POST | `/me/push-subscriptions` | Compte | `{endpoint, keys: {p256dh, auth}}` → `201 {id}` ; un appareil déjà connu revient au compte connecté ; `422` si `endpoint` n'est pas un service push de navigateur |
| DELETE | `/me/push-subscriptions/{id}` | Compte | → `204` |
| GET | `/orgs/{org}/notifications` | Membre | → `{unread, items: [{id, type, prono_id, question, created_at, read_at}]}` : ses notifications dans la rédaction (sans celles passées à `skipped`), les 50 plus récentes d'abord, et combien sont non lues |
| GET | `/orgs/{org}/notifications/unread` | Membre | → `{total, pronos: [{prono_id, state, section_id, unread}]}` : les bulles des menus ([notifications.md](notifications.md#dans-lappli)), par prono, le plus récemment notifié d'abord |
| POST | `/orgs/{org}/notifications/read` | Membre | `{prono_id?}` ou sans corps → `204` : marque lues ses notifications sur ce prono (il l'a ouvert), ou toutes |
| POST | `/orgs/{org}/notifications/{id}/read` | Membre | → `204` ; `404` si ce n'est pas l'une des siennes dans la rédaction |

`Me` = `{id, email, first_name, last_name, email_verified, theme, reduce_motion, locale, welcomed, memberships: [{org: OrgCard, membership: MemberSelf, waiting, sole_editor}]}`. `waiting` est la bulle de la rédaction dans les listes de rédactions : la somme des bulles de ses menus ([notifications.md](notifications.md#dans-lappli)). C'est la seule réponse qui contient le nom, le prénom et l'e-mail.

## Organisations, invitations, membres

| Méthode | Route | Qui | Corps → Réponse |
|---|---|---|---|
| POST | `/orgs` | Compte | `{title, background_key, logo?, pseudo, avatar}` → `201 {org: Org, membership: MemberSelf}` ; le créateur est `editor` ; sans `logo`, la rédaction prend le logo par défaut |
| GET | `/orgs/{org}` | Membre | → `Org` (carte, réglages de lauriers, charte, mot de la rédaction en chef, `member_count`, `edition_number` : le jour de la rédaction, « N° 305 », `my_membership`) |
| PATCH | `/orgs/{org}` | Réd. chef | `{title?, logo?, background_key?, starting_balance?, max_base_gain?, early_bird_pct?, early_bird_count?, editor_note?, charter?}` → `Org` ; `logo: null` remet le logo par défaut (`OrgCard.logo` n'est jamais `null`) |
| DELETE | `/orgs/{org}` | Réd. chef | → `204` ; suppression douce : la rédaction disparaît aussitôt pour tous ses membres (`404` partout), et ni ses invitations ni son code ne laissent entrer ; rien n'est effacé, et `sibylle orgs restore <org>` la rend telle qu'elle était (`sibylle orgs deleted` liste les rédactions supprimées) |
| POST | `/orgs/{org}/access-code` | Réd. chef | → `{access_code}` (nouveau code ; l'ancien ne marche plus) |
| DELETE | `/orgs/{org}/access-code` | Réd. chef | → `204` (désactive) |
| POST | `/join/preview` | Compte | `{token}` ou `{code}` → `{org: OrgCard, member_count, places_left, invited_by_pseudo, role, charter, already_member}` (`role` : celui de l'invitation, `reader` par le code) ou `409 invitation_invalid` |
| POST | `/join` | Compte | `{token \| code, pseudo, avatar, charter_accepted: true}` → `201 {org, membership}` ; chacun prend le rôle de l'invitation (`reader` par le code) ; un ancien membre retrouve son profil |
| GET | `/orgs/{org}/invitations` | Réd. chef | → `[Invitation]` |
| POST | `/orgs/{org}/invitations` | Réd. chef | `{kind: "link", max_uses, expires_at, role?}` → `201 {invitation, url}` (l'URL n'est montrée qu'une fois) ; `{kind: "email", email, role?}` → `201 {invitation}` et envoi ; `role` : `reader` (par défaut), `journalist` ou `editor` |
| DELETE | `/orgs/{org}/invitations/{id}` | Réd. chef | → `204` (révoque) |
| GET | `/orgs/{org}/members` | Membre | → `[MemberPublic + {streak, balance}]` : `streak`, la chaîne de victoires en cours (research.md J8) ; `balance`, ses lauriers verts, ceux que montre sa carte de presse (la rédaction en chef les ajuste depuis cette liste) |
| GET | `/orgs/{org}/members/{member}` | Membre | → `PressCard` (carte de presse : pseudo, avatar, cadre, rôle, arrivée, statistiques `{laurels, pronos_played, settled, wins, success_rate, streak, best_streak}` (`laurels` : les lauriers verts, le solde, le même nombre que dans l'en-tête du membre), trophées `{id, season, score, rank, podium}`, collection, `showcase`) ; tout membre de la rédaction peut la lire |
| PATCH | `/orgs/{org}/members/me` | Membre | `{pseudo?, avatar?, avatar_frame_item_id?, avatar_animation_item_id?, showcase?: [{kind: "item" \| "trophy", id}], card_public?}` → `MemberSelf` ; `showcase` remplace toute la sélection : 3 au plus (`fields.showcase` : `too_many`, `duplicate`, `not_owned`) ; `card_public` rend la carte publique ou privée (US15), et la première mise en public tire `card_token` |
| DELETE | `/orgs/{org}/members/me` | Membre | → `204` (quitter ; la dernière personne qui part ferme la rédaction) ; `409 last_editor` avec `fields.org_id` |
| PATCH | `/orgs/{org}/members/{member}/role` | Réd. chef | `{role}` → `MemberPublic` ; `409 last_editor` si on retire la dernière |
| DELETE | `/orgs/{org}/members/{member}` | Réd. chef | → `204` (retire un membre) |
| POST | `/orgs/{org}/members/{member}/adjustments` | Réd. chef | `{amount (≠ 0), reason}` → `201 LedgerEntry` |
| GET | `/orgs/{org}/members/me/ledger` | Membre | `?cursor=&limit=` → `{items: [LedgerEntry], next_cursor}` (relevé, du plus récent au plus ancien ; `settlement_kind` : le type du règlement qui a écrit l'entrée, ou `null`) |
| GET | `/orgs/{org}/sections` | Membre | → `[Section]` |
| POST | `/orgs/{org}/sections` | Réd. chef | `{name}` → `201 Section` |
| PATCH | `/orgs/{org}/sections/{id}` | Réd. chef | `{name?, position?}` → `Section` |
| DELETE | `/orgs/{org}/sections/{id}` | Réd. chef | → `204` (archive si utilisée) |

`PressCard.showcase` = `[{kind: "item", item} | {kind: "trophy", trophy}]`, dans l'ordre choisi ; un objet qui n'appartient plus au membre n'y figure pas.

`MemberPublic` = `{id, pseudo, avatar, frame, animation, role, joined_at}` (`frame` et `animation` : les clés du cadre et de l'animation portés, ou `null`), jamais de nom, prénom ni e-mail. `MemberSelf` ajoute `balance` (lauriers verts), `gold` (lauriers en or : solde plus mises en jeu), `season_score`, `coins`, `unlocked_colors`, `card_public` et `card_token` (l'adresse de la carte publique est `/carte/<card_token>` ; `null` tant que la carte n'a jamais été publique).

## Pronos et paris

| Méthode | Route | Qui | Corps → Réponse |
|---|---|---|---|
| GET | `/orgs/{org}/front-page` | Membre | → `FrontPage` : `{headline, open, open_count, to_designate (journalistes seulement), latest_results, leaderboard_top (les cinq premiers de la saison par lauriers verts, puis la ligne du membre s'il n'en est pas ; chaque ligne avec sa streak), leaderboard_period ("2026-autumn"), editor_note}` ; `headline` et `open` sont des `FrontProno` = `PronoSummary` + `{options, distribution}` (la jauge de la une) ; l'encadré des jeux lit `GET /orgs/{org}/games` |
| GET | `/orgs/{org}/pronos` | Membre | `?state=&section=&cursor=` → `[PronoSummary + {my_in_coins}]` (`my_in_coins` : le pari en vigueur du membre sur ce prono se règle en pièces, sa saison étant close ; la liste montre alors la cagnotte en pièces) |
| POST | `/orgs/{org}/pronos` | Membre | `PronoInput` → `201 PronoDetail` ; état `open`/`scheduled` pour un·e journaliste, `proposed` pour un·e lecteur·rice |
| GET | `/orgs/{org}/pronos/{id}` | Membre | → `PronoDetail` ; `404` pour un prono supprimé |
| PATCH | `/orgs/{org}/pronos/{id}` | créateur journaliste, Réd. chef | `PronoInput` partiel → `PronoDetail` ; tout avant le premier pari ; ensuite, tant que le prono est `open` ou `closed`, `422` avec `fields.<champ>: locked_after_bets` pour un changement de `kind`, `options`, `open_ended`, `base_gain`, `number_unit`, `opens_at` (et `closes_at` d'un prono clos), `fields.closes_at: not_later` pour une clôture avancée ; `409 invalid_state` pour un prono résolu, annulé, refusé, ou clos sans pari ; chaque changement est noté dans `events` (`edited`) |
| POST | `/orgs/{org}/pronos/{id}/validate` | Journaliste | `{base_gain?}` → `PronoDetail` |
| POST | `/orgs/{org}/pronos/{id}/reject` | Journaliste | `{reason?}` → `PronoDetail` |
| POST | `/orgs/{org}/pronos/{id}/bets` | Membre | `{option_id \| number_value \| date_value, stake}` → `201 Bet` ; `stake` entier d'au moins 1 (`422` avec `fields.stake: too_low` pour 0, `greater_than_equal` pour une mise négative) ; erreurs `invalid_state`, `already_bet`, `insufficient_balance` (mise au-dessus du solde) |
| POST | `/orgs/{org}/pronos/{id}/close` | Journaliste | sans corps → `PronoDetail` ; un prono `open` qui n'est pas une date « sans fin » (`409 invalid_state` sinon) : les paris s'arrêtent, `closes_at` devient l'heure de la clôture (l'ancienne reste dans l'historique, `result_expected_at` ne change pas) |
| POST | `/orgs/{org}/pronos/{id}/resolve` | Journaliste | `{correct_option_ids}` ou `{result_number}` ou `{result_date}` → `PronoDetail` (avec `special_edition`), même avant `result_expected_at` |
| POST | `/orgs/{org}/pronos/{id}/relaunch` | Journaliste | `{closes_at, result_expected_at?, reason}` → `PronoDetail` |
| POST | `/orgs/{org}/pronos/{id}/correct` | Réd. chef | même corps que `resolve` → `PronoDetail` |
| POST | `/orgs/{org}/pronos/{id}/cancel-result` | Réd. chef | `{reason?}` → `PronoDetail` ; un prono `resolved` seulement (`409 invalid_state` sinon) : les gains sont repris, les mises restent en jeu et le prono redevient `closed` (`open` pour une date « sans fin ») |
| POST | `/orgs/{org}/pronos/{id}/cancel` | Réd. chef | `{reason}` → `PronoDetail` |
| DELETE | `/orgs/{org}/pronos/{id}` | Réd. chef | → `204` ; un prono annulé seulement (`409 invalid_state` sinon). Une marque (`deleted_at`) : le prono quitte les listes, la une et les bulles, sa page et tout ce qui en dépend (paris, discussion, réactions, signalements) répondent `404` ; ses écritures de lauriers restent, et les remboursements avec, dans l'historique des membres |
| PUT | `/orgs/{org}/pronos/{id}/reactions/{emoji}` | Membre | → `204` (ajoute ; un seul emoji, encodé dans l'URL, sinon `422` ; `409 too_many_reactions` au-delà de vingt autres emojis que les cinq rapides) |
| DELETE | `/orgs/{org}/pronos/{id}/reactions/{emoji}` | Membre | → `204` (retire) |
| GET | `/orgs/{org}/pronos/{id}/messages` | Membre | `?before=<message>&limit=` → `{items: [Message], has_more}` : les `limit` messages (20 par défaut, 50 au plus) écrits avant `before`, ou les derniers, rangés du plus ancien au plus récent ; `has_more` dit s'il en reste de plus anciens ; `409 invalid_state` pour un prono proposé ou refusé (`404` pour qui ne le voit pas) |
| POST | `/orgs/{org}/pronos/{id}/messages` | Membre | `{body}` → `201 Message` ; `409 invalid_state` pour un prono proposé ou refusé ; `422` si `body` est vide une fois les espaces retirés, ou dépasse 500 caractères |
| DELETE | `/orgs/{org}/pronos/{id}/messages/{message}` | auteur·rice, Réd. chef | → `204` ; `403` pour le message d'un autre |
| PUT | `/orgs/{org}/pronos/{id}/messages/{message}/like` | Membre | → `204` (aime ; deux fois ne change rien) |
| DELETE | `/orgs/{org}/pronos/{id}/messages/{message}/like` | Membre | → `204` (n'aime plus) |
| GET | `/orgs/{org}/briefs` | Membre | `?state=published\|scheduled\|draft&cursor=&limit=` → `{items, next_cursor}` ; publiées (par défaut) de la plus récente à la plus ancienne ; `scheduled` (la prochaine d'abord) et `draft` (les siens seulement) : journalistes et rédaction en chef, `403` sinon |
| POST, PATCH | `/orgs/{org}/briefs[/{id}]` | Journaliste | `state` (`published` par défaut à la création) et `publish_at`, obligatoire et à venir pour `scheduled` (`422`, `fields.publish_at: missing` ou `in_past`) ; une brève publiée le reste (`409 invalid_state`) ; seul·e son auteur·rice remet une brève programmée en brouillon (`403`) ; `404` pour le brouillon d'un autre |
| GET, POST | `/orgs/{org}/briefs/{id}/messages` | Membre | la discussion d'une brève, comme celle d'un prono (mêmes paramètres, mêmes réponses), ouverte dès sa publication ; `404` pour une brève pas encore publiée, supprimée ou d'une autre rédaction |
| DELETE | `/orgs/{org}/briefs/{id}/messages/{message}` | auteur·rice, Réd. chef | → `204` ; `403` pour le message d'un autre |
| PUT, DELETE | `/orgs/{org}/briefs/{id}/messages/{message}/like` | Membre | → `204` (aime, n'aime plus) |
| PUT, DELETE | `/orgs/{org}/briefs/{id}/reactions/{emoji}` | Membre | → `204`, comme sous un prono (mêmes règles, même limite) ; la page d'une brève (`GET`, `POST` et `PATCH` sur `/orgs/{org}/briefs[/{id}]`) porte `reactions`, `my_reactions` et `reactors`, pas les listes |
| POST | `/orgs/{org}/pronos/{id}/reports` | Membre | `{kind: "result_error" \| "content", message?}` → `201 Report` |
| POST | `/orgs/{org}/uploads` | Membre | `multipart/form-data` `file` → `201 {id, width, height}` |
| GET | `/orgs/{org}/uploads/{id}` | Membre | → `image/webp` |

`PronoInput` = `{kind, question, description?, section_id, options?: [label], member_ids?: [uuid], base_gain, link_url?, image_id?, opens_at?, closes_at?, open_ended?, result_expected_at?, number_unit?}`. `description` : texte libre sous la question, espaces autour retirés, vide ou absent = `null`, 1 000 caractères au plus (`422 validation_error` avec `fields.description: string_too_long`) ; modifiable même après le premier pari. `member_ids` : pour `kind: "member"` seulement (sinon `fields.member_ids: not_allowed`, et `options` interdit pour `member`), les membres de la rédaction qui seront les réponses, dans l'ordre : au moins deux (`fields.member_ids: too_few`), chacun une fois (`invalid`), actifs dans la rédaction (`unknown`), sauf ceux que le prono désigne déjà ; après le premier pari, un changement donne `fields.options: locked_after_bets`.

`PronoDetail` = `PronoSummary` + `{description, image_id, options: [{id, label, member?: MemberPublic, is_correct, count, stake_total, share_pct}], bets: [{member: MemberPublic, answer, stake, rank, placed_at, outcome, payout, in_coins}], my_bet, can_rebet, rebet_from, can_edit, can_delete, locked_fields, pot, reactions: {emoji: count}, my_reactions, reactors: {emoji: [pseudo]}, events: [PronoEvent], special_edition?: {winners: [{member, payout, in_coins}], pot_lost: bool, settlement_seq, settled_by: MemberPublic}, rejected_reason?, my_reports: [Report]}` (`can_rebet` : un prono de date « sans fin » ouvert où le membre peut parier une nouvelle date ; `rebet_from` : le jour (Paris) à partir duquel il ou elle le pourra, le lendemain de sa date et au plus tôt le 1er du mois qui suit son dernier pari, `null` sans pari en vigueur ou hors prono « sans fin » ouvert ; `my_reports` : les signalements du membre sur ce prono, avec la note de traitement ; `locked_fields` : avec `can_edit`, ce que sa modification ne peut plus changer, vide avant le premier pari ; `can_delete` : le bouton « Supprimer le prono », pour la rédaction en chef sur un prono annulé ; `description` : le texte sous la question, ou `null`, jamais dans `PronoSummary` ; `reactors` : pour chaque emoji donné, les pseudos des autres membres qui l'ont donné, dans l'ordre, sans le membre qui lit). Pour un prono de nombre ou de date, `options` est remplacé par `distribution` (valeurs regroupées en tranches pour l'affichage, chacune `{label, count, stake_total, share_pct}`). `count` est le nombre de paris en vigueur sur la réponse ou la tranche, `stake_total` leurs lauriers misés, et `share_pct` la part de ces lauriers parmi les lauriers misés sur les paris en vigueur du prono, arrondie (0 tant que rien n'est misé).

`PronoEvent` = `{kind, at, data, by: MemberPublic | null}` (`by` : qui l'a fait, `null` pour le `worker`) ; `data` d'un `edited` : `{changes: [{field, before, after}]}` (data-model.md).

`PronoSummary` = `{id, number, kind, question, section, state, base_gain, opens_at, closes_at, open_ended, result_expected_at, bet_count, pot, relaunch_count, message_count, created_by: MemberPublic, image_url?, past_season}` (`past_season` : publié dans une saison terminée ; la liste le marque « ANCIENNE SAISON » tant qu'il est ouvert).

`Message` = `{id, author: MemberPublic, body, created_at, likes, liked, likers: [pseudo], can_delete}` : `liked`, si le membre qui lit l'aime ; `likers`, les pseudos de qui l'aime, dans l'ordre des « J'aime » ; `can_delete`, pour son auteur·rice et la rédaction en chef.

## Classements, signalements, collection

| Méthode | Route | Qui | Corps → Réponse |
|---|---|---|---|
| GET | `/orgs/{org}/leaderboard` | Membre | `?metric=laurels\|wins&period=month\|season\|all_time` (pas de `month` pour `laurels` : `422`, `period: not_for_metric`) → `{period_label, rows: [{rank, member: MemberPublic, value, is_me, streak}]}` ; `streak` : la chaîne de victoires en cours, quelle que soit la période |
| GET | `/orgs/{org}/seasons/current` | Membre | → `{year, name, starts_at, ends_at}` |
| GET | `/orgs/{org}/reports` | Réd. chef | `?state=open` → `[Report]` |
| POST | `/orgs/{org}/reports/{id}/handle` | Réd. chef | `{state: "resolved" \| "dismissed", note?}` → `Report` |
| GET | `/orgs/{org}/catalog` | Membre | → `[{item, price, regular_price, discount_pct, discount_until, owned}]` : ce qui est à vendre (couleurs, cadres, animations), plus les objets sans prix que le membre a débloqués ; les boules ne sont jamais à vendre. `price` est le prix de cette semaine : pour la promotion de la semaine (un seul objet), `discount_pct` vaut 20, 30, 40 ou 50, `regular_price` le prix habituel et `discount_until` le lundi suivant 00:00 (Paris) ; sinon ces trois champs valent `null` |
| POST | `/orgs/{org}/catalog/{item}/purchase` | Membre | `{price?}` (le prix affiché) → `201 {owned_item, coins}` ; payé en pièces, au prix de la semaine ; `insufficient_coins` ; `409 price_changed` si `price` n'est plus le prix de la semaine |
| GET | `/orgs/{org}/coins/weekly` | Membre | → `WeeklyCoins` ou `null` : la dernière conversion pas encore annoncée (montant > 0) |
| POST | `/orgs/{org}/coins/weekly/seen` | Membre | `{week_start}` → `204` ; la fenêtre ne revient plus pour cette semaine ni les précédentes |
| GET | `/orgs/{org}/coins/season` | Membre | → `SeasonCoins` ou `null` : la dernière fin de saison pas encore annoncée au membre |
| POST | `/orgs/{org}/coins/season/seen` | Membre | `{year, name}` → `204` ; la fenêtre ne revient plus pour cette saison ni les précédentes ; `422` pour une saison inconnue ou pas finie |
| POST | `/orgs/{org}/secret-codes/redeem` | Membre | `{code}` → `201 {item}` ; limité en débit |

`WeeklyCoins` = `{week_start, gold, amount}` : le lundi de la conversion, les lauriers en or de ce moment-là et les pièces reçues.

`SeasonCoins` = `{season: {year, name}, gold, amount, trophy: {rank, podium, players} | null}` : la saison finie, ses lauriers en or (ceux du trophée) et les pièces qu'ils sont devenus ; `trophy` pour qui a joué dans la saison, avec son rang et le nombre de membres qui ont reçu une boule.

## Jeux de la semaine

| Méthode | Route | Qui | Corps → Réponse |
|---|---|---|---|
| GET | `/orgs/{org}/games` | Membre | → `{scheduled, runner, pixel}`. `scheduled` : les jeux de la semaine en cours, parmi `"runner"` et `"pixel"`. `runner` : `{week_start, attempts_left, my_best, top: [{member, score, rank}] (10 premiers)}`, ou `null` si la course n'est pas au programme. `pixel` : `PixelStatus \| null` (hors programme, seulement le dernier dessin terminé, avec son mot) |
| POST | `/orgs/{org}/games/runner/runs` | Membre | → `201 {run_id, seed}` (une partie ouverte compte comme un essai, même jamais finie) ; `409 attempts_exhausted` ; `409 game_not_scheduled` si la course n'est pas au programme de la semaine |
| POST | `/orgs/{org}/games/runner/runs/{run}/finish` | Membre | `{score, duration_ms}` → `{score, my_best, rank}` ; `409 run_finished` ; `409 game_not_scheduled` si la course n'est plus au programme de la semaine de la partie ; `422` si invraisemblable (`score` au-delà de 90 points par seconde, `duration_ms` plus longue que la partie ou au-delà de 30 min) |
| GET | `/orgs/{org}/games/pixel` | Membre | → `PixelStatus \| null` : `{puzzle_id, size, author: MemberPublic, description, revealed, revealed_count, letters, guesses_left_today, finds: [{member, rank}], found_by_me, mine, state, word, words, ends_at, reveal_anchor_at, reveal_anchor_count, rushed, gain_now, author_earned, next_start_at}`. `ends_at` : la fin effective du dessin en cours sauf si tout le monde trouve avant, quand ses derniers pixels se dévoilent (08:00 à J+7 de son démarrage, ou plus tôt la fin de la règle des 50 % ou le lundi 00:00 d'une semaine sans Pixel mystère ; research.md J4), `null` une fois terminé, comme l'ancre. Les pixels vont en ligne droite de `reveal_anchor_count` à `reveal_anchor_at` jusqu'au total à `ends_at` ; `gain_now` = `50 − arrondi(47 × dévoilés / total)`, `null` pour qui ne peut pas jouer. `rushed` : la règle des 50 % a avancé la fin (compte à rebours rouge). `next_start_at` : une fois le dessin terminé, quand le suivant peut démarrer (le premier 12:00 au moins 4 h après la fin, ou après la fin qu'avait le dessin quand tout le monde a trouvé ; research.md J4), `null` en cours. `revealed` : le dessin en base64, un octet par pixel, 255 pour un pixel encore caché ; dessin entier et `word` seulement pour qui a trouvé, pour l'auteur·rice ou à la fin (sinon `word` vaut `null`). `author` : qui a fait le dessin, pour tout le monde, même en cours de partie ; `description` aussi (sa légende, ou `null`). Le dessin actif, ou le dernier terminé tant que le suivant n'a pas démarré ; hors programme, seulement le dernier dessin terminé |
| POST | `/orgs/{org}/games/pixel/guesses` | Membre | `{word}` → `{correct, rank, laurels, guesses_left_today}` ; `403` pour l'auteur·rice ; `409 attempts_exhausted` au 4ᵉ essai du jour ; `409 invalid_state` sans dessin actif ou après avoir trouvé ; `409 game_not_scheduled` si Pixel mystère n'est pas au programme de la semaine |
| GET | `/orgs/{org}/games/pixel/museum` | Membre | → `[{puzzle_id, size, drawing: PixelImage, word, description, author: MemberPublic, finished_at, found_count}]` : le musée, les dessins dont la partie est terminée (`finished`), du plus récent au plus ancien (`finished_at`), entiers, avec leur mot principal, leur description (ou `null`), leur auteur·rice et le nombre de personnes qui l'ont trouvé ; jamais un dessin en attente ou en cours. Ouvert à tout membre, même une semaine sans Pixel mystère |
| GET | `/orgs/{org}/games/pixel/puzzles` | Journaliste | → `[{puzzle_id, state, size, author: MemberPublic, letters, mine, word, drawing, description, created_at}]` : le dessin en cours puis ceux qui attendent, chacun avec son auteur·rice ; `word`, `drawing` et `description` seulement pour ses propres dessins, pour garder la surprise des dessins à venir |
| POST | `/orgs/{org}/games/pixel/puzzles` | Journaliste | `{drawing: PixelImage, word, other_words?, description?}` → `201` (même forme qu'un élément de la file : `state` dit s'il démarre tout de suite ou attend ; une semaine sans Pixel mystère, il attend) ; `422` si le mot n'est pas fait de lettres (2 au moins, 24 caractères au plus). `description` : facultative, texte libre, espaces autour retirés, vide ou absente = `null`, 280 caractères au plus (`422 validation_error` avec `fields.description: string_too_long`) |
| PATCH | `/orgs/{org}/games/pixel/puzzles/{puzzle}` | Auteur·rice du dessin | `{drawing?, word?, other_words?, description?}` → même forme qu'un élément de la file ; les champs absents ne changent pas, `other_words` remplace tous les autres mots, `description` `null` ou vide l'efface (`drawing`, `word` et `other_words` ne peuvent pas valoir `null`). En attente (`queued`) : tout, avec les vérifications du `POST` (couleurs débloquées, mots, 5 au plus, sans doublon une fois normalisés, `422` sinon) ; si la taille du dessin change, ses pixels se dévoileront dans un nouvel ordre. En cours (`active`) : la description seulement (l'événement `games.pixel.edited` part), tout autre champ donné, même inchangé, donne `422 validation_error` avec `fields.<champ>: locked`. Terminé : `409 invalid_state`. `403 forbidden` pour tout autre membre, rédaction en chef comprise ; `404` pour un dessin d'une autre rédaction |
| GET | `/orgs/{org}/games/schedule` | Réd. chef | → `GameSchedule` |
| PUT | `/orgs/{org}/games/schedule/default` | Réd. chef | `{games}` → `GameSchedule` : les jeux d'une semaine ordinaire, à partir de la semaine suivante |
| PUT | `/orgs/{org}/games/schedule/weeks/{week_start}` | Réd. chef | `{games}` → `GameSchedule` ; `422` avec `fields.week_start` : `not_monday`, ou `out_of_range` hors de la semaine en cours et des 3 suivantes. Pour la semaine en cours, un jeu retiré s'arrête aussitôt (research.md J7) et l'événement `games.schedule.changed` part |
| DELETE | `/orgs/{org}/games/schedule/weeks/{week_start}` | Réd. chef | → `GameSchedule` : la semaine redevient ordinaire ; `409 invalid_state` pour la semaine en cours ; `422` comme ci-dessus |

`GameSchedule` = `{default: [game], weeks: [{week_start, games: [game], planned}]}`. `default` : les jeux d'une semaine ordinaire à partir de la semaine suivante. `weeks` : la semaine en cours puis les 3 suivantes, avec leurs jeux ; `planned` est vrai si la semaine a son propre programme. Un `game` vaut `"runner"` ou `"pixel"` ; une liste `games` revient dans cet ordre, sans doublon, et peut être vide.

## Divers

| Méthode | Route | Qui | Réponse |
|---|---|---|---|
| GET | `/health` | Public | `{status: "ok", db: "ok"}` |
| GET | `/content` | Public | `{avatars: [{key, name, image}], logos: [...], backgrounds: [clé], charter}` : modèles d'avatars et de logo, fonds de carte, charte par défaut |
| GET | `/ws` | Compte | passage en WebSocket, voir [realtime.md](realtime.md) |
| GET | `/public/cards/{token}` | Public | → `PublicCard` (US15) ; `404 not_found` si la carte est privée, si son membre a quitté la rédaction ou supprimé son compte, ou si le jeton est inconnu ; `429 rate_limited` au-delà de 600 lectures par IP en 10 minutes |

`PublicCard` = `{newsroom: {title, logo}, pseudo, avatar, frame, animation, role, joined_at, card_number, stats, showcase}` : la carte seule, sans l'identifiant du membre, ses trophées ni sa collection hors des objets mis en avant.

## Tests de contrat attendus

- Pour chaque route : la réponse respecte le schéma OpenAPI.
- Pour chaque route sous `/orgs/{org}` : un compte d'une autre organisation reçoit `404` ; un rôle insuffisant reçoit `403`.
- Aucune réponse, hors `/me` et `/me/export`, ne contient `email`, `first_name` ou `last_name`.
- Les requêtes qui modifient sans `X-Sibylle` ou avec un autre `Origin` reçoivent `403`.
