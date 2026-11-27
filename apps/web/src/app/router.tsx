import { createHashRouter } from "react-router";
import { CompanionApp } from "../features/CompanionApp";

// Hash routes, because the packaged .ehpk serves files without a server to rewrite paths.
// "/" is the companion the Even app opens; the landing page lives on its own route.
export const router = createHashRouter([
  { path: "/", element: <CompanionApp /> },
  {
    path: "/about",
    lazy: async () => ({ Component: (await import("../features/landing/LandingPage")).LandingPage }),
  },
]);
