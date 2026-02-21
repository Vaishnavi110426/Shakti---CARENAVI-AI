import { createBrowserRouter } from "react-router";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { SymptomsPage } from "./pages/SymptomsPage";
import { ReportsPage } from "./pages/ReportsPage";
import { EmergencyPage } from "./pages/EmergencyPage";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: LoginPage,
  },
  {
    path: "/dashboard",
    Component: DashboardPage,
  },
  {
    path: "/symptoms",
    Component: SymptomsPage,
  },
  {
    path: "/reports",
    Component: ReportsPage,
  },
  {
    path: "/emergency",
    Component: EmergencyPage,
  },
]);
