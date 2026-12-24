# Contrat temps réel : Sibylle v1

**Feature**: `001-sibylle-v1` | **Plan**: [../plan.md](../plan.md) | **Choix**: [../research.md](../research.md) (R5)

## Connexion

- URL : `wss://<domaine>/api/ws`. Authentifiée par le cookie de session ; l'en-tête `Origin` doit être le domaine.
- Une seule connexion par onglet. Le serveur envoie `{"type": "ping"}` toutes les 25 s ; le client répond `{"type": "pong"}`. Sans pong pendant 60 s, le serveur ferme.
- Codes de fermeture : `4401` session absente, expirée ou fermée, par Keycloak compris (déconnexion back-channel, compte désactivé ou supprimé : `specs/002-keycloak-auth/contracts/auth.md`) ; le client renvoie vers la connexion ; `4403` sujet refusé ; `1012` redémarrage du serveur.
- Reconnexion : délai croissant de 1 s à 30 s avec un peu d'aléa ; après reconnexion, le client se réabonne et recharge les données des écrans ouverts (invalidation TanStack Query).

## Messages du client

```json
{ "type": "subscribe", "topics": ["org:<org_id>", "prono:<prono_id>"] }
{ "type": "unsubscribe", "topics": ["prono:<prono_id>"] }
{ "type": "pong" }
```

Sujets autorisés :

| Sujet | Condition | Usage |
|---|---|---|
| `org:<id>` | membre actif | la une, les listes, le classement |
| `prono:<id>` | membre actif de l'organisation du prono | l'écran du prono |
| `brief:<id>` | membre actif de l'organisation de la brève, qui peut la voir | la discussion et les réactions de la brève |
| `me` | toujours (abonnement automatique) | solde, score, notifications dans l'appli |

Le serveur répond `{"type": "subscribed", "topics": [...]}` ou `{"type": "error", "code": "forbidden_topic", "topic": "..."}`. Un membre qui quitte une organisation ou qui en est retiré est désabonné immédiatement.

## Événements du serveur

Enveloppe commune : `{"type": "event", "topic": "<sujet>", "event": "<nom>", "at": "<ISO 8601>", "data": {...}}`. Les événements sont publiés après la validation de la transaction. Ils ne contiennent jamais d'e-mail, de nom ni de prénom ; un membre y apparaît par `MemberPublic` (voir [rest-api.md](rest-api.md)).

| Événement | Sujets | data |
|---|---|---|
| `prono.created` | `org` | `{prono: PronoSummary}` (publié ou proposé ; un prono proposé n'est envoyé qu'aux journalistes et à son auteur·rice) |
| `prono.state_changed` | `org`, `prono` | `{prono_id, state, closes_at, relaunch_count}` (ouverture, clôture à l'heure prévue ou anticipée, relance, refus, annulation) |
| `prono.edited` | `org`, `prono` | `{prono: PronoSummary}` |
| `prono.deleted` | `org`, `prono` | `{prono_id}` : la rédaction en chef a supprimé le prono annulé ; le client recharge les listes et la une, et la page du prono, qui répond `404` |
| `brief.published`, `brief.edited`, `brief.deleted` | `org` | `{brief_id}` ; le client recharge la une, les listes et la brève. Une brève programmée n'est annoncée qu'aux journalistes, un brouillon qu'à son auteur·rice |
| `bet.placed` | `prono` | `{bet: Bet, pot, bet_count}` ; le client recharge le détail pour la répartition |
| `bet.placed` | `org` | `{prono_id, pot, bet_count}` (version courte pour les listes) |
| `prono.resolved` | `org`, `prono` | `{prono_id, settlement_seq, kind: "resolution" \| "correction" \| "cancellation"}` ; le client recharge l'édition spéciale |
| `report.created` | `me` (rédaction en chef) | `{report_id, prono_id, org_id, kind}` ; le client recharge les signalements ouverts et les bulles des rédactions |
| `report.handled` | `me` (auteur·rice du signalement et rédaction en chef) | `{report_id, prono_id, org_id, state}` ; le client recharge le prono, où `my_reports` donne la note de la rédaction en chef, puis les signalements ouverts et les bulles des rédactions |
| `reaction.changed` | `prono`, `brief` | `{prono_id \| brief_id, reactions: {emoji: count}}` (dans l'ordre où chaque emoji a été donné la première fois) ; le client recharge le prono ou la brève (`my_reactions` et `reactors` dépendent de qui regarde) |
| `message.posted`, `message.deleted` | `prono`, `brief` | `{prono_id \| brief_id, message_id, message_count}` ; le client recharge la discussion |
| `message.liked` | `prono`, `brief` | `{prono_id \| brief_id, message_id, likes}` ; le client recharge la discussion (`liked` dépend de qui regarde) |
| `leaderboard.changed` | `org` | `{}` ; le client recharge le classement affiché |
| `member.updated` | `org` | `{member: MemberPublic}` (pseudo, avatar, rôle) |
| `member.joined`, `member.left` | `org` | `{member: MemberPublic}` |
| `org.deleted` | `org` | `{org_id}` ; la rédaction en chef l'a supprimée : le client oublie la rédaction et revient à l'accueil |
| `balance.changed` | `me` | `{org_id, balance, season_score}` ; envoyé aussi quand un pari d'une saison close paie ou reprend des pièces : le client recharge les compteurs |
| `notification.created`, `notification.read` | `me` | `{org_id}` : une notification arrive pour le membre, ou il en a lu sur un autre appareil ; le client recharge les bulles des menus de cette rédaction et celle de la rédaction dans les listes de rédactions |
| `notification.changed` | `me` (membres qui ont une notification non lue sur le prono) | `{org_id}` : le prono a changé d'état ou a été supprimé, ce qui peut faire compter ou non ses notifications (un nouveau prono clos n'est plus une nouvelle, un prono supprimé ne compte plus) ; le client recharge les mêmes bulles |
| `coins.granted` | `me` | `{org_id, week_start, amount, coins}` ; le client recharge la rédaction et ouvre la fenêtre « Bonne nouvelle » |
| `games.runner.updated` | `org` | `{week_start, top}` |
| `games.pixel.revealed` | `org` | `{puzzle_id, revealed_count}` |
| `games.pixel.found` | `org` | `{puzzle_id, member, rank}` |
| `games.pixel.finished` | `org` | `{puzzle_id, word}` |
| `games.pixel.edited` | `org` | `{puzzle_id}` : l'auteur·rice a changé la description du dessin en cours ; le client recharge les jeux |
| `games.schedule.changed` | `org` | `{week_start, games}` : la rédaction en chef a changé les jeux de la semaine en cours ; le client recharge les jeux |
| `season.closed` | `org` | `{season: {year, name}}` ; le client recharge profil, collection, classements et compteurs, et montre la fenêtre de fin de saison |

## Bus interne

L'API et le `worker` publient par `NOTIFY sibylle_events, '<json>'` avec `{"topics": [...], "event": "...", "data": {...}, "audience": "all" | "journalists" | ["<membership_id>", ...]}`. Seul le processus API, qui écoute ce canal, parle aux navigateurs. Une charge utile de plus de 7 500 octets est remplacée par un événement réduit qui demande au client de recharger.

## Tests attendus

- Deux clients abonnés au même prono : un pari de l'un arrive à l'autre en moins de 2 s (SC-002).
- Un client d'une autre organisation ne peut pas s'abonner (`forbidden_topic`) et ne reçoit rien.
- Un prono proposé n'est pas diffusé aux lecteur·rice·s autres que son auteur·rice.
- Après un redémarrage de l'API, le client se reconnecte et affiche l'état à jour.
