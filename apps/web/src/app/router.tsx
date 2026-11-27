import { createBrowserRouter } from "react-router";
import { LandingPage } from "../features/landing/LandingPage";

// Landing sells to a stranger; /app is the product. The app loads on demand so the landing stays light.
export const router = createBrowserRouter([
  { path: "/", element: <LandingPage /> },
  {
    path: "/app",
    lazy: async () => ({ Component: (await import("../features/dashboard/DashboardPage")).DashboardPage }),
  },
]);
