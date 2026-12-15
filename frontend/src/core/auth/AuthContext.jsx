import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "@/core/auth/useAuth";

const AUTH_STORAGE_KEY = "hrms_demo_auth_session";
const DEMO_PASSWORD_STORAGE_KEY = "hrms_demo_password_override";
const DEMO_AVATAR_STORAGE_KEY = "hrms_demo_avatar";
const THEME_STORAGE_KEY = "hrms_theme_preference";

const isDemoEnabled = import.meta.env.VITE_ENABLE_DEMO_AUTH !== "false";

const DEFAULT_DEMO_CREDENTIALS = {
  email: import.meta.env.VITE_DEMO_EMAIL || "demo@datavidwan.com",
  password: import.meta.env.VITE_DEMO_PASSWORD || "Demo@123",
};

const DEMO_USER = {
  id: "demo-employee-001",
  employeeId: "DV-EMP-001",
  name: "Demo Employee",
  email: DEFAULT_DEMO_CREDENTIALS.email,
  role: "Employee",
  avatar: "",
  isDemo: true,
};

function getActiveDemoPassword() {
  try {
    return (
      localStorage.getItem(DEMO_PASSWORD_STORAGE_KEY) ||
      DEFAULT_DEMO_CREDENTIALS.password
    );
  } catch {
    return DEFAULT_DEMO_CREDENTIALS.password;
  }
}

function readStoredAvatar() {
  try {
    return localStorage.getItem(DEMO_AVATAR_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function readStoredUser() {
  if (!isDemoEnabled) {
    return null;
  }

  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.email === "string") {
      // Role and Employee ID remain locked to system values
      return {
        ...DEMO_USER,
        ...parsed,
        avatar: readStoredAvatar() || parsed.avatar || "",
        employeeId: DEMO_USER.employeeId,
        role: DEMO_USER.role,
      };
    }
  } catch {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }

  return null;
}

function readStoredTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/**
 * Provides frontend-only demo authentication, profile preferences, and theme
 * state for previewing and analyzing the application.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStoredUser());
  const [theme, setThemeState] = useState(() => readStoredTheme());
  const [activeDemoPassword, setActiveDemoPassword] = useState(() =>
    getActiveDemoPassword(),
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    setThemeState(nextTheme === "dark" ? "dark" : "light");
  }, []);

  const login = useCallback(
    ({ email, password }) => {
      if (!isDemoEnabled) {
        throw new Error("Demo login is disabled in this environment.");
      }

      const normalizedEmail = email.trim().toLowerCase();
      const expectedEmail = DEFAULT_DEMO_CREDENTIALS.email.trim().toLowerCase();

      if (normalizedEmail !== expectedEmail || password !== activeDemoPassword) {
        throw new Error("Invalid demo email or password.");
      }

      const sessionUser = {
        ...DEMO_USER,
        avatar: readStoredAvatar(),
        email: DEFAULT_DEMO_CREDENTIALS.email,
      };
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
      setUser(sessionUser);
      return sessionUser;
    },
    [activeDemoPassword],
  );

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setUser(null);
  }, []);

  const updateAvatar = useCallback((avatarDataUrl) => {
    const nextAvatar = avatarDataUrl || "";
    if (nextAvatar) {
      localStorage.setItem(DEMO_AVATAR_STORAGE_KEY, nextAvatar);
    } else {
      localStorage.removeItem(DEMO_AVATAR_STORAGE_KEY);
    }

    setUser((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        avatar: nextAvatar,
        employeeId: DEMO_USER.employeeId,
        role: DEMO_USER.role,
      };
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const changePassword = useCallback(
    ({ currentPassword, newPassword }) => {
      if (currentPassword !== activeDemoPassword) {
        throw new Error("Current password is incorrect.");
      }
      if (!newPassword || newPassword.length < 6) {
        throw new Error("New password must be at least 6 characters.");
      }
      if (newPassword === currentPassword) {
        throw new Error("New password must be different from current password.");
      }

      localStorage.setItem(DEMO_PASSWORD_STORAGE_KEY, newPassword);
      setActiveDemoPassword(newPassword);
    },
    [activeDemoPassword],
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading: false,
      isDemoEnabled,
      demoCredentials: isDemoEnabled
        ? {
          email: DEFAULT_DEMO_CREDENTIALS.email,
          password: activeDemoPassword,
        }
        : null,
      theme,
      setTheme,
      login,
      logout,
      updateAvatar,
      changePassword,
    }),
    [user, activeDemoPassword, theme, setTheme, login, logout, updateAvatar, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
