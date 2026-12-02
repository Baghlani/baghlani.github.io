// The villages of the home page: the six worlds whose live scene takes the whole screen (a dive or a visit, see
// js/registry.js). Each one is a small module that says how the home page tastes that world; the shell
// (js/home.js) owns the layout, the opening Frame, the captions, the fork and the scene's lifetime, so every
// village moves the same way.
//
// A village module (js/villages/<id>.js) default-exports:
//   id        the world id (js/registry.js)
//   strings   { en, ru, fa } bundle, registered as v.<id>.* . The shell reads:
//               b<n>.t, b<n>.b    caption title / body of beat n (1-based)
//               b<n>.try          optional: what the visitor can do in that beat (b<n>.try.fine for a mouse)
//               fork              one line above the "Enter <world>" button
//   beats     number of captioned beats (2 or 3). The fork is added by the shell after them.
//             (The sheet's still is captured from the scene's first frame: tools/village-poster.mjs.)
//   pace      optional: viewports of scroll per beat (default 0.58) when the beats need more room; or a list,
//             one entry per beat plus one for the fork, when one beat needs more than the others
//   snap      optional: soft snap points (js/fx/snap.js 'step'), one list of 0..1 positions per beat plus the fork. Put a
//             point where a sub-step is fully shown (each role, each price state, the end of a ticking chain) and give
//             that beat enough `pace` (about 0.3 viewport per step) so a flick lands on the next step, never past it.
//             A beat without a list gets one point at 0.2 (the first beat's is the shell's own).
//   scene     [from, to]: progress of the 3D scene at the start / end of the visit (default [0, 0.9])
//   shade     false when the scene already dims itself behind the captions
//   dive      optional, only read for a dive (tier 'dive' in js/registry.js). The shell flies the camera: from far
//             outside (approach, before the first caption) to the scene's own framing, a slow drift through the
//             beats, then back out after the fork (exit). With a perspective camera this needs nothing from the scene:
//             the shell's rig (diveRig in js/home.js) moves the camera around the scene's look-at point (ctl.target
//             when the scene exposes it, else the origin) for each frame and puts it back. The block tunes it; every
//             key is optional, defaults in DIVE_RIG: { back, lift, spin, fov, drop, drift, driftSpin,
//             out: { back, lift, spin, fov, drop } } (pose at the start of the approach / at the end of the exit).
//             A scene that is not a 3D camera flies itself instead: give its ctl a setDive(far, out, drift) (all
//             0..1; far 1 = still outside, out 1 = flown out, drift = through the beats), e.g. by wrapping the
//             factory in stage(c) as js/villages/irangate.js does; the rig then leaves it alone.
//   stage(c)  optional async () => ({ factory, opts }): a gl stage factory (js/gl.js). Default: the world's
//             own entrance scene (worlds/<id>/world.js -> entrance.stage / entrance.stageOpts).
//   build(c)  optional. Called once per render (again after a language change). Add the village's own DOM
//             (into c.custom, a full-screen layer under the captions, or into a caption: c.beats[k]) and
//             return a controller: { progress(visit, beat, local, open), show(), hide(), destroy(), dive(inP, outP) }
//               dive   optional, dives only: approach 0..1 (1 = arrived) and exit 0..1 (1 = flown out), called when they change
//               visit  0..1 across the beats and the fork        beat   index of the current beat (beats = the fork)
//               local  0..1 inside that beat                     open   0..1 how far into the visit (1 well inside)
//             State rule (v13): everything a village shows must follow from the LATEST progress() / dive() call
//             alone, so that a jump (End / Home, an anchor, a fling) lands in the same state as a slow scroll;
//             nothing may depend on having passed through the positions in between. hide() is called exactly once
//             when the sheet has gone (after its fade, or at once on a jump): put everything away immediately,
//             without closing animations (an open card, a pending timer, an arrival still on its way); the next
//             progress() after show() brings back what the scroll position asks for.
//             c = { id, world, root, custom, stageEl, beats, t(key, vars) (v.<id>.*), T (any key), num, digits,
//                   lang, rtl, reduced, isMobile, finePointer, wide(), media(file) (worlds/<id>/media),
//                   onStage(fn(ctl, handle)), invalidate(), toast }
//
// Rules: everything a visitor can do here must show something true about the product; facts only from
// strings/*.js and CONTENT-v5.md; per-frame work only in progress() (transform / opacity, no layout reads);
// the village's CSS lives in css/villages/<id>.css with its own class prefix.
import { register } from '../i18n.js';
import pfandbox from './pfandbox.js';
import bazdidban from './bazdidban.js';
import phonax from './phonax.js';
import irangate from './irangate.js';
import confidentech from './confidentech.js';
import cgnation from './cgnation.js';

export const VILLAGES = {};
for (const v of [pfandbox, bazdidban, phonax, irangate, confidentech, cgnation]) {
  VILLAGES[v.id] = v;
  if (v.strings) register(v.strings, `v.${v.id}`);
}
