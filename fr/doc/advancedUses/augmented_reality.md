---
title: Réalité Augmentée
rank: 10
---

## Réalité augmentée



<img class="shot" src="/assets/img/doc/AR_nu_fardeau.jpg" alt="Modèle 3D en Réalité Augmentée" width="1333" height="750" loading="lazy" />

La fonctionnalité **Augmented Reality** (AR), dites **Réalité Augmentée** (RA) permet la surimpression d'un objet numérique dans un environnement réel.

Le module de réalité augmentée fonctionne en transmettant au navigateur mobile un modèle 3D compatible.

Les systèmes d'exploitation **iOS** et **Android** demandent une implémentation spécifique, qui sont décrites ci-après.

### Sommaire

* [iPhone (iOS)](#iphone-ios)
    * [Mise à jour du SVX](#mise-à-jour-du-svx)
    * [Chargement du SVX](#chargement-du-svx)
    * [Générer le USDZ](#générer-le-usdz)
    * [Importer le USDZ](#importer-le-usdz)
* [Smartphone (Android)](#smartphone-android)
    * [Mise à jour du SVX](#mise-à-jour-du-svx-1)
    * [Chargement du SVX](#chargement-du-svx-1)
    * [Générer le GLB](#générer-le-glb)
    * [Importer le GLB](#importer-le-glb)

### iPhone (iOs)

Ce module utilise l'[ARKit](https://developer.apple.com/augmented-reality/arkit/) d'Apple pour iOS et des modèles 3D au format USDZ

#### Mise à jour du SVX

**Prérequis :** 

- être familier avec la structure de données des scènes eCorpus. Celle-ci est héritée du [format de document SVX de la scène Voyager](https://smithsonian.github.io/dpo-voyager/document/overview/). 
- savoir utiliser les [API](../hosting/api) de eCorpus pour modifier les fichiers de la scène.


**Ajouter le modèle AR dans le SVX**

Récupérer le SVX de la scène à partir de l'interface ou [à partir de l'API](../hosting/api).


Editer la section derivative pour ajouter un nouvel élement avec les informations suivantes :
- usage : iOSApp3D
- quality : AR

Le resultat devrait s'approcher de celui-ci :  

```json
{"SVX...": {"SVX..."},

    "derivatives":[
       {
           "existing derivatives":"...",
        },

       {"usage":"iOSApp3D",
        "quality":"AR",
       "assets":[
           {"uri":"${FILENAME}.usdz",
           "type":"Model",
           "Type":"model/vnd.usdz+zip"}
           ]
        }

    ],
"SVX...": {"SVX..."},
}
```

#### Chargement du SVX

Remplacer le SVX existant en utilisant l'API.

```bash
curl -L -XPUT -H "Authorization: Bearer ${TOKEN}" -H "Content-Type: application/json" --data-binary @scene.svx.json https://${HOSTNAME}/scenes/${NAME}/scene.svx.json
```

#### Générer le USDZ

**Depuis Blender**, exporter en USD* et enregistrer la scène sous le nom ${FILENAME}.usdz

Recommandation de qualité :

- Polycount : 200k
- Texture 4k 

**Depuis un Mac**, utiliser [Reality Converter](https://developer.apple.com/reality-composer-pro/) pour transformer un fichier 3D en usdz.

#### Importer le USDZ

Importer le modèle avec l'API.

```bash
curl -L -XPUT -H "Authorization: Bearer ${TOKEN}" --data-binary @${FILENAME}.usdz https://${HOSTNAME}/scenes/${NAME}/${FILENAME}.usdz
```

La scène proposera maintenant un option AR pour les mobiles iOS ayant accès à l'ARKit.

<img class="shot-small" src="/assets/img/doc/AR.jpg" alt="Option AR activée sur mobile" width="750" height="1086" loading="lazy" />


### Smartphone (Android)

Ce module utilise les fonctionnalités d'Android et des modèles 3D au format glTF (.GLB).

#### Mise à jour du SVX

**Prérequis:**

- être familier avec la structure de données des scènes eCorpus. Celle-ci est héritée du [format de document SVX de la scène Voyager](https://smithsonian.github.io/dpo-voyager/document/overview/). 
- savoir utiliser les [API](../hosting/api) de eCorpus pour modifier les fichiers de la scène.

**Ajouter le modèle AR dans le SVX**

Récupérer le SVX de la scène à partir de l'interface ou [à partir de l'API](../hosting/api).


Editer la section derivative pour ajouter un nouvel élement avec les informations suivantes :
- usage : App3D
- quality : AR

Le resultat devrait s'approcher de celui-ci :  

```json
{"SVX...": {"SVX..."},

    "derivatives":[
       {
           "existing derivatives":"...",
        },

       {"usage":"App3D",
        "quality":"AR",
       "assets":[
           {"uri":"${FILENAME}.glb",
           "type":"Model",
           "Type":"model/vnd.glb+zip"}
           ]
        }

    ],
"SVX...": {"SVX..."},
}
```

Il est également possible d'importer un modèle au format .GLB dans une scène eCorpus déjà existante avec le bouton **Import** du Navigator de Voyager Story : choisissez **Modèle existant**, puis la qualité **AR** (voir [Importer des fichiers dans la scène](../tutorials/import.html#importer-des-fichiers-dans-la-scène)).

Cette opération rajoutera une dérivative dans le SVX sous cette forme:

```json
{"SVX...": {"SVX..."},

    "derivatives":[
       {
           "existing derivatives":"...",
        },

       {"usage":"Web3D",
        "quality":"AR",
       "assets":[
           {"uri":"${FILENAME}.glb",
           "type":"Model",
           "Type":"model/vnd.glb+zip"}
           ]
        }

    ],
"SVX...": {"SVX..."},
}
```

#### Chargement du SVX

Remplacer le SVX existant en utilisant l'API.

```bash
curl -L -XPUT -H "Authorization: Bearer ${TOKEN}" -H "Content-Type: application/json" --data-binary @scene.svx.json https://${HOSTNAME}/scenes/${NAME}/scene.svx.json
```

#### Générer le GLB

**Depuis Blender**, exporter en glTF et enregistrer la scène sous le nom ${FILENAME}.glb

Recommandation de qualité :

- Polycount : 200k
- Texture 4k 

#### Importer le GLB

Importer le modèle avec l'API.

```bash
curl -L -XPUT -H "Authorization: Bearer ${TOKEN}" --data-binary @${FILENAME}.usdz https://${HOSTNAME}/scenes/${NAME}/${FILENAME}.usdz
```

La scène proposera maintenant un option AR pour les mobiles Android ayant un navigateur compatible.

<img class="shot-small" src="/assets/img/doc/AR.jpg" alt="Option AR activée sur mobile" width="750" height="1086" loading="lazy" />