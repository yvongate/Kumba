# 🛡️ Plan de continuité — le numéro WhatsApp (actif critique)

> **Pourquoi ce document :** tout le business passe par UN numéro WhatsApp (+225 77 02 19 54, "Monbao").
> Un numéro peut être restreint ou banni par Meta. Ce plan fait la différence entre
> **quelques heures** d'interruption et **plusieurs mois** de reconstruction.

**Le vrai capital n'est PAS le numéro** — c'est :
- ✅ la **base de données** (Render PostgreSQL) : tous les numéros clients, historiques, commandes → t'appartient
- ✅ les **vidéos témoignages** en local (`videos-compressees/` + `script.txt`)
- ✅ le **code** (GitHub) et les **prompts**
Le numéro est remplaçable. La base, elle, est irremplaçable → la protéger en priorité.

---

## 1. PRÉVENIR (au quotidien)

| Règle | Statut |
|---|---|
| Note qualité GREEN à surveiller | ✅ Automatique : alerte Telegram si YELLOW/RED (`qualityMonitor.js`, contrôle 2x/jour) |
| Opt-out respectés ("stop", "ne m'écrivez plus") | ✅ Automatique : client marqué INACTIF en base + Kumba confirme poliment puis silence |
| Jamais de messages de masse hors templates approuvés | ⚠️ Discipline manuelle — relances UNIQUEMENT via le dashboard (fenêtre 24h ou template) |
| Ne JAMAIS relancer un client marqué Inactif | ⚠️ Discipline manuelle (le dashboard filtre les actifs par défaut) |
| Contenu conforme (pas de claims médicaux) | ✅ Prompt nettoyé (audit conformité) — ⚠️ vidéo V1 "patients" à corriger |
| Pas de promesses cassables (délais de livraison) | ✅ "au plus vite" partout |

**Si l'alerte Telegram qualité tombe (YELLOW/RED) :**
1. Suspendre toutes les relances marketing pendant 3-7 jours
2. Relire les derniers messages envoyés (contenu inhabituel ? volume ?)
3. Continuer à répondre normalement aux clients qui écrivent (ça, c'est sans risque)
4. La note remonte d'elle-même avec un bon comportement (une alerte ✅ le confirmera)

## 2. PRÉPARER (à faire une fois — dès l'achat de la puce)

- [ ] **Acheter une 2ᵉ puce** (SIM locale, quelques milliers de FCFA)
- [x] **L'ajouter au MÊME compte WhatsApp Business (WABA)** ✅ confirmé via l'API Graph
  (2026-07-06) : `+225 09 86 28 36`, nom vérifié "Monbao2", code VERIFIED, mode LIVE.
  → Sur le même WABA : **les 4 templates approuvés + `changement_numero` restent valables** pour ce numéro
- [x] Noter ici le `PHONE_NUMBER_ID` du numéro de secours : `1236530169539246`
  → Numéro réel : `+225 07 09 86 28 36`
- [ ] Le laisser DORMIR (ne pas envoyer depuis ce numéro) — c'est une roue de secours
- [x] **Vérifier le type de token** : ✅ confirmé via l'API Graph (`debug_token`, 2026-07-06) —
      `SYSTEM_USER`, permanent (`expires_at: 0`), valide, scopes WhatsApp + Ads complets.
- [x] **Template `changement_numero`** (catégorie Marketing) : texte avec le numéro en dur
      (`+225 07 09 86 28 36`), **✅ approuvé par Meta** (2026-07-06). Reste prêt/dormant
      jusqu'au jour J → déclenchement via `scripts/notify-number-change.js`.
- [ ] (Recommandé) **Vérification Meta Business** (badge entreprise) : augmente les limites
      d'envoi et la résilience du compte

## 3. BASCULER (le jour J — numéro principal restreint/banni)

**Durée estimée : ~1 heure.** Ordre exact :

1. **Render → Environment** : remplacer
   - `WHATSAPP_PHONE_NUMBER_ID` → l'ID du numéro de secours
   - (`WHATSAPP_ACCESS_TOKEN` ne change pas si même WABA/System User)
   → Redéployer. Le code suit automatiquement, zéro ligne à modifier.
2. **Webhook Meta** : rien à faire (le webhook est configuré au niveau de l'APP, pas du numéro)
3. **Ré-uploader les 5 vidéos témoignages** (les media IDs sont liés au numéro) :
   ```
   cd agent-baobab
   node scripts/upload-testimonials.js honte_social=../videos-compressees/V3.mp4 emotion=../videos-compressees/V2.mp4 progressif=../videos-compressees/V4.mp4 liberte=../videos-compressees/V5.mp4 autorite=../videos-compressees/V1.mp4
   ```
   → coller les nouveaux IDs dans `src/config/testimonialVideos.json` → commit + push
4. **Publicités Facebook** : éditer les pubs Click-to-WhatsApp → pointer vers le nouveau numéro
5. **Prévenir les clients actifs** : template `changement_numero` (catégorie Marketing,
   déjà préparé/approuvé à l'avance — texte inclut le numéro en dur, pas de variable),
   envoyé en masse **depuis le nouveau numéro** via `node scripts/notify-number-change.js`
   → la liste des clients vient de la base (tous les numéros ayant écrit à Kumba)
6. **Tester** : s'envoyer un message, vérifier la réponse de Kumba + le dashboard

## 4. SAUVEGARDES (à vérifier tous les mois)

- [ ] La base Render est vivante (dashboard affiche les données)
- [ ] Export CSV mensuel des commandes conservé en local (bouton "Tout re-télécharger")
- [ ] `videos-compressees/` + `script.txt` toujours présents en local (jamais dans git)
- [ ] Le fichier `.env` racine (pense-bête des variables) est à jour

---

*Dernière mise à jour : 2026-06-30 — après l'audit "single point of failure".*
