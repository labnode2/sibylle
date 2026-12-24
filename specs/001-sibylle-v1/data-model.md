# Data Model: Sibylle v1

**Feature**: `001-sibylle-v1` | **Date**: 2026-11-01 | **Plan**: [plan.md](plan.md)

PostgreSQL 18. Identifiants `uuid` (v7, triables par date) sauf mention contraire ; instants en `timestamptz` (UTC) ; lauriers en `integer`. Les noms de tables et de colonnes sont en anglais, comme le code ; le vocabulaire de l'interface (prono, pari, rédaction…) est donné entre parenthèses.

## Types communs

- **PixelImage** (`jsonb`) : `{ "size": 16 | 32, "palette": "base-v1", "pixels": "<base64>" }`. `pixels` contient `size × size` octets, un indice de palette par pixel, 0 = transparent. Validé par le serveur : taille exacte, indices connus, couleurs hors palette de base possédées par le membre (voir `owned_items`).
- **Role** : `reader` (lecteur·rice), `journalist` (journaliste), `editor` (rédaction en chef).
- **PronoKind** : `choice`, `yes_no`, `number`, `date`, `member` (« Qui ? » : les réponses sont des membres de la rédaction).

## Comptes

### accounts (compte)

| Colonne | Type | Règles |
|---|---|---|
| id | uuid | PK |
| email | citext | unique ; `NULL` après suppression |
| password_hash | text | Argon2id ; `NULL` après suppression |
| first_name, last_name | text | privés, jamais exposés à un autre compte |
| email_verified_at | timestamptz | `NULL` tant que non vérifié |
| locale | text | `fr` par défaut |
| theme | text | `auto`, `light`, `dark` ; défaut `light` (`auto` suit le système) |
| reduce_motion | boolean | `false` |
| created_at, deleted_at | timestamptz | `deleted_at` posé à la suppression |

### sessions

`id`, `account_id` → accounts, `token_hash` (unique, SHA-256 du jeton du cookie), `created_at`, `last_seen_at`, `expires_at` (30 jours glissants), `user_agent`. Supprimées à la déconnexion, au changement de mot de passe (sauf la session courante) et à la suppression du compte.

### email_tokens

`id`, `account_id`, `purpose` (`verify_email`, `reset_password`), `token_hash` (unique), `expires_at` (24 h pour la vérification, 1 h pour la réinitialisation), `used_at`. Usage unique.

### notification_prefs (préférences de notification)

PK (`account_id`, `type`, `channel`) ; `type` ∈ `new_prono`, `closing_soon`, `result`, `designation_reminder`, `report`, `mention`, `discussion`, `wordle_reminder` ; `channel` ∈ `push`, `email` ; `enabled` (ligne créée à la première modification ; sans ligne, l'interrupteur est allumé, sauf ceux de `wordle_reminder`, coupés tant qu'on ne les allume pas).

### push_subscriptions

`id`, `account_id`, `endpoint` (unique), `p256dh`, `auth`, `user_agent`, `created_at`, `last_success_at`. Supprimée quand le service push répond 404 ou 410.

## Organisations

### organisations (rédaction)

| Colonne | Type | Règles |
|---|---|---|
| id | uuid | PK |
| title | text | 1 à 40 caractères |
| logo | PixelImage | obligatoire : le logo par défaut (premier modèle de `/content`) à la création et quand on le retire |
| background_key | text | une clé de la liste de fonds de la plateforme |
| access_code | text | unique, `NULL` si désactivé ; régénérable |
| starting_balance | integer | ≥ 0, défaut 100 |
| max_base_gain | integer | ≥ 0, défaut 50 |
| early_bird_pct | integer | 0 à 100, défaut 20 |
| early_bird_count | integer | ≥ 0, défaut 5 |
| editor_note | text | « le mot de la rédaction en chef », facultatif |
| charter | text | charte acceptée en rejoignant, texte par défaut fourni |
| last_prono_number | integer | numéro du dernier prono écrit ; le suivant prend le numéro d'après (« PRONO N° 128 ») |
| created_at, deleted_at | timestamptz | `created_at` donne aussi le numéro d'édition de la une : « N° 305 » est le 305ᵉ jour de la rédaction, heure de Paris |

### memberships (membre)

