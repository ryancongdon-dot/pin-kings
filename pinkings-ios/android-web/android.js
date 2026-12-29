// android.js — the Android app's side of the game. It is added to each page only
// when the Android app is built (scripts/build-www.mjs --android), so the web
// game and the iPhone app never load it.
//
// MainActivity.java calls three things here:
//   PinKingsAndroid.back()    the Back button or back swipe. Returns 'exit' when
//                             the app should step aside (only on the title screen).
//   PinKingsAndroid.pause()   the app left the screen: stop the sound.
//   PinKingsAndroid.resume()  the app is back: let the sound carry on.
(function () {
  'use strict';
  if (window.PinKingsAndroid) return;

  // ---------- sound ----------
  // The game makes its sound with Web Audio, which Android leaves playing when
  // the app is in the background. Remember every audio context the game opens
  // so it can be stopped and started with the app.
  var contexts = [], paused = false;
  ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
    var Real = window[name];
    if (!Real || Real.__pk) return;
    var Wrapped = function (opts) {
      var c = opts === undefined ? new Real() : new Real(opts);
      contexts.push(c);
      // a context first opened while the app is hidden must stay quiet too
      if (paused) { try { c.suspend(); } catch (e) { /* ignore */ } }
      return c;
    };
    Wrapped.prototype = Real.prototype;
    Wrapped.__pk = true;
    window[name] = Wrapped;
  });
  function pause() {
    paused = true;
    contexts.forEach(function (c) { if (c.state === 'running') { try { c.suspend(); } catch (e) { /* ignore */ } } });
  }
  function resume() {
    if (document.hidden) return;
    paused = false;
    contexts.forEach(function (c) { if (c.state === 'suspended') { try { c.resume(); } catch (e) { /* ignore */ } } });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });

  // ---------- Back ----------
  var shown = function (sel) { var n = document.querySelector(sel); return n && !n.classList.contains('hidden') ? n : null; };
  var key = function (k) { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); };
  function back() {
    // a page change is fading in or out: nothing to go back from yet
    if (document.querySelector('.px-fade.on')) return 'wait';
    // a list of choices: cancel it
    if (document.querySelector('.px-choice')) { key('Escape'); return 'handled'; }
    // someone is talking: move the conversation on
    if (shown('.px-dlg')) { key('Enter'); return 'handled'; }
    // a window the game opened (menu, journal, shop, a yes/no question): close the top one
    if (document.querySelector('.px-modal:not([id])')) { key('Escape'); return 'handled'; }
    // the lanes: the door button leaves, asking first if a game is under way
    var quit = document.getElementById('btn-quit') || document.querySelector('.mini-quit');
    if (quit) { quit.click(); return 'handled'; }
    // the alley: the title screen is the way out of the app
    if (shown('#title')) return 'exit';
    // walking around the alley: open the menu (which has "Title screen")
    if (document.getElementById('btn-menu')) { key('Escape'); return 'handled'; }
    return 'exit';
  }

  // audio() is for the emulator test: the state of each audio context
  window.PinKingsAndroid = { back: back, pause: pause, resume: resume, audio: function () { return contexts.map(function (c) { return c.state; }); } };
})();
