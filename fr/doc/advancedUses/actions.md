---
title: Créer des actions
description: Lancer des animations, des sons ou des changements d'état au clic, au chargement ou pendant une visite
rank: 9
---

# Créer des actions

Une **action** déclenche quelque chose dans la scène quand un événement se produit : jouer l'animation d'un modèle quand on clique dessus, lancer une piste audio à l'ouverture d'une annotation, afficher une annotation à une étape de visite guidée…

Les actions se créent dans la tâche {% include sv_button.html name="Action" icon="tape" %} de Voyager Story, et appartiennent à un **modèle** : chaque modèle de la scène a sa propre liste d'actions.

### Sommaire

* [Créer une action](#créer-une-action)
* [Le déclencheur](#le-déclencheur)
* [Le type d'action](#le-type-daction)
    * [Jouer une animation](#jouer-une-animation)
    * [Jouer un son](#jouer-un-son)
    * [Afficher ou masquer une annotation](#afficher-ou-masquer-une-annotation)
    * [Changer l'état de la scène](#changer-létat-de-la-scène)
    * [Activer ou désactiver une autre action](#activer-ou-désactiver-une-autre-action)
* [À savoir](#à-savoir)

## Créer une action

1. Ouvrez la scène en mode édition, puis sélectionnez un **modèle** dans le "**Navigator**". Tant qu'aucun modèle n'est sélectionné, la tâche affiche "Please select a model node to edit its actions."
2. Cliquez sur la tâche "**Action**" dans la barre du haut.
3. Cliquez sur "**Create**". Une action nommée "Action0" apparaît dans la liste, avec son type et son déclencheur ("PlayAnimation/OnClick" par défaut).

<img class="shot" src="/assets/img/doc/Actions_01.webp" alt="Tâche Action de Voyager Story : une action qui joue l'animation du modèle au clic" width="1440" height="900" loading="lazy" />

Sélectionnez une action dans la liste pour afficher ses paramètres, en dessous :

<img class="shot-small" src="/assets/img/doc/Actions_02.webp" alt="Paramètres d'une action : Name, Trigger, Type, Style, Speed, Animation, ClampOnEnd et Enabled" width="318" height="573" loading="lazy" />

* **Name** : le nom de l'action, affiché dans la liste ;
* **Trigger** : l'événement qui déclenche l'action (voir ci-dessous) ;
* **Type** : ce que fait l'action (voir ci-dessous). Les paramètres qui suivent dépendent du type choisi ;
* **Enabled** : une action désactivée ne se déclenche pas. D'autres actions peuvent l'activer ou la désactiver.

Le bouton "**Delete**" supprime l'action sélectionnée. Comme pour le reste de la scène, cliquez sur "**Sauvegarder**" pour enregistrer vos actions.

## Le déclencheur

| Trigger | L'action se déclenche… | Paramètres associés |
|---|---|---|
| **OnClick** | quand le visiteur clique sur le modèle | |
| **OnLoad** | au chargement de la scène | |
| **OnAnnotation** | quand le visiteur ouvre une annotation | **AnnotationT** : l'annotation |
| **OnTourStep** | quand une visite guidée arrive à une étape | **Tour** et **TourStep** : la visite et l'étape |
| **OnActionEnd** | quand une autre action se termine | **Action** : l'action qu'elle suit |
| **OnActionBegin** | quand une autre action commence | **Action** : l'action qu'elle accompagne |

*OnActionEnd* et *OnActionBegin* permettent d'enchaîner des actions : par exemple, une deuxième animation qui démarre à la fin de la première.

## Le type d'action

### Jouer une animation

**PlayAnimation** joue une animation contenue dans le fichier du modèle. Les animations se créent dans un logiciel 3D (Blender par exemple) et sont exportées avec le modèle au format .glb : voir [Préparer son modèle 3D](models/model.html).

* **Animation** : l'animation à jouer, parmi celles du modèle ;
* **Style** : *Single* la joue une fois, *PingPong* la joue à l'endroit puis à l'envers, *Loop* la répète en boucle ;
* **Speed** : la vitesse de lecture (1 = vitesse normale) ;
* **ClampOnEnd** (style *Single* uniquement) : laisse le modèle dans la position de la fin de l'animation, au lieu de revenir à sa position de départ.

Une animation en boucle déjà en cours n'est pas relancée par un nouveau déclenchement.

### Jouer un son

**PlayAudio** lance un élément sonore de la scène (voir [Ajouter de l'audio](../tutorials/audio.html)).

* **Audio** : l'élément sonore à jouer ;
* **SyncWith** : une animation avec laquelle synchroniser le son.

Les navigateurs bloquent les sons qui démarrent sans action du visiteur : un son n'est pas joué par le déclencheur *OnLoad*. Story signale aussi qu'un son déclenché par *OnLoad* ou *OnTourStep* pose un problème d'accessibilité.

### Afficher ou masquer une annotation

**ShowAnnotation**, **HideAnnotation** et **ToggleAnnotation** affichent, masquent ou basculent la visibilité des annotations choisies dans le paramètre **Annotation**.

### Changer l'état de la scène

**StateChange** applique un *état* : un ensemble de changements de paramètres de la scène (visibilité d'un modèle, matériau, position…), joués comme une transition.

<img class="shot" src="/assets/img/doc/Actions_03.webp" alt="Action de type StateChange : le panneau des états s'ouvre sous la vue 3D" width="1440" height="900" loading="lazy" />

Quand le type *StateChange* est choisi, le panneau des états s'ouvre sous la vue 3D :

* "**Record**" lance l'enregistrement : faites vos changements dans la scène, puis cliquez de nouveau sur "**Record**" ; les différences deviennent un nouvel état ;
* "**View**" applique l'état sélectionné, pour le vérifier ;
* "**Default State**" ramène la scène à son état d'origine ;
* "**Delete**" supprime l'état sélectionné.

Choisissez ensuite l'état à appliquer dans le paramètre **State** de l'action.

Pour les changements liés aux étapes d'une visite guidée, Story recommande d'utiliser plutôt les étapes de la visite elles-mêmes (voir [Visites guidées animées](animatedtours.html)) : un *StateChange* déclenché par *OnTourStep* peut avoir des effets inattendus.

### Activer ou désactiver une autre action

**EnableAction** et **DisableAction** activent ou désactivent l'action choisie dans le paramètre **ActionTarget**. Par exemple, une animation peut désactiver le clic sur le modèle pendant qu'elle se joue, et une autre action, déclenchée par *OnActionEnd*, le réactiver à la fin.

## À savoir

* Un clic sur une annotation ne déclenche pas les actions *OnClick* du modèle qui la porte, et l'outil de mesure les suspend tant qu'il est actif.
* Pendant une visite guidée, les déclencheurs *OnClick* et *OnAnnotation* sont ignorés : seule la visite pilote la scène. Au passage à l'étape suivante, les animations en cours sont amenées directement à leur fin.
* Si l'annotation d'un déclencheur *OnAnnotation* a une vue enregistrée, l'action attend la fin du déplacement de la caméra.
* L'interface de la tâche Action n'est pas traduite : ses libellés restent en anglais.
