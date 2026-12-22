# Installer la caisse sur un téléphone ou une tablette

À faire **une seule fois par appareil**. Comptez 5 minutes.
À la fin, une icône **« Caisse »** sur l'écran d'accueil ouvre directement l'application.

---

## Avant de commencer

1. **L'ordinateur de la caisse est allumé** et le logiciel tourne (fenêtre noire ouverte, ou démarrage automatique).
2. **Le téléphone est connecté au même réseau** que l'ordinateur de la caisse :
   - soit le Wi-Fi de la box du magasin, si l'ordinateur est branché à la box (câble conseillé) ;
   - soit le « Wi-Fi de la caisse », si le gérant l'a activé (Paramètres › Connecter un appareil).
3. **Trouvez l'adresse de la caisse.** Sur l'ordinateur : **Paramètres › Connecter un appareil**.
   Vous y voyez deux adresses, par exemple :
   - adresse d'installation : `http://192.168.1.2:3000/install`
   - adresse de la caisse : `https://192.168.1.2:3443`

   Les chiffres changent d'un magasin à l'autre : prenez **ceux affichés chez vous**.
   Le plus simple est de **scanner le QR code** de cette page avec l'appareil photo du téléphone.

**Navigateur à utiliser :** **Chrome** sur Android, **Safari** sur iPhone/iPad.

> **Le mode développeur n'est jamais nécessaire.** Ne l'activez pas, même si un tutoriel sur Internet le conseille.
> Sur Android, le téléphone demande seulement d'avoir un **verrouillage de l'écran** (code, schéma ou mot de passe) :
> c'est normal et obligatoire pour installer un certificat.

---

## Étape 1 : télécharger le certificat du magasin

1. Scannez le QR code, ou tapez l'**adresse d'installation** dans le navigateur, **avec `http://` au début**
   (exemple : `http://192.168.1.2:3000/install`).
2. Appuyez sur **« Télécharger le certificat »**.
   - **Android** : le fichier `caisse-ca.crt` est enregistré dans **Téléchargements**. S'il demande un nom, tapez `Caisse`.
   - **iPhone** : le message « Ce site web tente de télécharger un profil de configuration » apparaît : appuyez sur
     **Autoriser**, puis **Fermer**.

À quoi sert ce certificat ? Il permet la **connexion sécurisée** avec l'ordinateur de la caisse. Sans lui, la
**caméra** (scan des codes-barres, photos) et la **vente sans réseau** ne fonctionnent pas. Il est créé par
l'ordinateur de *votre* magasin et ne sert qu'à votre caisse.

---

## Étape 2 : installer le certificat

### Android

Le chemin dépend de la marque. **Astuce valable partout** : ouvrez **Paramètres**, touchez la **loupe** (recherche)
et tapez **`certificat`**. Choisissez **« Certificat CA »** ou **« Installer un certificat »**.

| Marque | Chemin dans Paramètres |
|---|---|
| **Samsung** | Sécurité et confidentialité › Autres paramètres de sécurité › Installer depuis le stockage de l'appareil › **Certificat CA** |
| **Google Pixel**, Android d'origine | Sécurité et confidentialité › Plus de paramètres de sécurité › Chiffrement et identifiants › Installer un certificat › **Certificat CA** |
| **Xiaomi, Redmi, Poco** | Mots de passe et sécurité › Confidentialité (ou Plus de paramètres) › Chiffrement et identifiants › Installer un certificat › **Certificat CA** |
| **Tecno, Infinix, itel** | Sécurité (ou Mot de passe et sécurité) › Chiffrement et identifiants › Installer un certificat › **Certificat CA** |
| **Huawei, Honor** | Sécurité › Plus de paramètres › Chiffrement et identifiants › Installer depuis la mémoire › **Certificat CA** |
| **Oppo, Realme, OnePlus** | Mot de passe et sécurité › Sécurité du système › Chiffrement et identifiants › Installer un certificat › **Certificat CA** |

Ensuite :
1. Un avertissement s'affiche (« Vos données ne seront pas privées… ») : appuyez sur **« Installer quand même »**.
   C'est normal : le certificat est celui de votre magasin.
2. Entrez le **code de déverrouillage** du téléphone. S'il n'y en a pas, le téléphone propose d'en créer un : faites-le.
3. Choisissez le fichier **`caisse-ca.crt`** dans **Téléchargements**.
4. Le message « Certificat CA installé » apparaît.

Pour vérifier : même menu › **Identifiants de confiance** › onglet **Utilisateur** : vous devez voir
« Caisse Gros et Detail - Autorite locale ».

> **Gardez le verrouillage de l'écran.** Si vous le supprimez plus tard, Android efface le certificat :
> il faudra refaire l'étape 2.

### iPhone / iPad

À faire **dans les 8 minutes** qui suivent le téléchargement (sinon le profil disparaît : retéléchargez-le).

