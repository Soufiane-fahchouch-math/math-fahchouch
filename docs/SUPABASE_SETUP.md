# Brancher Supabase — guide pas à pas

Durée : environ 30 minutes. **Gratuit, sans carte bancaire.**
Faites les étapes **dans l'ordre**, une à la fois. Si quelque chose ne ressemble pas à ce qui est écrit, arrêtez-vous et demandez à Claude.

> 🔒 **Trois choses à ne JAMAIS partager** (ni sur GitHub, ni dans un message, ni à Claude) :
> 1. le **mot de passe de la base de données** ;
> 2. la clé **`service_role`** (appelée aussi *secret key*) ;
> 3. le mot de passe de votre compte Supabase.
>
> La seule clé qui peut être publique : la clé **`anon`** (appelée aussi *publishable key*).

---

## Étape 1 — Créer le compte

1. Ouvrez **https://supabase.com** → **Start your project**.
2. Choisissez **Continue with GitHub** (le même compte que pour le site).
3. Acceptez. Aucun paiement n'est demandé : si on vous demande une carte, **arrêtez** (ce n'est pas le plan gratuit).

## Étape 2 — Créer le projet

1. **New project**.
2. *Name* : `math-fahchouch`.
3. *Database password* : cliquez **Generate a password**, puis **copiez-le dans votre gestionnaire de mots de passe** (ou un papier rangé chez vous). Ne l'envoyez à personne.
4. *Region* : la plus proche du Maroc (par exemple **West EU (Paris)** ou **Central EU (Frankfurt)**).
5. *Plan* : **Free**.
6. **Create new project** → attendez 2 minutes que le projet soit prêt.

## Étape 3 — Créer les tables et la sécurité

1. Menu de gauche → **SQL Editor** → **New query**.
2. Sur GitHub, ouvrez `supabase/migrations/0001_schema.sql`, bouton **Copy raw file**.
3. Collez dans l'éditeur Supabase → **Run**. Attendu : *Success. No rows returned.*
4. Recommencez (nouvelle requête) avec **`0002_rls.sql`**, puis **`0003_functions.sql`**. Toujours dans cet ordre.

## Étape 4 — Vérifier la sécurité (très important)

1. **New query** → collez tout le fichier `supabase/tests/rls_isolation_test.sql` → **Run**.
2. Attendu : **`ALL RLS TESTS PASSED`**.
3. Si vous voyez une erreur qui commence par **`FAIL:`**, copiez le message et envoyez-le à Claude **avant d'aller plus loin**. (Le test n'enregistre rien : tout est annulé à la fin.)

## Étape 5 — Autoriser la connexion des élèves

Les élèves n'ont pas de mot de passe : chaque téléphone reçoit une connexion « anonyme », reliée à l'élève par le code de classe + e-mail + nom.

1. Menu **Authentication** → **Sign In / Providers** (ou *Settings*).
2. Activez **Allow anonymous sign-ins** → **Save**.

## Étape 6 — Créer votre compte professeur

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Votre e-mail + un mot de passe solide (gardez-le dans votre gestionnaire). Cochez *Auto Confirm User*.
3. **SQL Editor** → nouvelle requête, remplacez l'e-mail puis **Run** :
   ```sql
   insert into public.teachers (user_id)
   select id from auth.users where email = 'VOTRE-EMAIL-ICI';
   ```
   Attendu : *1 row affected*.

## Étape 7 — Récupérer l'adresse et la clé publique

1. Menu **Project Settings** (roue dentée) → **API** (ou *Data API* / *API Keys*).
2. Copiez **Project URL** (forme `https://xxxx.supabase.co`).
3. Copiez la clé **`anon` / `publishable`** (longue, publique).
4. ⚠️ **Ne copiez pas** la clé `service_role` / `secret`.

## Étape 8 — Donner ces deux valeurs au site (GitHub)

1. Sur GitHub, dépôt **math-fahchouch** → **Settings** → **Secrets and variables** → **Actions** → onglet **Variables**.
2. **New repository variable** : nom `SUPABASE_URL`, valeur = la Project URL.
3. **New repository variable** : nom `SUPABASE_ANON_KEY`, valeur = la clé anon.
4. (Ce sont des *variables*, pas des *secrets* : elles sont publiques par nature.)

> ⏸ **Ne faites pas l'étape 8 tout de suite** : le code qui parle à Supabase (`src/api/supabase.js`) n'est pas encore terminé. Dès que les variables existent, le site quitte le mode DÉMO. Claude vous dira quand.

## Étape 9 — Garder Supabase éveillé

Un projet gratuit se met en pause après ~7 jours sans activité.

1. Après l'étape 8 : ouvrez `.github/workflows/keep-alive.yml` sur GitHub → crayon ✏️.
2. Supprimez le `#` devant les 3 lignes `schedule`, `- cron`… → **Commit changes**.
3. Onglet **Actions** → *Supabase keep-alive* → **Run workflow** : il doit devenir vert ✅.

Si un jour le projet est en pause : supabase.com → votre projet → **Restore project**.

## Étape 10 — Sauvegardes (le plan gratuit n'en fait pas)

Après **chaque contrôle** : tableau de bord professeur → **Résultats** → **Exporter (Excel / CSV)**, et gardez le fichier sur votre ordinateur (pas sur GitHub).

---

### Limites connues (à savoir)

- Un élève qui connaît le code de classe **et** l'e-mail d'un camarade pourrait se connecter à sa place. Les « signaux à vérifier » du tableau de bord aident à repérer les cas bizarres ; donnez le code de classe au dernier moment.
- Les tests de sécurité doivent être relancés après toute modification des fichiers SQL.
