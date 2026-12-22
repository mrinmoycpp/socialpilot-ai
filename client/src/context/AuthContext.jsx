import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../api/authApi.js";
import { TOKEN_STORAGE_KEY } from "../api/axiosClient.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
  }, []);

  const loadSession = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setIsLoading(false);
      return;
    }
    try {
      const data = await authApi.getMe();
      setUser(data.user);
      setWorkspaces(data.workspaces || []);
      setActiveWorkspaceId((prev) => prev || data.workspaces?.[0]?.id || null);
    } catch {
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    const onUnauthorized = () => clearSession();
    window.addEventListener("socialpilot:unauthorized", onUnauthorized);
    return () => window.removeEventListener("socialpilot:unauthorized", onUnauthorized);
  }, [clearSession]);

  const login = async (credentials) => {
    const data = await authApi.login(credentials);
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setUser(data.user);
    setWorkspaces(data.workspaces || []);
    setActiveWorkspaceId(data.workspaces?.[0]?.id || null);
    return data;
  };

  const register = async (payload) => {
    const data = await authApi.register(payload);
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setUser(data.user);
    const list = data.defaultWorkspace ? [data.defaultWorkspace] : [];
    setWorkspaces(list);
    setActiveWorkspaceId(data.defaultWorkspace?.id || null);
    return data;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if backend request fails
    } finally {
      clearSession();
    }
  };

  const activeWorkspace = workspaces.find((ws) => ws.id === activeWorkspaceId) || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        setActiveWorkspaceId,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
