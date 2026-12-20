# Données de démonstration

`uv run sibylle seed-demo` (refusé en production) crée la rédaction « Sophia Office » et ses
cinq membres. La commande peut être relancée sans rien dupliquer. Pour repartir d'une démo neuve,
supprime la rédaction (Inès, dans l'administration) puis relance la commande.

La rédaction est fondée vingt jours avant le début de la saison en cours, et cette saison
précédente est clôturée comme le ferait le worker : trophées d'Inès et Cami, retour au solde de
départ.

On se connecte par le Keycloak local (`make keycloak`), où ces comptes existent avec les mêmes
identifiants (`keycloak/dev-realm.json`) : le seed rattache chaque compte au sien. Mot de passe
commun : `lauriers-de-demo`

| Pseudo | E-mail | Rôle |
|---|---|---|
| Inès | ines@demo.sibylle.test | rédaction en chef |
| Hugo | hugo@demo.sibylle.test | journaliste |
| Cami | cami@demo.sibylle.test | lecteur·rice |
| Léo | leo@demo.sibylle.test | lecteur·rice |
| Manon | manon@demo.sibylle.test | lecteur·rice |

Le code d'accès de la rédaction est affiché à la fin de la commande, et dans la une d'Inès.

## Pronos de démonstration

| Prono | Rubrique | État |
|---|---|---|
| Qui gagnera le tournoi de baby-foot ? | Bureau | ouvert, trois paris |
| Combien de cafés Hugo boira-t-il jeudi ? | Bureau | ouvert (nombre) |
| Quand la machine à café sera-t-elle réparée ? | Bureau | ouvert, date « sans fin » |
| Le bouclage de vendredi finira-t-il avant 20 h ? | Général | clos, résultat à désigner |
| Nice ou Monaco samedi ? | Foot | résolu (Nice) |
| L'OM battra-t-il Lens ? | Foot | relancé (match reporté) |
| Qui gagnera le concours de déguisements ? | Bureau | annulé, mise rendue |
| Quel nom pour la nouvelle salle de réunion ? | Bureau | ouvert depuis la saison précédente : les paris d'Inès et Cami se régleront en pièces, ceux de Léo et Manon en lauriers |
