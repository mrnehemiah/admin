/* ZUNE Neon theme switcher. Shared by Marketplace and Admin. */
(function () {
  "use strict";
  var KEY = "zune-color-mode";
  var root = document.documentElement;
  var mode = "light";
  try { mode = localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch (_) {}
  function apply(next) {
    mode = next === "dark" ? "dark" : "light";
    root.setAttribute("data-zune-mode", mode);
    try { localStorage.setItem(KEY, mode); } catch (_) {}
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", mode === "dark" ? "#0B1222" : "#F5F7FC");
    var button = document.getElementById("zune-neon-theme-toggle");
    if (button) {
      button.textContent = mode === "dark" ? "☀" : "☾";
      button.setAttribute("aria-label", mode === "dark" ? "Washa Light Neon" : "Washa Dark Neon");
      button.setAttribute("title", mode === "dark" ? "Light Neon" : "Dark Neon");
      button.setAttribute("aria-pressed", mode === "dark" ? "true" : "false");
    }
  }
  function mount() {
    if (!document.body || document.getElementById("zune-neon-theme-toggle")) return;
    var button = document.createElement("button");
    button.id = "zune-neon-theme-toggle";
    button.type = "button";
    button.textContent = mode === "dark" ? "☀" : "☾";
    button.setAttribute("aria-label", mode === "dark" ? "Washa Light Neon" : "Washa Dark Neon");
    button.setAttribute("title", mode === "dark" ? "Light Neon" : "Dark Neon");
    button.setAttribute("aria-pressed", mode === "dark" ? "true" : "false");
    button.addEventListener("click", function () { apply(mode === "dark" ? "light" : "dark"); });
    document.body.appendChild(button);
  }
  apply(mode);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else mount();
})();
