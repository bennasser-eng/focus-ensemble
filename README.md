# Focus ensemble — code de déploiement

Sessions de concentration / étude / travail profond / calme, avec
compteur de présence en temps réel, mur d'intentions anonymes et
encouragements en un tap. Next.js (React + TypeScript), stockage
éphémère dans Upstash Redis. Aucun compte, aucune base SQL.

## Tester sur ton PC (5 minutes)

```bash
npm install
npm run dev
# ouvrir http://localhost:3000
```

Sans variables d'environnement, la présence vit en mémoire du
processus : parfait pour tester seul, faux dès qu'il y a plusieurs
instances serveur. La production exige Redis (étape 1 ci-dessous).

## Déployer en public (30 à 45 minutes, 0 € au départ)

1. **Upstash Redis** — console.upstash.com, crée une base Redis
   gratuite, région proche de tes utilisateurs (ex. eu-west).
   Copie `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`
   (onglet REST API). Mets un plafond de budget dès que tu passes
   en pay-as-you-go.
2. **GitHub** — pousse ce dossier dans un dépôt (privé ou public).
3. **Vercel** — vercel.com, "Add New Project", importe le dépôt.
   Framework détecté : Next.js, rien à configurer.
4. **Variables d'environnement** — dans le projet Vercel,
   Settings > Environment Variables, ajoute les deux variables
   Upstash, puis redéploie (Deployments > Redeploy).
5. **Vérifier** — ouvre le site dans deux navigateurs (ou un
   navigateur + téléphone), lance une session dans les deux :
   le compteur doit afficher 2. Écris une intention, elle doit
   apparaître sur le mur des deux côtés.
6. **Domaine (optionnel)** — achète un .fr (OVH : 5,99 € TTC la
   première année, 9,35 € au renouvellement, relevé déc. 2026),
   puis Vercel > Settings > Domains, suis les enregistrements
   DNS indiqués. HTTPS est automatique.

## Limites connues, assumées

- Compteur de présence approximatif à quelques secondes près
  (nettoyage probabiliste, pour payer moins de commandes Redis).
- Rate-limit en mémoire par instance : bloque les scripts simples,
  pas une attaque distribuée. Étape suivante si abus : Upstash
  Ratelimit + Cloudflare Turnstile.
- Modération minimale : liens et contacts refusés, longueurs
  bornées. Avant un lancement large : bouton "signaler", liste de
  mots interdits, page mentions légales / confidentialité.
- Vercel Hobby = usage personnel non commercial uniquement.
  Publicité ou premium = Vercel Pro (20 $/mois) ou migration
  Cloudflare Workers (5 $/mois, adaptation du code).

## Structure

```
app/page.tsx                  interface (horizontal, blocs imbriqués)
app/api/presence/route.ts     heartbeat 30 s + départ
app/api/wall/route.ts         mur : lecture + intention
app/api/encouragements/route.ts
lib/store.ts                  Redis REST + repli mémoire local
lib/guard.ts                  nettoyage texte + rate-limit
```