| Colonne | Type | Règles |
|---|---|---|
| id | uuid | PK |
| org_id, account_id | uuid | unique (`org_id`, `account_id`) |
| role | Role | `reader` à l'arrivée ; `editor` pour le créateur |
| status | text | `active`, `left`, `anonymized` |
| pseudo | text | 2 à 24 caractères ; unique par organisation (insensible à la casse) parmi les statuts `active` et `left` |
| avatar | PixelImage | choisi parmi les modèles à l'arrivée |
| avatar_frame_item_id | uuid | → catalog_items (cadre), facultatif |
| showcase | jsonb | objets mis en avant sur la carte, dans l'ordre choisi : `[{kind: "item" \| "trophy", id}]`, 3 au plus, sans doublon, chacun possédé par le membre ; défaut `[]` ; vidé à l'anonymisation |
| balance | integer | cache du solde (somme du registre depuis la dernière remise au solde) |
| season_score | integer | cache du score de la saison en cours |
| coins | integer | cache des pièces (somme de `coin_entries`), ≥ 0, défaut 0 |
| coins_seen_week | date | dernier lundi dont la conversion a été annoncée, facultatif |
| season_seen_id | smallint | FK `seasons` : dernière saison dont la fin (trophée, pièces, remise au solde) a été annoncée, facultatif |
| card_public | boolean | carte de presse lisible sans compte à son adresse (US15) ; défaut faux ; remis à faux au départ de la rédaction |
| card_token | text | jeton de l'adresse publique `/carte/<card_token>`, unique, tiré à la première mise en public puis gardé ; facultatif |
| joined_at, charter_accepted_at, left_at | timestamptz | |

Règles : au moins un `editor` actif par organisation qui a des membres actifs ; un retour après départ réactive la même ligne (`status = active`), avec le rôle de l'invitation (`reader` par le code d'accès) ; l'anonymisation remplace le pseudo par « Ancien membre » et l'avatar par le modèle par défaut.

### invitations

