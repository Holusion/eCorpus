---
title:  Export de données
description: Exportez vos données (petites instances)
rank: 3
---


# Export de données

## Export sélectif

Ouvrez la page de **recherche** de votre instance eCorpus (le champ de recherche de la barre de navigation, ou le bouton "**chercher une scène**" de la page d'accueil). Cochez les scènes que vous souhaitez exporter et cliquez sur le bouton "**Télécharger la sélection**".

Pour une seule scène, le bouton "**Télécharger la scène**" se trouve aussi en bas de la page "**Paramètres**" de la scène.

## Export massif

Sur la même page de **recherche**, connecté en tant qu'administrateur, augmentez le nombre de "**Résultats par page**" pour afficher toutes les scènes, cochez "**Sélectionner tout**", puis cliquez sur "**Télécharger la sélection**".

Le téléchargement devrait se lancer en quelques secondes.

Le Zip ainsi exporté a la structure suivante:

```
scenes/
├── scene1/
│   ├── scene.svx.json
│   ├── models/
│   │   ├── scene1.glb
│   ├── articles/
│   │   ├── article1-fr.html
│   │   ├── article1-en.html
│   ├── scene-image-high.jpg
│   ├── scene-image-low.jpg
│   ├── scene-image-medium.jpg
│   ├── scene-image-thumb.jpg
├── scene2/
  [...]
```

