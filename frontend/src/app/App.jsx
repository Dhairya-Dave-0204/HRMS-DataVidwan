import "@/app/App.css";

import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";

import AppRoutes from "@/app/routes/AppRoutes";
import GuestRoutes from "@/app/routes/GuestRoutes";
import ProtectedRoute from "@/app/routes/ProtectedRoute";

import ScrollToTop from "@/shared/components/ScrollToTop/ScrollToTop";
import PageLoadingFallback from "@/shared/components/PageLoadingFallback/PageLoadingFallback";

const NotFound = lazy(() => import("@/shared/page/NotFound/NotFound"));

function App() {
  return (
    <>
      <ScrollToTop />

      <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
          {GuestRoutes}

          <Route element={<ProtectedRoute />}>{AppRoutes}</Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default App;
