import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";

import "@/app/index.css";
import { AuthProvider } from "@/core/auth/AuthContext";
import App from "@/app/App";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>

      <Toaster
        position="top-center"
        reverseOrder={false}
        gutter={10}
        toastOptions={{
          duration: 4000,
          style: {
            background: "var(--color-surface)",
            color: "var(--color-text-primary)",
            border: "1px solid var(--color-border)",
            borderRadius: "12px",
            padding: "14px 18px",
            fontSize: "14px",
            fontWeight: 500,
          },
          success: {
            style: {
              borderLeft: "4px solid #16A34A",
            },
          },
          error: {
            style: {
              borderLeft: "4px solid #DC2626",
            },
          },
        }}
      />
    </BrowserRouter>
  </StrictMode>,
);
