---
title: Exporting your data
rank: 3
---
# Exporting your data

## Selective export

Open the **search** page of your eCorpus instance (the search field of the navigation bar, or the "**search scenes**" button of the home page). Tick the scenes you wish to export and click the "**Download selected scenes**" button.

For a single scene, the "**Download this scene**" button is also at the bottom of the scene's "**Settings**" page.

## Full export

On the same **search** page, signed in as an administrator, raise "**Results per page**" to list every scene, tick "**Select all**", then click "**Download selected scenes**".

Download should start in a few seconds. The exported zip follows this structure :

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

