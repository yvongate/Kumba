# Analyse — Friction Prix (Commentaires Facebook Santé)

Basée sur 5 datasets de commentaires Facebook, produits santé naturels, marché Côte d'Ivoire.

---

## 1. Le prix n'est jamais mentionné dans les posts

C'est la source de tout. Les 4 posts ne donnent aucun prix. Résultat : la question "c'est combien" est le commentaire le plus répété sur **tous** les datasets, parfois à 20-30 reprises sur un même post.

C'est une friction intentionnelle (forcer le contact) mais elle fait perdre les acheteurs impulsifs qui n'iront pas chercher.

---

## 2. Deux prix circulent, personne ne sait lequel est vrai

Dans les commentaires, deux prix remontent des utilisateurs eux-mêmes :

| Prix mentionné | Source |
|----------------|--------|
| **9.900 FCFA** | *"les boîtes coûtent 9900F la boîte"* (18 likes) |
| **14.900 FCFA** | Questions directes : *"14900F c'est le prix d'un sachet ?"* |
| **15.000 FCFA** | *"Je voulais deux boîtes à quinze mille"* |

La confusion sur l'unité est massive :

> *"Je veux comprendre, c'est un paquet à 14.900 où ce sont les 4 paquets ?"*
> *"Les 14.000 c'est le prix unitaire ou le prix des 4 paquets ?"*
> *"Bonsoir excusez-moi, je voudrais savoir, les quatre paquets coûtent combien ?"*
> *"C'est combien de sachets ?"*

**Conclusion :** Les clients ne savent pas ce qu'ils achètent. Quand le prix est flou, le cerveau surévalue toujours le coût et sous-estime la valeur.

---

## 3. La sensibilité prix est réelle mais pas rédhibitoire

Commentaires exprimant que le prix est trop élevé :

> *"Vraiment je suis intéressé mais le coût est trop pour moi"*
> *"S'il vous plaît diminuez le prix"*
> *"Des milliers de personnes voudraient bien acheter mais hélas. Pensez à ces gens de peu de moyens."* → **18 likes** (signal fort)

Mais d'autres paient et reviennent :

> *"J'ai acheté 2 boîtes il y a 1 semaine, avant de finir la 1ère je ne sens plus de douleurs"* → 7 likes
> *"Je voulais deux boîtes à quinze mille"* — connaît le prix et commande quand même
> *"J'en veux 3 boîtes, livrez à Anyama"*

**Conclusion :** Ce n'est pas que le prix est trop élevé — c'est que le **rapport qualité/prix n'est pas clairement démontré avant l'achat**.

---

## 4. La question du nombre de boîtes = un coût total inconnu

C'est la vraie peur cachée derrière "c'est combien" :

> *"Combien de boîtes pour guérir ?"*
> *"Il me faut combien de boîtes pour le nerf sciatique ?"*
> *"Combien de sachets pour un traitement complet ?"*
> *"Salut boss il te faut combien de paquets pour un traitement ?"*

Les gens ne savent pas si c'est 1 boîte à 9.900F ou 4 boîtes à 40.000F. Sans cette info, beaucoup abandonnent par peur du coût total.

---

## Ce que ça révèle concrètement

Le problème n'est pas le prix — c'est **l'opacité du prix**.

### 3 choses à tester dans les publicités

1. **Afficher le prix total du traitement** (pas juste l'unité) : *"3 boîtes = traitement complet = XX.XXX FCFA"* — ça rassure sur le budget total
2. **Ancrer la valeur avant le prix** : montrer ce que ça coûte de ne PAS se soigner (médecins, douleurs chroniques) avant d'annoncer le prix
3. **Proposer une entrée à 1 boîte** pour lever la barrière initiale, puis relancer pour la cure complète

---

## Données sources

| Fichier | Post | Produit |
|---------|------|---------|
| `dataset_facebook-comments-scraper_2026-06-20_06-55-09-144.json` | Raideurs / genoux / sciatique | Maman Bio |
| `dataset_facebook-comments-scraper_2026-06-20_07-04-37-345.json` | Ulcères & Hémorroïdes | Djemani |
| `dataset_facebook-comments-scraper_2026-06-20_07-07-28-612.json` | Ulcère | Adieu Ulcère |
| `dataset_facebook-comments-scraper_2026-06-20_07-11-22-749.json` | Ulcère | (non nommé) |
| `dataset_facebook-comments-scraper_2026-06-20_07-23-49-055.json` | Ulcère | Adieu Ulcère (naturelproduit.com) |
