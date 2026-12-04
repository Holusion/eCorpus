---
title: Creating a Scene
rank: 3
---

# Model import and scene creation

## Getting Started with eCorpus

eCorpus is **open-source software** designed to preserve, annotate, and share 3D models. This series of tutorials is intended to help you **explore the features of eCorpus** as a user, editor, and administrator.

* eCorpus uses the 3D viewer <a href="https://smithsonian.github.io/dpo-voyager/">**DPO-Voyager**</a>.

## Exploring an eCorpus Scene

<div class="media ratio ratio-16x9"><iframe src="https://pod.univ-lille.fr/video/40131-creer_scenemp4/?is_iframe=true" title="creer_scene.mp4" allowfullscreen loading="lazy"></iframe></div>

### Table of Contents

* [Create an eCorpus Scene](#create-an-ecorpus-scene)
* [Manage Scene Options](#manage-scene-options)
    * [View Your Scene](#the-view-button)
    * [Edit Your Scene](#the-edit-button)
    * [Manage Scene Permissions](#manage-scene-permissions)
* [Scene Setup Essentials](#scene-setup-essentials)
    * [Quick Overview of Voyager Story Interface](#quick-overview-of-voyager-story-interface)
    * [Basic Controls](#basic-controls)
    * [Create a Thumbnail Image](#create-a-thumbnail-picture)
    * [Auto-Center Your Model](#center-your-model-automatically)
    * [Import Files into the Scene](#import-files-into-the-scene)
* [Sharing Your eCorpus Scene Easily](#sharing-your-ecorpus-scene-easily)
    * [Displaying the Scene on a Web Page](#displaying-the-scene-on-a-web-page)
* [Learn More](#learn-more)

## Preparing an eCorpus Scene

### Create an eCorpus Scene

#### How to Generate and Upload Your 3D Model

To **upload a 3D model** to your eCorpus account, go to the main page of your database. The logo in the top-left corner brings you back there at any time.

<img class="shot" src="/assets/img/doc/SceneCreation_01_en.webp" alt="eCorpus home page, with the &quot;upload&quot; link of the navigation bar" width="1440" height="900" loading="lazy" />

In the navigation bar, click "**upload**". The page opens: it is used both to create a new scene and to update an existing one.

<img class="shot" src="/assets/img/doc/SceneCreation_06_en.webp" alt="Upload page with a model selected: scene name, language and optimization" width="1440" height="900" loading="lazy" />

Drop your files into the area, or click inside it to browse your computer. Three fields then need filling in:

* the **scene name**, prefilled from the file name. It appears in the scene URL, so avoid special characters;
* the scene **default language**;
* the "**Optimize models**" option, which is best left enabled for large files. The conversion then runs as a background task and the scene loads much faster in the viewers.

Click "**create a scene**" to start the import.

* The eCorpus editor uses **.glb** and **.gltf** files, as well as **.obj** files with their materials (.mtl and associated textures). To learn how to export a model as .glb, see [Preparing your 3D model](../advancedUses/models/model.html).
* Database administrators can also drop a **.zip archive** holding one or more complete eCorpus scenes (models, articles, annotations, thumbnails). The "**extract**" button then rebuilds the scenes as they were exported. To produce such an archive, see [Download the scene](#download-the-scene).

### Manage Scene Options

After uploading your 3D model, you can prepare your editing collaborators, your project language, the licence and key metadata such as the author, the place where the work is kept or the creation date.

Once the import is complete, the model appears under "**my scenes**". By default the scene shows a wireframe cube thumbnail until you capture one from the editor.

Each scene card offers two actions.

#### The View Button

<img class="shot-small" src="/assets/img/doc/SceneCreation_03_en.webp" alt="&quot;View&quot; button of a scene card" width="156" height="47" loading="lazy" />

It only **displays** your 3D scene in the DPO-Voyager viewer.

#### The Edit Button

<img class="shot-small" src="/assets/img/doc/SceneCreation_04_en.webp" alt="&quot;Edit&quot; button of a scene card" width="156" height="47" loading="lazy" />

It **edits** your 3D scene, to change and add content. In the editor, the central window called "Explorer" shows the imported model: with your mouse, you can change your view of the object. For more on editing options, see [this section](#scene-setup-essentials).

<a id="manage-scene-permissions"></a>
#### Manage Scene Permissions

<img class="shot-small" src="/assets/img/doc/SceneCreation_05_en.webp" alt="A scene card: thumbnail, name, date and author" width="834" height="71" loading="lazy" />

To manage a scene, click its **name** in the list, or open its "**Overview**". You land on the scene sheet, which summarises its thumbnail, metadata and tags.

<img class="shot" src="/assets/img/doc/AdminSettings_01_en.webp" alt="A scene's page: thumbnail, metadata, tags and left menu" width="1440" height="900" loading="lazy" />

The left menu of that sheet gives access to every operation: "**Overview**", "**View**", "**Edit**", "**Scene History**", "**tasks**" and "**Settings**".

Access rights, tags, renaming and archiving live under "**Settings**". The page holds three blocks:

* "**Access rights**": the public access level, the default level for signed-in users, then the rights granted to groups or named users;
* "**Edit tags**": the collections the scene belongs to;
* at the bottom of the page, "**Rename**", "**Archive**" and "**Download this scene**".

The details of the visibility levels, public access, default access and groups are explained step by step in [Scene privacy](../explainers/permissions.html).

Permission levels you can grant to a user:

* **none**: the scene cannot be accessed;
* **read**: the user sees the scene in the viewer but cannot change it;
* **write**: the user sees and edits the 3D scene;
* **administration**: the user sees, edits and changes the access rights of that scene. This level only exists for a named user.

Two general rules apply to the whole scene:

* "**Public access**" applies to every visitor, including people who are not signed in. Only two values: "none" or "read". For a scene link to be visible to anyone, set it to "**read**";
* "**Default access**" applies to every member with an account on the database: "none", "read" or "write". It cannot be more restrictive than public access.

To give specific rights to a person, type their exact username, pick the level, then click "**+**". The "**Add group**" button works the same way with a group name.

<img class="shot-small" src="/assets/img/doc/AdminSettings_03_en.webp" alt="A scene's access rights: public access, default access, groups and users" width="834" height="464" loading="lazy" />

##### Scene History

The "**Scene History**" entry lists every change made to the scene since its creation. If a wrong version was saved, hover over a step and click "**restore**" to go back to that state.

<img class="shot" src="/assets/img/doc/AdminSettings_02_en.webp" alt="A scene's edition history, with the &quot;Restore&quot; buttons" width="1440" height="900" loading="lazy" />

**Careful: clicking "restore" does not delete changes. New entries are added at the present date to put the scene back in the state it was in at the stated date.**

##### Download the scene

The "**Download this scene**" button, at the bottom of the "**Settings**" page, exports the scene as a .zip archive holding the scene in .json format, the .glb models and the articles, annotations and guided tours present at the time of download.

Downloading an eCorpus scene is useful, for example:

* to get the models of your database for another use (3D printing, model editing, etc.);
* to copy your scene to another eCorpus database, by dropping the archive on the upload page.

##### Add Scene to a Collection

Collections of eCorpus scenes are created and managed with **tags**.

On the "**Settings**" page, the "**Edit tags**" block lists the current tags, and the "**Add a tag**" field creates a new one.

<img class="shot-small" src="/assets/img/doc/AdminSettings_04_en.webp" alt="Editing a scene's tags" width="834" height="182" loading="lazy" />

* To attach the scene to **an existing collection**, start typing its name: tags already in use are suggested as you type;
* To create **a collection that does not exist yet**, type its full name then click "**+**": the tag is created and attached to the scene straight away.

### Scene Setup Essentials

#### Quick Overview of Voyager Story Interface

##### To edit your scene

The top bar of Voyager Story holds the editing tasks:

<div class="section">
  <ul>
    <li>{% include sv_button.html name="Collection" icon="file" %} The scene title, introduction, languages and copyright.</li>
    <li>{% include sv_button.html name="Annotations" icon="comment" %} Create and edit annotations.</li>
    <li>{% include sv_button.html name="Articles" icon="file" %} Create and edit articles.</li>
    <li>{% include sv_button.html name="Tours" icon="globe" %} Create and edit guided tours.</li>
    <li>{% include sv_button.html name="Audio" icon="audio" %} Add and organize audio.</li>
    <li>{% include sv_button.html name="Action" icon="tape" %} Play animations or sounds on a click, on load or during a tour.</li>
  </ul>
</div>

On the right of that bar are {% include sv_button.html name="Capture" icon="camera" %} to create the thumbnail, {% include sv_button.html name="Save" icon="save" %}, {% include sv_button.html name="Download" icon="download" %} and {% include sv_button.html name="Exit" icon="exit" %}.

The left panel, "**Navigator**", lists the scene's elements (camera, lights, models). Select one to show its **Settings** below. For a model, the {% include sv_button.html name="Pose" icon="move" %} button positions it, and the "**Assets**" tab manages its files (levels of detail). The "**Import**" button adds files to the scene.

##### To explore your scene

<div class="section">
    <ul>
    <li>{% include sv_button.html icon="globe" %} Display tours.</li>
    <li>{% include sv_button.html icon="file" %} Display articles.</li>
    <li>{% include sv_button.html icon="comment" %} Display annotations.</li>
    <li>{% include sv_button.html icon="share" %} Share the scene.</li>
    <li>{% include sv_button.html icon="expand" %} Fullscreen mode.</li>
    <li>{% include sv_button.html icon="tools" %} Tools and settings.</li>
    </ul>
</div>
  

#### basic controls

<img class="shot" src="/assets/img/doc/SceneEdition_01_en.webp" alt="Voyager Story: task bar, Navigator and the scene's 3D view" width="1440" height="900" loading="lazy" />


* Hold down left click and move your mouse to rotate around the object.

* Use the mouse wheel to zoom.

* Hold down right click and move your mouse to pan the view.

* Double-click on the object to turn around that point.

The [Navigating a Scene](navigation.html) tutorial details every control, with a mouse, a finger or the keyboard.

You will notice that the scene title is displayed at the top left of the 3D view. To change it, click the "**Collection**" task in the top bar: its settings show in the "**Task**" tab, below the "**Navigator**".

<img class="shot" src="/assets/img/doc/SceneEdition_02_en.webp" alt="Voyager Story's Collection task: language, title, introduction and copyright" width="1440" height="900" loading="lazy" />

Here you can change the language of the scene, its title, the introduction which will be displayed in a pop-up each time a user opens the scene, and the copyright. Changing the language will add a new language to the scene and will _not_ remove changes made to the original language.

_You can therefore have several languages on the same scene._

<img class="shot-small" src="/assets/img/doc/SceneEdition_03_en.webp" alt="Voyager Story's Capture, Save, Download and Exit buttons" width="370" height="50" loading="lazy" />

**To save your changes**, click the "**Save**" button at the top right.

#### Create a thumbnail picture

To **create a thumbnail** of your 3D scene, click "**Capture**", at the top right, next to "**Save**". A frame appears on the 3D view: it outlines the thumbnail.

<img class="shot" src="/assets/img/doc/SceneEdition_04_en.webp" alt="Voyager Story's Capture task, with the thumbnail frame on the 3D view" width="1440" height="900" loading="lazy" />

The capture options show at the bottom left of your screen. In "**Thumbnail Images**", click the "**Take Screenshot**" button so that the editor takes a "photo" of the scene in its current state. The "**Preview**" then updates. Do not hesitate to orient your object differently and move it if necessary: you can repeat the capture as many times as necessary.

<img class="shot-small" src="/assets/img/doc/SceneEdition_05_en.webp" alt="Capture panel: Take Screenshot, Save and the thumbnail preview" width="318" height="573" loading="lazy" />

Once you are satisfied with the image, save it by clicking the "**Save**" button next to "**Take Screenshot**".

**Be careful: the "Save" button of the top bar saves the scene, not the thumbnail. Remember to save the thumbnail in the capture panel, or you risk losing it.**

#### Center your model automatically

When importing your 3D model, the model location may not be correct. If you notice that your model is off-center in the scene, or that its center of rotation does not seem correct, you can correct its location with the "**Pose**" tool: select the model in the "**Navigator**", then click the "**Pose**" button at the top of its "**Settings**".

<img class="shot" src="/assets/img/doc/SceneEdition_07_en.webp" alt="Voyager Story's Pose tool: the 3D view split into four views with the grid" width="1440" height="900" loading="lazy" />

The 3D view is then divided into 4 planes, showing a 3/4 view, a top view, a side view, and a front view of your scene.

You will also notice the appearance of a virtual grid. This grid only serves as a guide to reposition your model, so it will not appear on your final scene.

The center of this grid corresponds to the center of rotation of the scene. We therefore advise you to reposition your object so that its center of rotation is placed in the center of this grid.

<img class="shot-small" src="/assets/img/doc/SceneEdition_08_en.webp" alt="Pose panel: Reset, Rotate, Move, Center, Zoom Extents, units, position and rotation" width="318" height="276" loading="lazy" />

To recenter your model easily, click the "**Center**" button of the "**Pose**" panel. "**Rotate**" and "**Move**" adjust the model with the mouse in the 3D view, and "**Reset**" undoes those changes.

Auto-recentering may not be enough to resolve placement issues. To reposition your model manually, change the "**Position**" and "**Rotation**" values.

#### Import files into the scene

The "**Import**" button, at the top of the "**Navigator**", opens the "**Import File**" window. Add your files with "**Add files**", or drop them anywhere in the page.

<img class="shot-small" src="/assets/img/doc/SceneEdition_09_en.webp" alt="Voyager Story's &quot;Import File&quot; window: files, new model, qualities and optimization" width="472" height="438" loading="lazy" />

For a 3D model (.glb, .gltf, or .obj with its materials):

* "**New model**" adds it to the scene, under the given name; "**Existing model**" replaces the files of a model already in the scene;
* "**Qualities**" sets the levels of detail this file will provide, from "Thumb" to "Highest", plus "AR" for [augmented reality](../advancedUses/augmented_reality.html). A quality the model already has is replaced;
* "**Optimize**", ticked by default, compresses the model so that it loads faster. Unticked, the highest quality keeps the original file.

Then click "**Import Model**".

An image can be used as an environment map, an overlay map or an image plane. Other files (articles, audio, captions…) are added to the scene's files as they are.

## Sharing Your eCorpus Scene Easily

Once your scene has been created and configured to your liking, you can share it. Several options are available:

#### Sharing the Viewer Link

The first solution is also the simplest: go to the viewer of your eCorpus scene (the **"View"** button) and copy the link, to share it afterwards on social media posts (such as LinkedIn).

**Careful: for the scene to be visible to unidentified members of the public, set "Public access" to "read" in the scene "Settings".**

#### Displaying the Scene on a Web Page

This solution allows an eCorpus scene to be displayed on a web page. Every eCorpus scene has a **Share** icon, located on the left of the Explorer, which allows you to copy an "Iframe" code.
[You will find the list of Explorer icons here](#to-explore-your-scene)

Simply copy this code and paste it into your page's code, at the desired location.

**Careful: for the scene to be visible to unidentified members of the public, set "Public access" to "read" in the scene "Settings".**

#### Sharing the Scene with Your Colleagues with Administration Rights

If they have an account on your eCorpus database, it is perfectly possible to share your scene with your colleagues for read-only access. You simply need to change the **access rights** of your scene by adding the username of the person concerned, as [shown in this section](#manage-scene-permissions).

The scene will then appear in that user's list.


## Learn More
If you want to learn more about eCorpus features, you can visit this guide: <a href="annotation">Create Annotations</a>.


* [Return to top page](#getting-started-with-ecorpus)