`id`, `org_id`, `kind` (`link`, `email`), `token_hash` (unique), `email` (pour `email` seulement), `role` (`reader` par défaut, `journalist`, `editor` : le rôle donné à l'arrivée), `max_uses` (≥ 1 ; 1 pour `email`), `use_count`, `expires_at` (obligatoire ; 7 jours par défaut pour `email`), `created_by` → memberships, `revoked_at`, `created_at`. Valide si non révoquée, non expirée et `use_count < max_uses` ; l'utilisation verrouille la ligne.

### sections (rubrique)

`id`, `org_id`, `name` (unique par organisation, insensible à la casse), `position`, `archived_at`. Une rubrique utilisée est archivée plutôt que supprimée.

## Pronos et paris

### pronos

| Colonne | Type | Règles |
|---|---|---|
| id | uuid | PK |
| org_id, section_id | uuid | la rubrique appartient à la même organisation |
| number | integer | numéro du prono dans sa rédaction, à partir de 1, propositions comprises ; unique (`org_id`, `number`) ; pris sous le verrou de la ligne de la rédaction |
| kind | PronoKind | non modifiable après le premier pari (comme les choix, `open_ended`, `base_gain`, `number_unit` et `opens_at`) |
| question | text | 5 à 200 caractères |
| description | text | facultatif, 1 000 caractères au plus (`ck_pronos_description_length`) ; espaces autour retirés, vide = `null` ; modifiable même après le premier pari ; sur la page du prono seulement, en texte brut |
| link_url | text | `https` seulement, facultatif |
| image_id | uuid | → uploads, facultatif |
| base_gain | integer | 0 ≤ `base_gain` ≤ `organisations.max_base_gain` au moment de la création |
| state | text | voir les transitions ci-dessous |
| open_ended | boolean | vrai seulement pour `date` ; alors `closes_at` est `NULL` |
| opens_at | timestamptz | facultatif ; si futur, état `scheduled` |
| closes_at | timestamptz | obligatoire sauf `open_ended` ; > maintenant à la publication |
| result_expected_at | timestamptz | facultatif, ≥ `closes_at` |
| number_unit | text | facultatif, pour `number` (« buts », « °C »…) |
| created_by, validated_by | uuid | → memberships |
| rejected_reason | text | pour une proposition refusée |
| bet_count | integer | nombre de paris (y compris remplacés) ; sert au rang d'arrivée |
| pot | integer | somme des mises ; cache |
| relaunch_count | integer | |
| result_number | numeric(14,2) | pour `number` |
| result_date | date | pour `date` |
| resolved_at, resolved_by, cancelled_at, cancelled_by | | |
| deleted_at, deleted_by | timestamptz, uuid | prono annulé supprimé par la rédaction en chef : une marque, la ligne reste (le registre et les règlements s'y réfèrent) ; toute lecture des pronos de la rédaction l'exclut |
| created_at, updated_at | timestamptz | |

Index : (`org_id`, `state`, `closes_at`) pour la une et le `worker` ; (`org_id`, `section_id`).

### prono_options (choix)

`id`, `prono_id`, `label` (1 à 80 caractères), `position`, `is_correct` (`NULL` avant la désignation), `membership_id` (le membre que la réponse désigne, pour `member` seulement ; `NULL` sinon). Au moins 2 pour `choice` ; exactement « Oui » et « Non » créés automatiquement pour `yes_no` ; aucune pour `number` et `date` ; pour `member`, au moins 2, un par membre coché, dans l'ordre donné, avec son pseudo pour `label`, renommé avec lui (changement de pseudo, compte supprimé) ; index sur `membership_id`.

### prono_events (historique d'un prono)

`id`, `prono_id`, `kind` (`created`, `proposed`, `validated`, `rejected`, `edited`, `opened`, `closed`, `relaunched`, `resolved`, `corrected`, `cancelled`, `deleted`), `actor_membership_id`, `data` (jsonb : anciennes et nouvelles dates, résultat…), `created_at`. Sert à l'édition spéciale, à l'audit et à l'historique des modifications sur la page du prono. Un `edited` garde ce qui a changé, dans l'ordre de la page : `{"changes": [{"field", "before", "after"}]}`, avec `field` ∈ `question`, `description`, `section` (par son nom), `kind`, `options` (les libellés), `number_unit`, `base_gain`, `open_ended`, `opens_at`, `closes_at`, `result_expected_at`, `link_url`, `image` (l'id de l'upload) ; les instants en ISO 8601. Une modification qui ne change rien n'en écrit pas. Un `closed` posé à la main (« Clore les paris maintenant ») garde son auteur et `{"previous_closes_at", "closes_at"}` (la clôture prévue jusque-là, puis l'heure de la clôture) ; celui du `worker` n'a ni auteur ni données.

### bets (pari)

| Colonne | Type | Règles |
|---|---|---|
| id | uuid | PK |
| prono_id, membership_id | uuid | |
| option_id | uuid | pour `choice`, `yes_no` et `member` ; option du même prono |
| number_value | numeric(14,2) | pour `number` |
| date_value | date | pour `date` ; strictement après le jour du pari si `open_ended` |
| stake | integer | 1 ≤ `stake` ≤ solde au moment du pari (0 pour les paris « sans mise » faits avant cette règle, gardés tels quels) |
| rank | integer | rang d'arrivée, ≥ 1, unique par prono |
| placed_at | timestamptz | heure du serveur |
| superseded_at, superseded_by_id | | pari remplacé (prono de date « sans fin ») |
| outcome | text | `pending`, `won`, `lost`, `refunded` |
| payout | integer | total versé au règlement (gain de base + lève-tôt + part de cagnotte) |
| settled_at | timestamptz | |
| in_coins | boolean | sa saison a été close avant son règlement (ou avant un règlement suivant) : ses lauriers ne bougent plus, ce qu'il rapporte arrive en pièces (`coin_entries`). Posé à la clôture sur les paris de la saison encore en attente, remplacés compris, et par un règlement d'un pari dont la saison est close |

Contraintes : un seul pari actif par membre et par prono (index unique partiel `WHERE superseded_at IS NULL`) ; un pari ne se modifie jamais (seuls `superseded_*`, `outcome`, `payout`, `settled_at`, `in_coins` évoluent) ; un nouveau pari d'un prono `open_ended` n'est permis que si la `date_value` du pari actif est passée et que ce pari n'a pas été placé dans le mois civil en cours (Paris) : au plus un pari par mois et par prono.

### settlements (règlement)

`id`, `prono_id`, `seq` (1, 2, … par prono), `kind` (`resolution`, `correction`, `cancellation`, `result_cancellation`), `result` (jsonb : options correctes ou valeur réelle), `created_by`, `created_at`, `reversed_by_id` (→ settlements, posé quand une correction, une annulation du résultat ou une annulation l'annule). Toutes les écritures du registre d'un règlement y sont rattachées. Un `result_cancellation` ne fait qu'annuler les gains du règlement en vigueur : il ne verse rien, rien ne l'annule ensuite, et le prono n'a plus de règlement en vigueur jusqu'à sa prochaine désignation ou son annulation.

### Transitions d'état d'un prono

```text
proposed ──validation──▶ scheduled ──opens_at──▶ open ──closes_at──▶ closed ──désignation──▶ resolved
    │      (ou open si pas d'opens_at futur)          │                  │                       │
    └──refus──▶ rejected                              │                  └──relance──▶ open      └──correction──▶ resolved
                                                      └──désignation (date « sans fin »)──▶ resolved
scheduled | open | closed | resolved ──annulation (rédaction en chef)──▶ cancelled
resolved ──annulation du résultat (rédaction en chef)──▶ closed (open pour une date « sans fin »)
open ──clôture anticipée (journaliste, rédaction en chef)──▶ closed
```

| Transition | Qui | Conditions |
|---|---|---|
| validation, refus | journaliste, rédaction en chef | état `proposed` |
| ouverture, clôture | `worker` | heure atteinte |
| clôture anticipée | journaliste, rédaction en chef | état `open`, pas une date « sans fin » |
| désignation | journaliste, rédaction en chef | état `closed`, ou `open` pour une date « sans fin » ; au moins une bonne réponse ; à tout moment, même avant `result_expected_at` |
| relance | journaliste, rédaction en chef | état `closed` ; nouvelle `closes_at` future |
| correction | rédaction en chef | état `resolved` ; résultat différent |
| annulation du résultat | rédaction en chef | état `resolved` |
| annulation | rédaction en chef | état `scheduled`, `open`, `closed` ou `resolved` |
| suppression | rédaction en chef | état `cancelled` ; pose `deleted_at` sans changer l'état |
| modification | créateur journaliste, rédaction en chef | tout : `bet_count = 0` et état `proposed`, `scheduled` ou `open` ; en partie (question, rubrique, lien, image, clôture repoussée, résultat attendu) : `bet_count > 0` et état `open` ou `closed` (la clôture d'un prono `closed` reste : la relance le rouvre) |

Une relance remet `state = open`, change `closes_at` (et `result_expected_at`), incrémente `relaunch_count` et garde les paris et leur rang.

Une clôture anticipée (« Clore les paris maintenant ») passe le prono à `closed` comme le `worker` à l'heure prévue : les paris s'arrêtent tout de suite, et ceux déjà faits restent. `closes_at` devient l'heure de la clôture (une clôture prévue déjà passée, que le `worker` n'a pas encore traitée, reste telle quelle) ; l'historique note `closed` avec l'ancienne et la nouvelle valeur. `result_expected_at` ne change pas : la validation la veut après la clôture prévue, donc après la nouvelle. Le résultat peut ensuite être désigné tout de suite ; les rappels de désignation, eux, attendent toujours `result_expected_at` (ou le lendemain de la clôture) et ne partent pas pour un prono déjà résolu.

Une annulation du résultat reprend les gains du règlement en vigueur (écritures `reversal` d'un règlement `result_cancellation`), remet les paris en attente (`outcome = pending`, `payout = 0`, `settled_at` vide) en gardant leurs mises, vide le résultat, `resolved_at` et `resolved_by`, et remet `state = closed` (`open` pour une date « sans fin ») ; l'historique note `result_cancelled` avec le résultat annulé et le motif. Le prono se désigne ou s'annule ensuite comme avant sa première désignation.

## Lauriers

### seasons (saison)

`id` (smallserial), `year`, `name` (`spring`, `summer`, `autumn`, `winter`), `starts_at`, `ends_at` ; unique (`year`, `name`). Bornes calculées en Europe/Paris (printemps 21 mars, été 21 juin, automne 23 septembre, hiver 21 décembre, à 00:00) ; l'hiver porte l'année de son début.

### ledger_entries (registre des lauriers)

| Colonne | Type | Règles |
|---|---|---|
| id | bigint | PK, identité |
| org_id, membership_id | uuid | |
| season_id | smallint | saison de l'écriture : celle du pari pour un pari, même réglé après la fin de sa saison tant que la rédaction ne l'a pas clôturée (ensuite il se règle en pièces et n'écrit plus ici) ; la saison suivante pour une remise au solde de départ ; la saison en cours sinon |
| kind | text | voir ci-dessous |
| amount | integer | effet sur le solde (signé) |
| score_delta | integer | effet sur le score (signé) |
| prono_id, bet_id, settlement_id | uuid | selon le type |
| reverses_entry_id | bigint | pour une écriture inverse |
| reason | text | obligatoire pour `adjustment` |
| actor_membership_id | uuid | qui a provoqué l'écriture, si c'est une personne |
| created_at | timestamptz | |

Types et effets :

| kind | amount | score_delta |
|---|---|---|
| `starting_balance` | + solde de départ | 0 |
| `stake` | − mise | 0 |
| `base_gain`, `early_bird` | + gain | + gain |
| `pot_share` | + part | + (part − mise) |
| `stake_lost` | 0 | − mise |
| `refund` | + mise | 0 |
| `reversal` | − montant de l'écriture inversée | − score de l'écriture inversée |
| `purchase` | − prix (achats faits avant les pièces seulement) | 0 |
| `minigame` | + gain | 0 |
| `adjustment` | ± montant | 0 |
| `season_reset` | solde de départ − solde courant | 0 |

Aucune mise à jour ni suppression (droit `INSERT` seulement pour le rôle de l'application sur cette table). `memberships.balance` et `memberships.season_score` sont mis à jour dans la même transaction. Le score de la saison se remet à zéro à la clôture de saison (par construction : le cache repart à 0, les sommes se font par `season_id`). Index : (`membership_id`, `created_at`), (`org_id`, `season_id`, `kind`), (`settlement_id`).

### season_closures

PK (`org_id`, `season_id`), `closed_at`. Écrite dans la même transaction que les trophées, la conversion des lauriers en or en pièces (`coin_entries` de type `season`), les remises au solde et le passage en pièces des paris encore en attente (`bets.in_coins`), ce qui rend la clôture idempotente. La clôture n'attend aucun résultat : elle se fait dès la fin de la saison.

### trophies (trophée)

`id`, `membership_id`, `season_id`, `score` (les lauriers en or à la fin de la saison, les mises encore en jeu comptées comme rendues), `rank` (classement de fin de saison, ex aequo au même rang), `podium` (rang ≤ 3), `created_at` ; unique (`membership_id`, `season_id`). Créé pour chaque membre qui a au moins un pari placé dans la saison.

## Collection

### catalog_items (objet du catalogue)

`id`, `kind` (`ball`, `color`, `frame`), `key` (unique), `name_key` (clé de traduction), `price` (en pièces ; `NULL` si non achetable : les boules, et tout objet de code secret), `season` (pour les boules saisonnières), `data` (jsonb : couleur, sprite), `active`.

### owned_items

`id`, `membership_id`, `item_id`, `source` (`purchase`, `secret_code`), `acquired_at` ; unique (`membership_id`, `item_id`). Un achat écrit aussi une ligne `purchase` au registre des pièces. Les trophées restent dans `trophies` et s'affichent dans la collection.

### coin_entries (registre des pièces)

| Colonne | Type | Règles |
|---|---|---|
| id | bigint | PK, identité |
| org_id, membership_id | uuid | |
| kind | text | `weekly` (conversion du lundi), `season` (conversion de fin de saison), `purchase` (achat), `wheel` (la roue), `prono` (ce que rapporte un pari d'une saison close), `reversal` (ce qu'une correction ou une annulation en reprend) |
| amount | integer | effet sur les pièces (signé) : + lauriers en or pour `weekly` et `season` (≥ 0), − prix pour `purchase` |
| week_start | date | lundi de la conversion ; obligatoire pour `weekly`, vide sinon |
| season_id | smallint | FK `seasons` : la saison dont la fin a converti les lauriers ; obligatoire pour `season`, vide sinon |
| gold | integer | lauriers en or convertis (`weekly` : ceux du moment ; `season` : ceux gravés sur le trophée, ou les lauriers verts de fin de saison pour qui n'a pas joué) |
| item_key | text | objet acheté (`purchase`) |
| prono_id, bet_id, settlement_id | uuid | pour `prono` et `reversal` : le pari et le règlement qui l'a écrite (`settlement_id` obligatoire pour ces deux types, vide sinon) |
| laurel_kind | text | pour `prono` et `reversal` : le mouvement de lauriers qu'elle remplace (`base_gain`, `early_bird`, `pot_share`, `refund`) ; l'édition spéciale en tire le détail du gain |
| created_at | timestamptz | |

Comme le registre des lauriers : aucune mise à jour ni suppression, et `memberships.coins` est mis à jour dans la même transaction. Unique (`membership_id`, `week_start`) : une seule conversion par semaine ; unique (`membership_id`, `season_id`) : une seule par fin de saison. Une conversion à 0 pièce est écrite aussi, pour ne pas revenir sur ce membre. Index : (`membership_id`, `id`), (`settlement_id`). Un `reversal` ne descend jamais sous zéro pièce : il reprend au plus ce que le membre a.

### weekly_deals (promotion de la semaine)

PK (`org_id`, `week_start`) ; `week_start` (date du lundi, Paris), `item_id` (un objet à vendre du catalogue : une couleur), `discount_pct` (20, 30, 40 ou 50), `created_at`. Tirée au hasard à la première lecture de la collection ou au premier achat de la semaine, puis figée (research.md J10). Le prix payé, réduit, est celui de l'écriture de pièces de l'achat.

### secret_codes, secret_code_redemptions

`secret_codes` : `id`, `code_hash` (unique), `item_id`, `active`, `expires_at` (l'instant où le code cesse de marcher ; `NULL` s'il n'a pas de fin). `secret_code_redemptions` : unique (`secret_code_id`, `membership_id`), `redeemed_at`. Saisie limitée en débit pour empêcher l'essai systématique.

## Interactions

### reactions

PK (`prono_id`, `membership_id`, `kind`) ; `kind` dans le jeu fixe de la plateforme ; `created_at`. Ajout et retrait par bascule.

### messages (message de discussion)

`id` (UUIDv7, qui suit l'ordre d'écriture), `prono_id`, `membership_id` (l'auteur·rice), `body` (1 à 500 caractères, espaces autour retirés), `created_at`. Index (`prono_id`, `id`). Un message ne se modifie pas ; il se supprime pour de bon, par son auteur·rice ou par la rédaction en chef, avec ses « J'aime ». La suppression d'un compte efface ses messages (research.md J9).

### message_likes (« J'aime »)

PK (`message_id`, `membership_id`) ; `created_at`. Supprimé avec son message (`ON DELETE CASCADE`). Ajout et retrait par bascule, comme les réactions.

### Chaîne de victoires (calculée)

Aucune table : la chaîne en cours et le record se calculent depuis `bets` (paris actifs `won` ou `lost`) rangés selon le premier règlement de leur prono (`settlements.seq = 1`), voir research.md J8.

### reports (signalement)

`id`, `org_id`, `prono_id`, `reporter_membership_id`, `kind` (`result_error`, `content`), `message` (≤ 500 caractères), `state` (`open`, `resolved`, `dismissed`), `handled_by`, `handled_at`, `resolution_note`, `created_at`.

### uploads (image jointe)

`id`, `org_id`, `uploaded_by`, `mime` (`image/webp`), `width`, `height`, `size_bytes`, `storage_key`, `created_at`. Lecture réservée aux membres de l'organisation.

### notifications (file d'envoi)

`id`, `account_id` (NULL pour une invitation envoyée à une adresse sans compte : l'adresse est alors dans `payload.to`), `org_id`, `type`, `payload` (jsonb : identifiants et textes déjà traduits), `dedupe_key` (unique, par exemple `closing_soon:{prono}:{account}` ou `designation:{prono}:{relance}-{étape}`), `state` (`pending`, `sent`, `skipped`, `failed`), `attempts`, `done_channels` (canaux déjà passés, que les reprises n'envoient pas une seconde fois), `next_attempt_at`, `sent_at`, `created_at`. Lue par le `worker` avec `FOR UPDATE SKIP LOCKED` ; les canaux sont choisis à l'envoi selon `notification_prefs`.

## Mini-jeux

### runner_runs (partie de course)

`id`, `org_id`, `membership_id`, `week_start` (date du lundi, Paris), `seed`, `started_at`, `finished_at`, `score`, `duration_ms`. Au plus 5 parties par (`membership_id`, `week_start`) ; une partie terminée ne se modifie plus.

### minigame_payouts

PK (`org_id`, `game`, `period_key`) ; `paid_at`. Marqueur d'idempotence des gains hebdomadaires de la course (`period_key` = date du lundi).

### pixel_puzzles (Pixel mystère)

`id`, `org_id`, `author_membership_id`, `drawing` (PixelImage), `words`, `words_normalized` (jsonb : le mot principal puis les autres mots acceptés, tels qu'écrits et normalisés), `description` (text, facultatif : la légende de l'auteur·rice, 280 caractères au plus, `ck_pixel_puzzles_description_length`, révision 0043 ; espaces autour retirés, vide = `null` ; lue par tout le monde dès le début de la partie, en texte brut), `reveal_order` (bytea : permutation des pixels), `revealed_count` (pixels dévoilés à la dernière minute de la tâche), `state` (`queued`, `active`, `finished`), `started_at`, `finished_at` (la fin effective quand le dessin est allé jusqu'au bout), `next_start_at` (posé à la fin : quand le dessin suivant peut démarrer, le premier 12:00 au moins 4 h après la fin, ou après la fin qu'avait le dessin quand tout le monde a trouvé ; révision 0041, contrainte : un dessin `finished` l'a), `created_at`. Au plus un `active` par organisation (index unique partiel).

Fin et rythme (research.md J4, révision 0040), posés à l'ouverture et gardés une fois terminé : `round_ends_at` (fin de manche : 08:00 à J+7), `rush_ends_at` (fin de la règle des 50 %, null tant que la moitié n'est pas dépassée, puis figée), `ends_at` (fin effective : la plus proche des deux et du lundi 00:00 d'une semaine à venir sans Pixel mystère ; tous les pixels sont dévoilés à cet instant), `reveal_anchor_at` et `reveal_anchor_count` (l'ancre : les pixels vont en ligne droite de `reveal_anchor_count` à cet instant jusqu'au total à `ends_at` ; l'ouverture et 0, puis l'instant et les pixels dévoilés chaque fois que `ends_at` change). Contrainte : un dessin `active` a `ends_at`, `round_ends_at` et `reveal_anchor_at`.

### pixel_guesses, pixel_finds

`pixel_guesses` : `id`, `puzzle_id`, `membership_id`, `guess_normalized`, `correct`, `day` (date, Paris), `created_at` ; au plus 3 par (`puzzle_id`, `membership_id`, `day`). `pixel_finds` : unique (`puzzle_id`, `membership_id`), `rank`, `laurels` (de 50 à 3 selon les pixels dévoilés au moment de trouver, quel que soit le rang), `found_at` ; le gain écrit une ligne `minigame` au registre.

### game_weeks (semaine programmée)

PK (`org_id`, `week_start`) ; `week_start` (date du lundi, Paris ; contrainte : un lundi), `games` (`text[]` parmi `runner` et `pixel`, rangés dans cet ordre, sans doublon, éventuellement vide), `updated_at`. Une ligne par semaine que la rédaction en chef a programmée. Seules la semaine en cours et les 3 suivantes s'écrivent ; une semaine à venir peut être effacée (elle redevient ordinaire), pas la semaine en cours.

### game_defaults (semaine ordinaire)

PK (`org_id`, `from_week`) ; `from_week` (date du lundi, Paris ; contrainte : un lundi), `games` (comme ci-dessus), `updated_at`. Les jeux d'une semaine sans programme propre, à partir de `from_week`. Un changement écrit ou remplace la ligne du lundi suivant, et les semaines déjà commencées gardent la ligne en vigueur pour elles. Sans aucune ligne, une semaine ordinaire a les deux jeux.

Les jeux d'une semaine `W` : sa ligne de `game_weeks` s'il y en a une ; sinon la ligne de `game_defaults` au plus grand `from_week ≤ W` ; sinon `runner` et `pixel`. Les parties, les propositions, le paiement de la course et l'arrêt d'un dessin de Pixel mystère lisent cette règle (research.md J7).

## Relations principales

```text
accounts 1─n memberships n─1 organisations
organisations 1─n sections, invitations, pronos, uploads, pixel_puzzles, game_weeks, game_defaults
pronos 1─n prono_options, bets, settlements, prono_events, reactions, reports, messages
messages 1─n message_likes
memberships 1─n bets, ledger_entries, trophies, owned_items, runner_runs
settlements 1─n ledger_entries
seasons 1─n ledger_entries, trophies, season_closures
```
