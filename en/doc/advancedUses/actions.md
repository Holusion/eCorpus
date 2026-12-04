---
title: Creating actions
description: Play animations, sounds or state changes on a click, on load or during a tour
rank: 9
---

# Creating actions

An **action** makes something happen in the scene when an event occurs: play a model's animation when it's clicked, start an audio track when an annotation opens, show an annotation at a guided tour step…

Actions are created in Voyager Story's {% include sv_button.html name="Action" icon="tape" %} task, and belong to a **model**: each model of the scene has its own list of actions.

### Summary

* [Creating an action](#creating-an-action)
* [The trigger](#the-trigger)
* [The action type](#the-action-type)
    * [Playing an animation](#playing-an-animation)
    * [Playing a sound](#playing-a-sound)
    * [Showing or hiding an annotation](#showing-or-hiding-an-annotation)
    * [Changing the scene's state](#changing-the-scenes-state)
    * [Enabling or disabling another action](#enabling-or-disabling-another-action)
* [Good to know](#good-to-know)

## Creating an action

1. Open the scene in edit mode, then select a **model** in the "**Navigator**". As long as no model is selected, the task shows "Please select a model node to edit its actions."
2. Click the "**Action**" task in the top bar.
3. Click "**Create**". An action named "Action0" shows in the list, with its type and trigger ("PlayAnimation/OnClick" by default).

<img class="shot" src="/assets/img/doc/Actions_01_en.webp" alt="Voyager Story's Action task: an action that plays the model's animation on click" width="1440" height="900" loading="lazy" />

Select an action in the list to show its settings, below it:

<img class="shot-small" src="/assets/img/doc/Actions_02_en.webp" alt="An action's settings: Name, Trigger, Type, Style, Speed, Animation, ClampOnEnd and Enabled" width="318" height="573" loading="lazy" />

* **Name**: the action's name, shown in the list;
* **Trigger**: the event that triggers the action (see below);
* **Type**: what the action does (see below). The settings that follow depend on the type;
* **Enabled**: a disabled action doesn't trigger. Other actions can enable or disable it.

The "**Delete**" button deletes the selected action. Like the rest of the scene, click "**Save**" to keep your actions.

## The trigger

| Trigger | The action runs… | Related settings |
|---|---|---|
| **OnClick** | when the visitor clicks the model | |
| **OnLoad** | when the scene loads | |
| **OnAnnotation** | when the visitor opens an annotation | **AnnotationT**: the annotation |
| **OnTourStep** | when a guided tour reaches a step | **Tour** and **TourStep**: the tour and the step |
| **OnActionEnd** | when another action ends | **Action**: the action it follows |
| **OnActionBegin** | when another action begins | **Action**: the action it goes with |

*OnActionEnd* and *OnActionBegin* chain actions: for example, a second animation that starts when the first one ends.

## The action type

### Playing an animation

**PlayAnimation** plays an animation stored in the model's file. Animations are made in 3D software (Blender, for example) and exported with the model as .glb: see [Preparing your 3D model](models/model.html).

* **Animation**: the animation to play, among the model's;
* **Style**: *Single* plays it once, *PingPong* plays it forward then backward, *Loop* repeats it;
* **Speed**: the playback speed (1 = normal speed);
* **ClampOnEnd** (*Single* style only): leaves the model as it is at the end of the animation, instead of going back to its starting position.

A looping animation that is already playing isn't restarted by a new trigger.

### Playing a sound

**PlayAudio** plays one of the scene's audio elements (see [Adding audio](../tutorials/audio.html)).

* **Audio**: the audio element to play;
* **SyncWith**: an animation to keep the sound in sync with.

Browsers block sounds that start without an action from the visitor: a sound isn't played by the *OnLoad* trigger. Story also warns that a sound triggered by *OnLoad* or *OnTourStep* is an accessibility problem.

### Showing or hiding an annotation

**ShowAnnotation**, **HideAnnotation** and **ToggleAnnotation** show, hide or toggle the annotations chosen in the **Annotation** setting.

### Changing the scene's state

**StateChange** applies a *state*: a set of changes to the scene's settings (a model's visibility, material, position…), played as a transition.

<img class="shot" src="/assets/img/doc/Actions_03_en.webp" alt="A StateChange action: the states panel opens below the 3D view" width="1440" height="900" loading="lazy" />

When the *StateChange* type is chosen, the states panel opens below the 3D view:

* "**Record**" starts recording: make your changes to the scene, then click "**Record**" again; the differences become a new state;
* "**View**" applies the selected state, to check it;
* "**Default State**" brings the scene back to its original state;
* "**Delete**" deletes the selected state.

Then pick the state to apply in the action's **State** setting.

For changes tied to the steps of a guided tour, Story recommends using the tour's own steps instead (see [Animated guided tours](animatedtours.html)): a *StateChange* triggered by *OnTourStep* can have unexpected effects.

### Enabling or disabling another action

**EnableAction** and **DisableAction** enable or disable the action chosen in the **ActionTarget** setting. For example, an animation can disable clicks on the model while it plays, and another action, triggered by *OnActionEnd*, enable them again at the end.

## Good to know

* Clicking an annotation doesn't trigger the *OnClick* actions of the model it sits on, and the measure tool suspends them while it's on.
* During a guided tour, the *OnClick* and *OnAnnotation* triggers are ignored: the tour drives the scene. When the tour moves to the next step, running animations jump to their end.
* If the annotation of an *OnAnnotation* trigger has a saved view, the action waits for the camera to finish moving.
* The Action task's interface isn't translated: its labels stay in English.
