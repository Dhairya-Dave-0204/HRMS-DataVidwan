import { useEffect, useRef, useState } from "react";
import { AuthContext } from "@/core/auth/useAuth";

import PageLoadingFallback from "@/shared/components/PageLoadingFallback/PageLoadingFallback";
import { connectAuth } from "@/core/services/apiClient";
import * as authService from "@/core/auth/authService";

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [startup, setStartup] = useState("loading");
  const sessionRef = useRef(null);
  const pending = useRef(null);

  useEffect(() => {
    let active = true;

    function clear() {
      sessionRef.current = null;
      setSession(null);
    }

    async function loadSession(previous) {
      try {
        const { accessToken } = await authService.refresh();
        if (!accessToken) throw new Error("Missing access token.");

        const { user } = await authService.getMe(accessToken);
        if (!user?.id || !user.employee?.id)
          throw new Error("Missing profile.");
        if (sessionRef.current !== previous)
          throw new Error("Session changed.");
        if (previous && user.id !== previous.user.id) {
          clear();
          throw new Error("Account changed.");
        }

        sessionRef.current = { user, accessToken };
        setSession(sessionRef.current);
      } catch (error) {
        if (
          sessionRef.current === previous &&
          [401, 403].includes(error.response?.status)
        ) {
          clear();
        }
        throw error;
      }
    }

    // Share one rotation across StrictMode startup and concurrent expired requests.
    function renew() {
      pending.current ??= loadSession(sessionRef.current).finally(() => {
        pending.current = null;
      });
      return pending.current;
    }

    const disconnect = connectAuth({
      getSession: () => sessionRef.current,
      renew,
      clear,
    });
    renew().then(
      () => {
        if (active) setStartup("ready");
      },
      (error) => {
        const rejected = [401, 403].includes(error.response?.status);
        if (active) setStartup(rejected ? "ready" : "failed");
      },
    );

    return () => {
      active = false;
      disconnect();
    };
  }, []);

  async function login(credentials) {
    setIsLoading(true);
    try {
      const { user, accessToken } = await authService.login(credentials);
      if (!user?.id || !user.employee?.id || !accessToken) {
        throw new Error("Invalid login response.");
      }
      sessionRef.current = { user, accessToken };
      setSession(sessionRef.current);
      return user;
    } finally {
      setIsLoading(false);
    }
  }

  if (startup === "loading") return <PageLoadingFallback />;
  if (startup === "failed") {
    return (
      <main className="grid min-h-screen place-content-center gap-4 bg-background">
        <p role="alert">Unable to check your session. Please try again.</p>
        <button
          className="text-primary"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </main>
    );
  }

  const value = {
    user: session?.user ?? null,
    accessToken: session?.accessToken ?? null,
    isAuthenticated: Boolean(session),
    isLoading,
    login,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
