---
title: Créer une scène
rank: 3
---

# Création de scènes

## Prise en main d'eCorpus

eCorpus est un **logiciel libre** permettant de conserver, annoter et diffuser des modèles 3D. Cet ensemble de tutoriel a pour but de vous permettre de **découvrir les fonctionnalités d'eCorpus** en tant qu'utilisateur, éditeur et administrateur.

* eCorpus utilise le visualisateur 3D <a href="https://smithsonian.github.io/dpo-voyager/">**DPO-Voyager**</a>.


## Découverte d'une scène eCorpus

<div class="media ratio ratio-16x9"><iframe src="https://pod.univ-lille.fr/video/40131-creer_scenemp4/?is_iframe=true" title="creer_scene.mp4" allowfullscreen loading="lazy"></iframe></div>


### Sommaire

* [Créer une scène eCorpus](#créer-une-scène-ecorpus)
* [Gérer les options de scène](#découvrir-les-options-de-gestion-de-scène)
    * [Visualiser sa scène](#le-bouton-voir)
    * [Editer sa scène](#le-bouton-editer)
    * [Administrer sa scène](#administrer-sa-scène)
* [Les bases pour un bon paramètrage de scène](#les-bases-pour-bien-paramètrer-sa-scène-rapidement)
    * [Aperçu rapide de l'interface de Voyager Story](#aperçu-rapide-de-linterface-de-voyager-story)
    * [Les contrôles de base](#les-contrôles-de-base)
    * [Créer une image de miniature](#créer-une-image-de-miniature)
    * [Recentrer un objet dans la scène](#centrer-son-modèle-automatiquement)
    * [Importer des fichiers dans la scène](#importer-des-fichiers-dans-la-scène)
* [Partager facilement sa scène](#pouvoir-partager-facilement-sa-scène-ecorpus)
    * [Implémenter la scène sur une page Web](#permettre-laffichage-de-la-scène-sur-une-page-web)
* [En savoir plus](#en-savoir-plus)


## Préparation d'une scène eCorpus

### Créer une scène eCorpus

#### Comment générer et mettre en ligne votre modèle 3D

Pour **charger un modèle 3D** sur votre compte eCorpus, rendez-vous sur la page d'accueil de votre base de données. Le logo affiché en haut à gauche de la page y ramène à tout moment.

<img class="shot" src="/assets/img/doc/SceneCreation_01.webp" alt="Page d'accueil d'eCorpus, avec le lien « créer » de la barre de navigation" width="1440" height="900" loading="lazy" />

Dans la barre de navigation, cliquez sur "**créer**". La page de téléversement s'ouvre : elle sert à créer une nouvelle scène comme à mettre à jour une scène existante.

<img class="shot" src="/assets/img/doc/SceneCreation_06.webp" alt="Page de téléversement avec un modèle sélectionné : nom de la scène, langue et optimisation" width="1440" height="900" loading="lazy" />

Déposez vos fichiers dans la zone prévue, ou cliquez dans cette zone pour parcourir vos documents. Il reste ensuite à renseigner trois éléments :

* le **nom de la scène**, prérempli à partir du nom du fichier. Ce nom apparaît dans l'URL de la scène : évitez les caractères spéciaux ;
* la **langue par défaut** de la scène ;
* l'option "**Optimiser les modèles**", à laisser activée pour les fichiers volumineux. La conversion s'exécute alors en tâche d'arrière-plan et la scène se charge plus vite dans les visualisateurs.

Cliquez enfin sur "**créer une scène**" pour lancer l'import du modèle.

* Les formats **.glb** et **.gltf** sont utilisés par l'éditeur eCorpus, ainsi que **.obj** accompagné de ses matériaux (.mtl et textures associées). Pour apprendre à exporter un modèle en .glb, reportez-vous à [Préparer son modèle 3D](../advancedUses/models/model.html).
* Si vous êtes administrateur de la base de données, vous pouvez aussi déposer une **archive .zip** contenant une ou plusieurs scènes eCorpus complètes (modèles, articles, annotations, vignettes). Le bouton "**extraire**" reconstruit alors les scènes telles qu'elles ont été exportées. Pour obtenir une telle archive, reportez-vous à [Télécharger la scène](#télécharger-la-scène).

### Découvrir les options de gestion de scène

Après avoir chargé votre modèle 3D, vous pouvez préparer vos collaborateurs d'édition, la langue de votre projet, la licence et les informations clés comme l'auteur, le site où l'œuvre est conservée ou la date de réalisation.

Le modèle apparaît dans "**mes scènes**" une fois l'importation terminée. Par défaut, la scène affiche une miniature représentant un cube en fil de fer, en attendant que vous en définissiez une depuis l'éditeur.

Chaque carte de scène propose deux actions.

#### Le bouton "Voir"

<img class="shot-small" src="/assets/img/doc/SceneCreation_03.webp" alt="Bouton « Voir » d'une carte de scène" width="168" height="47" loading="lazy" />

Il sert uniquement à **visualiser** votre scène 3D dans le visualisateur DPO-Voyager.

#### Le bouton "Editer"

<img class="shot-small" src="/assets/img/doc/SceneCreation_04.webp" alt="Bouton « Editer » d'une carte de scène" width="168" height="47" loading="lazy" />

Il sert à **éditer** votre scène 3D pour y changer et ajouter du contenu. Dans l'éditeur, la fenêtre du milieu, dite "Explorer", affiche le modèle importé : avec votre souris, vous pouvez changer votre vue sur l'objet. Pour en savoir plus sur les options d'édition, reportez-vous à [ce point](#les-bases-pour-bien-paramètrer-sa-scène-rapidement).

<a id="manage-scene-permissions"></a>
#### Administrer sa scène

<img class="shot-small" src="/assets/img/doc/SceneCreation_05.webp" alt="Carte d'une scène : vignette, nom, date et auteur" width="834" height="71" loading="lazy" />

Pour administrer une scène, cliquez sur son **nom** dans la liste, ou ouvrez son "**Aperçu**". Vous arrivez sur la fiche de la scène, qui récapitule sa vignette, ses métadonnées et ses tags.

<img class="shot" src="/assets/img/doc/AdminSettings_01.webp" alt="Fiche d'une scène : vignette, métadonnées, tags et menu de gauche" width="1440" height="900" loading="lazy" />

Le menu de gauche de cette fiche donne accès à toutes les opérations : "**Aperçu**", "**Voir**", "**Editer**", "**Historique**", "**tâches**" et "**Paramètres**".

Les droits d'accès, les tags, le renommage et l'archivage se trouvent dans "**Paramètres**". La page réunit trois blocs :

* "**Droits d'accès**" : le niveau d'accès public, le niveau par défaut des utilisateurs connectés, puis les droits accordés à des groupes ou à des utilisateurs nommés ;
* "**Modifier les tags**" : les collections auxquelles la scène appartient ;
* en bas de page, "**Renommer**", "**Archiver**" et "**Télécharger la scène**".

Le détail des niveaux de visibilité, de l'accès public, de l'accès par défaut et des groupes est expliqué pas à pas dans [Confidentialité des scènes](../explainers/permissions.html).

Voyons d'abord les différents niveaux de droit que vous pouvez attribuer à un utilisateur.

* **aucun** : la scène n'est pas accessible ;
* **lecture** : l'utilisateur voit la scène dans le visualisateur, sans pouvoir la modifier ;
* **écriture** : l'utilisateur voit et édite la scène 3D ;
* **administration** : l'utilisateur voit, édite et modifie les droits d'accès de cette scène. Ce niveau n'existe que pour un utilisateur nommé.

Deux règles générales s'appliquent à toute la scène :

* "**Accès public**" concerne tous les visiteurs, y compris les personnes non identifiées. Deux valeurs seulement : "aucun" ou "lecture". Pour qu'un lien de scène soit visible par tous, réglez-le sur "**lecture**" ;
* "**Accès par défaut**" concerne tous les membres ayant un compte sur la base de données : "aucun", "lecture" ou "écriture". Il ne peut pas être plus restrictif que l'accès public.

Pour donner des droits spécifiques à une personne, écrivez son nom d'utilisateur exact, choisissez le niveau, puis cliquez sur "**+**". Le bouton "**Ajouter un groupe**" fonctionne de la même façon avec un nom de groupe.

<img class="shot-small" src="/assets/img/doc/AdminSettings_03.webp" alt="Droits d'accès d'une scène : accès public, accès par défaut, groupes et utilisateurs" width="834" height="464" loading="lazy" />

##### Historique

L'entrée "**Historique**" affiche chaque changement effectué sur la scène depuis sa création. Si une mauvaise version a été enregistrée, survolez une étape et cliquez sur "**restaurer**" pour revenir à cet état.

<img class="shot" src="/assets/img/doc/AdminSettings_02.webp" alt="Historique des modifications d'une scène, avec les boutons « Restaurer »" width="1440" height="900" loading="lazy" />

**Attention, cliquer sur "restaurer" ne supprime pas les changements : de nouvelles entrées sont ajoutées à la date présente pour remettre la scène dans l'état où elle était à la date indiquée.**

##### Télécharger la scène

Le bouton "**Télécharger la scène**", en bas de la page "**Paramètres**", exporte la scène dans une archive .zip contenant la scène au format .json, les modèles .glb et les informations d'articles, d'annotations et de visites guidées présentes au moment du téléchargement.

Télécharger une scène eCorpus permet, par exemple :

* de récupérer les modèles de votre base de données pour un autre usage (impression 3D, édition du modèle, etc.) ;
* de copier votre scène sur une autre base de données eCorpus, en déposant l'archive sur la page de téléversement.

##### Ajouter sa scène dans une collection précise

Il est possible de créer et de gérer des collections de scènes eCorpus grâce aux **tags**.

Dans la page "**Paramètres**", le bloc "**Modifier les tags**" liste les tags actuels, et le champ "**Ajouter un tag**" permet d'en créer un nouveau.

<img class="shot-small" src="/assets/img/doc/AdminSettings_04.webp" alt="Modification des tags d'une scène" width="834" height="182" loading="lazy" />

* Pour rattacher la scène à **une collection existante**, commencez à saisir son nom : les tags déjà utilisés sont proposés au fur et à mesure ;
* Pour créer **une collection qui n'existe pas encore**, saisissez son nom en entier puis cliquez sur "**+**" : le tag est créé et associé immédiatement à la scène.

### Les bases pour bien paramètrer sa scène rapidement

####  Aperçu rapide de l'interface de Voyager Story 

Les différentes options sont détaillée au fil des sections qui suivent.

##### pour éditer votre scène

La barre du haut de Voyager Story regroupe les tâches d'édition :

<div class="section">
  <ul>
    <li>{% include sv_button.html name="Collection" icon="file" %} Titre, introduction, langues et copyright de la scène.</li>
    <li>{% include sv_button.html name="Annotations" icon="comment" %} Créer et modifier des annotations.</li>
    <li>{% include sv_button.html name="Articles" icon="file" %} Créer et éditer des articles.</li>
    <li>{% include sv_button.html name="Visites" icon="globe" %} Créer et modifier des visites guidées.</li>
    <li>{% include sv_button.html name="Audio" icon="audio" %} Ajouter et organiser des fichiers audio.</li>
    <li>{% include sv_button.html name="Action" icon="tape" %} Lancer des animations ou des sons au clic, au chargement ou pendant une visite.</li>
  </ul>
</div>

À droite de cette barre se trouvent {% include sv_button.html name="Capture" icon="camera" %} pour créer la miniature, {% include sv_button.html name="Sauvegarder" icon="save" %}, {% include sv_button.html name="Télécharger" icon="download" %} et {% include sv_button.html name="Quitter" icon="exit" %}.

Le panneau de gauche, "**Navigator**", liste les éléments de la scène (caméra, lumières, modèles). Sélectionnez-en un pour afficher ses **Paramètres** en dessous. Pour un modèle, le bouton {% include sv_button.html name="Pose" icon="move" %} permet de le positionner, et l'onglet "**Assets**" gère ses fichiers (niveaux de détail). Le bouton "**Import**" ajoute des fichiers à la scène.

##### pour explorer votre scène
  
  <div class="section">
      <ul>
        <li>{% include sv_button.html icon="globe" %} Afficher les visites guidées.</li>
        <li>{% include sv_button.html icon="file" %} Afficher les articles.</li>
        <li>{% include sv_button.html icon="comment" %} Afficher les annotations.</li>
        <li>{% include sv_button.html icon="share" %} Partager la scène.</li>
        <li>{% include sv_button.html icon="expand" %} Mode plein écran.</li>
        <li>{% include sv_button.html icon="tools" %} Outils et paramètres.</li>
      </ul>
    </div>


####  Les contrôles de base

<img class="shot" src="/assets/img/doc/SceneEdition_01.webp" alt="Voyager Story : barre des tâches, Navigator et vue 3D de la scène" width="1440" height="900" loading="lazy" />


* Restez appuyé sur clic gauche et bougez votre souris pour pivoter autour de l'objet.

* Utilisez la molette de la souris pour zoomer.

* Restez appuyé sur clic droit et bougez votre souris pour déplacer la vue.

* Double-cliquez sur l'objet pour tourner autour de ce point.

Le tutoriel [Naviguer dans une scène](navigation.html) détaille toutes les commandes, à la souris, au doigt et au clavier.

Vous noterez que le titre de la scène est affiché en haut à gauche de la vue 3D. Pour le changer, cliquez sur la tâche "**Collection**" dans la barre du haut : ses réglages s'affichent dans l'onglet "**Task**", sous le "**Navigator**".

<img class="shot" src="/assets/img/doc/SceneEdition_02.webp" alt="Tâche Collection de Voyager Story : langue, titre, introduction et copyright" width="1440" height="900" loading="lazy" />

Vous pourrez ici changer la langue de la scène, son titre, l'introduction qui s'affichera en pop-up à chaque ouverture de la scène par un utilisateur, et le copyright. Changer la langue ajoutera une nouvelle langue à la scène et ne supprimera _pas_ les changements faits sur la langue d'origine.

_Vous pouvez donc avoir plusieurs langues sur une même scène._

<img class="shot-small" src="/assets/img/doc/SceneEdition_03.webp" alt="Boutons Capture, Sauvegarder, Télécharger et Quitter de Voyager Story" width="446" height="50" loading="lazy" />

**Pour sauvegarder vos changements**, cliquez sur le bouton "**Sauvegarder**" en haut à droite.

#### Créer une image de miniature

Pour **créer une miniature** de votre scène 3D, cliquez sur "**Capture**", en haut à droite, à côté de "**Sauvegarder**". Un cadre apparaît sur la vue 3D : il délimite la miniature.

<img class="shot" src="/assets/img/doc/SceneEdition_04.webp" alt="Tâche Capture de Voyager Story, avec le cadre de la miniature sur la vue 3D" width="1440" height="900" loading="lazy" />

Les options de la capture s'affichent en bas à gauche de votre écran. Dans "**Miniature**", cliquez sur le bouton "**Take Screenshot**" pour que l'éditeur prenne une "photo" de la scène dans son état actuel. L'aperçu se met alors à jour dans "**Preview**". N'hésitez pas à orienter votre objet différemment et à le déplacer si besoin : vous pouvez recommencer la capture autant de fois que nécessaire.

<img class="shot-small" src="/assets/img/doc/SceneEdition_05.webp" alt="Panneau de la capture : Take Screenshot, Sauvegarder et aperçu de la miniature" width="318" height="573" loading="lazy" />

Une fois que l'image vous convient, sauvegardez-la en cliquant sur le bouton "**Sauvegarder**" à côté de "**Take Screenshot**".

**Attention : le bouton "Sauvegarder" de la barre du haut enregistre la scène, pas la miniature. Pensez à sauvegarder la miniature dans le panneau de la capture, sans quoi vous risquez de la perdre.**

#### Centrer son modèle automatiquement

Lors de l'importation de votre modèle 3D, il se peut que l'emplacement du modèle ne soit pas le bon. Si vous remarquez que votre modèle est excentré dans la scène, ou que son centre de rotation ne semble pas correct, vous pouvez corriger son emplacement avec l'outil "**Pose**" : sélectionnez le modèle dans le "**Navigator**", puis cliquez sur le bouton "**Pose**" en haut de ses "**Paramètres**".

<img class="shot" src="/assets/img/doc/SceneEdition_07.webp" alt="Outil Pose de Voyager Story : la vue 3D divisée en quatre plans avec la grille" width="1440" height="900" loading="lazy" />

La vue 3D est alors divisée en 4 plans, montrant respectivement une vue 3/4, une vue de dessus, une vue de côté et une vue de face de votre scène.

Vous remarquerez également l'apparition d'une grille virtuelle. Cette grille ne sert que de repère pour repositionner votre modèle, elle n'apparaîtra donc pas sur votre scène finale.

Le centre de cette grille correspond au centre de rotation de la scène. Nous vous conseillons donc de replacer votre objet de manière à ce que son centre de rotation soit placé au centre de cette grille.

<img class="shot-small" src="/assets/img/doc/SceneEdition_08.webp" alt="Panneau Pose : Reset, Tourner, Déplacer, Centrer, Recadrer, unités, position et rotation" width="318" height="276" loading="lazy" />

Pour recentrer facilement votre modèle, cliquez sur le bouton "**Centrer**" du panneau "**Pose**". "**Tourner**" et "**Déplacer**" permettent d'ajuster le modèle à la souris dans la vue 3D, et "**Reset**" annule ces changements.

Il se peut que le recentrage automatique ne suffise pas à régler les problèmes de placement. Pour replacer votre modèle manuellement, changez les valeurs de "**Position**" et de "**Rotation**".

#### Importer des fichiers dans la scène

Le bouton "**Import**", en haut du "**Navigator**", ouvre la fenêtre "**Importer un fichier**". Ajoutez-y vos fichiers avec "**Ajouter des fichiers**", ou déposez-les n'importe où dans la page.

<img class="shot-small" src="/assets/img/doc/SceneEdition_09.webp" alt="Fenêtre « Importer un fichier » de Voyager Story : fichiers, nouveau modèle, qualités et optimisation" width="472" height="438" loading="lazy" />

Pour un modèle 3D (.glb, .gltf, ou .obj avec ses matériaux) :

* "**Nouveau modèle**" l'ajoute à la scène, sous le nom indiqué ; "**Modèle existant**" remplace les fichiers d'un modèle déjà présent dans la scène ;
* "**Qualités**" indique les niveaux de détail que fournira ce fichier, de "Thumb" à "Highest", plus "AR" pour la [réalité augmentée](../advancedUses/augmented_reality.html). Une qualité déjà présente dans le modèle est remplacée ;
* "**Optimiser**", coché par défaut, compresse le modèle pour qu'il se charge plus vite. Décoché, la qualité la plus haute garde le fichier original.

Cliquez enfin sur "**Importer le modèle**".

Une image peut servir de carte d'environnement, de carte de superposition ou de plan image. Les autres fichiers (articles, audio, sous-titres…) sont ajoutés tels quels aux fichiers de la scène.

## Pouvoir partager facilement sa scène eCorpus

Une fois votre scène créée et paramétrée selon votre souhait, il vous ait possible de la partager. Pour cela, plusieurs solutions sont possibles:

#### Partager le lien du visualisateur

La première solution est également la plus simple: il s'agit de se rendre sur le visualisateur de la scène eCorpus (bouton **"Voir"**) et de copier coller le lien pour le partager ensuite sur des publications de réseau sociaux (type LinkedIn).

**Attention : pour que la scène soit visible par le public non identifié, réglez "Accès public" sur "lecture" dans les "Paramètres" de la scène.**

#### Permettre l'affichage de la scène sur une page Web

Cette solution permet l'affichage d'une scène eCorpus dans une page Web. Chaque scène eCoprus possède une icône de **Partage**, situé à gauche de l'Explorer, permettant la copie d'un code "Iframe".
[Vous trouverez ici la liste des icônes de l'Explorer](#pour-explorer-votre-scène)

Il suffit donc de récupérer de copier coller ce colle dans le code de votre page, à l'endroit souhaité.

**Attention : pour que la scène soit visible par le public non identifié, réglez "Accès public" sur "lecture" dans les "Paramètres" de la scène.**

#### Partager la scène à ses collègues vient les droits d'administration

Si vos collègues possèdent un compte sur votre base de données eCorpus, vous pouvez partager votre scène avec eux en lecture seule. Il suffit d'ajouter le nom d'utilisateur de la personne dans les **droits d'accès** de la scène, avec le niveau "lecture", comme [montré dans ce point](#administrer-sa-scène). Les groupes y remplacent avantageusement les ajouts individuels quand plusieurs personnes doivent recevoir les mêmes droits.

La scène s'affichera alors dans la liste de cet utilisateur.


## En savoir plus
Si vous souhaitez en apprendre plus sur les fonctionnalités d'eCorpus, vous pouvez vous rendre sur ce guide: <a href="annotation">Créer des annotations</a>.


* [Revenir en haut de la page](#prise-en-main-decorpus)