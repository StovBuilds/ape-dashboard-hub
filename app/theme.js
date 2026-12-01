// Runs in <head> before first paint. Light by default; dark only when the person chose it.
(function () {
  var m = 'light';
  try { if (localStorage.getItem('hub-dash-mode') === 'dark') m = 'dark'; } catch (e) {}
  document.documentElement.dataset.mode = m;
})();