1. Ouvrez **Réglages**. En haut, sous votre nom, touchez **« Profil téléchargé »**.
   (Si vous ne le voyez pas : Réglages › Général › **VPN et gestion de l'appareil**.)
2. Touchez **Installer** (en haut à droite), entrez le **code de l'iPhone**, puis **Installer** encore (deux fois), puis **OK**.
3. **Étape à ne pas oublier :** Réglages › Général › **Informations** › tout en bas **« Réglages des certificats »**
   › activez **« Caisse Gros et Detail - Autorite locale »** › **Continuer**.

Sans l'étape 3, l'iPhone continuera d'afficher « connexion non privée ».

---

## Étape 3 : ouvrir la caisse en connexion sécurisée

1. Dans **Chrome** (Android) ou **Safari** (iPhone), tapez l'**adresse de la caisse**, **avec `https://`**
   (exemple : `https://192.168.1.2:3443`). Ou revenez sur la page d'installation et touchez **« Ouvrir la caisse »**.
2. La page de connexion de la caisse s'affiche, **sans avertissement de sécurité**.
3. Connectez-vous avec votre **identifiant** et votre **code PIN** (donnés par le gérant).

---

## Étape 4 : ajouter l'icône « Caisse » sur l'écran d'accueil

Restez sur la page de la caisse (adresse en `https://`), puis :

### Android (Chrome)

1. Touchez le menu **⋮** (trois points, en haut à droite).
2. Touchez **« Installer l'application »** ou **« Ajouter à l'écran d'accueil »**.
3. Confirmez avec **Installer** ou **Ajouter**.
4. L'icône **« Caisse »** apparaît sur l'écran d'accueil. Elle ouvre la caisse en plein écran, comme une application.

Si l'icône n'apparaît pas (fréquent sur **Xiaomi, Tecno, Infinix**) : Paramètres › Applications › **Chrome** ›
Autorisations (ou Autres autorisations) › **« Raccourcis sur l'écran d'accueil »** › **Autoriser**. Puis recommencez.

### iPhone / iPad (Safari)

1. Touchez le bouton **Partager** (carré avec une flèche vers le haut, en bas de l'écran).
2. Faites défiler et touchez **« Sur l'écran d'accueil »**.
3. Laissez le nom **« Caisse »** et touchez **Ajouter**.

C'est terminé : ouvrez désormais la caisse **avec l'icône « Caisse »**.

---

## Problèmes fréquents

| Ce que vous voyez | Ce qu'il faut faire |
|---|---|
| **« Ce site est inaccessible »** / la page ne charge pas | Vérifiez que le téléphone est sur le **même Wi-Fi** que l'ordinateur et que la caisse tourne. Tapez l'adresse **complète** avec `http://` ou `https://` et le numéro après les deux-points (`:3000` ou `:3443`). Si ça ne marche toujours pas, la box bloque peut-être les appareils entre eux : branchez l'ordinateur de la caisse **en câble** à la box, ou activez le « Wi-Fi de la caisse ». Sur l'ordinateur, `diagnostic-reseau.bat` indique la cause. |
| **« Votre connexion n'est pas privée »** sur l'adresse `https://` | Le certificat n'est pas installé (refaites l'étape 2). Sur **iPhone**, l'option « Réglages des certificats » n'est pas activée (étape 2, point 3). |
| Android : **« Impossible d'installer les certificats CA à partir de cette application »**, ou rien ne se passe en touchant le fichier | Normal sur les Android récents : n'ouvrez pas le fichier depuis la notification ou le dossier. Passez par **Paramètres › … › Installer un certificat › Certificat CA** (étape 2). |
| Android demande de choisir entre **« Certificat CA »**, « Certificat VPN et applis » et « Certificat Wi-Fi » | Choisissez **Certificat CA**. |
| Android : **« Vous devez définir un verrouillage de l'écran »** | Créez un code, un schéma ou un mot de passe de déverrouillage, puis recommencez. |
| Android : le fichier `caisse-ca.crt` est **introuvable** | Ouvrez le dossier **Téléchargements** (Download) dans le sélecteur de fichiers. Sinon, retéléchargez le certificat (étape 1). |
| iPhone : **« Profil téléchargé »** n'apparaît pas dans Réglages | Le profil a expiré (plus de 8 minutes) ou il a été téléchargé avec **Chrome** : retéléchargez-le avec **Safari**. |
| Notification Android **« Le réseau peut être surveillé »** | Normal après l'installation d'un certificat. Elle signale seulement le certificat de votre magasin. |
| Un site ou une personne demande d'**activer le mode développeur** | Inutile pour la caisse. Ne le faites pas. |
| La caméra (scan) ne marche pas | Vous êtes sur l'adresse `http://…:3000`. Utilisez l'adresse sécurisée `https://…:3443` (étapes 2 et 3). |
| L'icône « Caisse » ouvre une page d'erreur alors qu'elle marchait | L'adresse de l'ordinateur a changé (box redémarrée). Regardez la nouvelle adresse dans **Paramètres › Connecter un appareil**, ouvrez-la, puis **refaites l'étape 4** (supprimez l'ancienne icône). Le certificat reste valable : pas besoin de refaire les étapes 1 et 2. Pour éviter ce cas, demandez au fournisseur Internet de « réserver » l'adresse de l'ordinateur de la caisse dans la box. |
| La caisse a été réinstallée sur **un autre ordinateur** | Le certificat change : refaites les étapes 1 à 4 sur chaque téléphone. Pour l'éviter, copiez le dossier `data\certs` de l'ancien ordinateur vers le nouveau avant de démarrer la caisse. |

---

## Sans certificat (dépannage rapide)

On peut aussi ouvrir la caisse directement à l'adresse `http://…:3000` (exemple `http://192.168.1.2:3000`), sans
installer de certificat, et l'ajouter à l'écran d'accueil de la même façon (étape 4).
Mais **sans la caméra** (pas de scan, pas de photos) et **sans la vente hors réseau**. À réserver au dépannage.

## Retirer le certificat (téléphone rendu ou changé)

- **Android** : Paramètres › … › Chiffrement et identifiants › **Identifiants de confiance** › onglet **Utilisateur** ›
  « Caisse Gros et Detail - Autorite locale » › **Supprimer**.
- **iPhone** : Réglages › Général › **VPN et gestion de l'appareil** › le profil « Caisse Gros et Detail - Autorite locale » › **Supprimer le profil**.
