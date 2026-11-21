import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { ensureCsrf, getMe, login, logout, setUnauthorizedHandler } from "@/lib/api.js";

export const ME_KEY = ["me"];
const AuthContext = createContext(null);

/** Carrega a sessão (`/me/`); `null` = deslogado. 401/403 aqui só significam "sem sessão". */
async function loadMe() {
  await ensureCsrf();
  try {
    return await getMe();
  } catch (error) {
    if (error.status === 401 || error.status === 403) return null;
    throw error;
  }
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const meQuery = useQuery({ queryKey: ME_KEY, queryFn: loadMe, staleTime: Infinity, retry: 1 });

  const endSession = useCallback(() => {
    // Não usar clear(): ele troca o objeto da query "me" e, por um render, a tela ainda vê a sessão antiga
    // (o /login redirecionava de volta ao /funil e ficava no esqueleto).
    queryClient.setQueryData(ME_KEY, null);
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
  }, [queryClient]);

  // Qualquer 401 da API derruba a sessão local e o roteador leva ao login.
  useEffect(() => {
    setUnauthorizedHandler(endSession);
    return () => setUnauthorizedHandler(() => {});
  }, [endSession]);

  const signIn = useCallback(
    async (username, password) => {
      const me = await login(username, password);
      queryClient.setQueryData(ME_KEY, me);
      return me;
    },
    [queryClient],
  );

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      endSession();
    }
  }, [endSession]);

  const value = useMemo(() => {
    const me = meQuery.data ?? null;
    const status = meQuery.isPending ? "loading" : meQuery.isError ? "error" : me ? "authed" : "anon";
    return { me, status, retry: meQuery.refetch, signIn, signOut };
  }, [meQuery.data, meQuery.isPending, meQuery.isError, meQuery.refetch, signIn, signOut]);

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de <AuthProvider>.");
  return ctx;
}
