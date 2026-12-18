/* The same place in another version of the site. Leaving by a [data-elsewhere] link: the keys of the
   entry in view (its data-spot, tools/build/build.py) are kept for the next page; arriving: the first
   entry there that shares one is brought into view. Behaviour only: each page draws its own links
   and its own mark (.spot-here). A page that places itself (metro/) carries
   html[data-spots="own"] in its markup (not set by its script: a module awaiting an import runs on
   past DOMContentLoaded), reads Elsewhere.take() and keeps html[data-spot-now] up to date. */
(function () {
  var KEY = 'elsewhere-spot';
  var root = document.documentElement;

  /** The keys of the entry in view: the page's own, the castle's room, or the last entry above 40 %. */
  function current() {
    if (root.dataset.spotNow) return root.dataset.spotNow;
    if (location.hash.length > 1) {
      var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      var at = t && (t.closest('[data-spot]') || t.querySelector('[data-spot]'));
      if (at) return at.dataset.spot;
    }
    var line = innerHeight * 0.4, best = null, top = -Infinity;
    document.querySelectorAll('[data-spot]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (!r.height || r.top > line || r.top < top) return;
      top = r.top; best = el;
    });
    return best ? best.dataset.spot : '';
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-elsewhere]');
    if (!a) return;
    try { sessionStorage.setItem(KEY, current()); } catch { /* (no storage: the page's top) */ }
  }, true);

  var pending = '';
  try { pending = sessionStorage.getItem(KEY) || ''; sessionStorage.removeItem(KEY); } catch { /* */ }

  /** The first entry here sharing a key, by the order of the keys (an entry's own key first). */
  function find(keys) {
    var ks = keys.split(' ').filter(Boolean);
    for (var i = 0; i < ks.length; i++) {
      var hit = document.querySelector('[data-spot~="' + ks[i].replace(/"/g, '') + '"]');
      if (hit) return hit;
    }
    return null;
  }

  window.Elsewhere = {
    /** For a page that places itself: the keys it was asked for ('' if none), once. */
    take: function () { var k = pending; pending = ''; return k; },
  };

  function arrive() {
    if (!pending || root.dataset.spots === 'own') return;
    var el = find(pending); pending = '';
    if (!el) return;
    if (root.dataset.spots === 'rooms') { // (the castle: its rooms open by their hash)
      var target = el.id ? el : el.closest('section[id]');
      if (target && location.hash !== '#' + target.id) location.hash = target.id;
      return;
    }
    el.scrollIntoView({ block: 'start' });
    el.classList.add('spot-here');
    setTimeout(function () { el.classList.remove('spot-here'); }, 2400);
  }
  // after the page's own deferred scripts (they run in 'interactive', before DOMContentLoaded), so a page
  // that places itself has said so first; 'load' too, for a script added once that has passed
  if (document.readyState === 'complete') arrive();
  else { document.addEventListener('DOMContentLoaded', arrive); addEventListener('load', arrive); }
}());
