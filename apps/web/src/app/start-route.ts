// A visitor opening the bare site in a browser lands on the landing page. The Even app (which
// injects flutter_inappwebview) and any link with a route or ?sample open the companion as before.
// Imported first in main.tsx so the hash is set before the router reads it.
if (window.location.hash === "" && window.location.search === "" && !("flutter_inappwebview" in window)) {
  window.location.replace("#/about");
}

// The landing page is dark; paint the page dark before its chunk loads so it never flashes light.
const markSite = () => {
  document.documentElement.toggleAttribute("data-site", window.location.hash.startsWith("#/about"));
};
markSite();
window.addEventListener("hashchange", markSite);
