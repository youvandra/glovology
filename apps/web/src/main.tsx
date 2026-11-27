import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Providers } from "./app/providers";
import "./lib/env";
import { installMotionFailsafe } from "./lib/motion";
import "./styles/app.css";

installMotionFailsafe();

// A visitor opening the bare site in a browser lands on the landing page. The Even app (which
// injects flutter_inappwebview) and any link with a route or ?sample open the companion as before.
if (window.location.hash === "" && window.location.search === "" && !("flutter_inappwebview" in window)) {
  window.location.replace("#/about");
}

const root = document.getElementById("root");
if (!root) throw new Error("index.html is missing #root");

createRoot(root).render(
  <StrictMode>
    <Providers />
  </StrictMode>,
);
