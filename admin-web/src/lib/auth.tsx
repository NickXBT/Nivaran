import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, registerTokenRefresher } from "./api";

const TOKEN_STORAGE_KEY = "nivaran_officer_token";

function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  const parts = token.split(".");
  if (parts.length !== 3) return true;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== "number") return true;
    return Date.now() >= (payload.exp - 60) * 1000;
  } catch {
    return true;
  }
}

interface AuthState {
  token: string | null;
  officerName: string;
  loading: boolean;
  error: string | null;
  reauth: (name?: string) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    const stored = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (stored && !isTokenExpired(stored)) {
      return stored;
    }
    if (stored) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    return null;
  });
  const [officerName, setOfficerName] = useState<string>("District Duty Officer");
  const [loading, setLoading] = useState<boolean>(!token);
  const [error, setError] = useState<string | null>(null);
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);

  const refreshToken = useCallback(async (name = "District Duty Officer"): Promise<string | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const run = (async () => {
      setLoading(true);
      setError(null);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      try {
        const res = await api.getOfficerToken(name);
        localStorage.setItem(TOKEN_STORAGE_KEY, res.access_token);
        setToken(res.access_token);
        setOfficerName(res.display_name);
        return res.access_token;
      } catch (err) {
        setToken(null);
        setError(err instanceof Error ? err.message : "Failed to connect to backend");
        return null;
      } finally {
        setLoading(false);
        refreshInFlightRef.current = null;
      }
    })();
    refreshInFlightRef.current = run;
    return run;
  }, []);

  const reauth = useCallback(
    async (name = "District Duty Officer") => {
      await refreshToken(name);
    },
    [refreshToken]
  );

  useEffect(() => {
    registerTokenRefresher(() => refreshToken());
    return () => registerTokenRefresher(null);
  }, [refreshToken]);

  useEffect(() => {
    if (!token && !error) {
      void reauth();
    }
  }, [token, error, reauth]);

  return (
    <AuthContext.Provider value={{ token, officerName, loading, error, reauth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
