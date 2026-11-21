import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api.js";
import { ME_KEY } from "@/lib/auth.jsx";

/**
 * Grava o usuário no cache: a sidebar e o resto do app leem de ["me"] e mudam na hora.
 * Foto, nome e e-mail respondem 200 com o usuário completo (igual a GET /me/), sem novo GET.
 */
function syncMe(queryClient, me) {
  queryClient.setQueryData(ME_KEY, me);
  // Nome e foto aparecem nos cards e nas listas de responsáveis.
  queryClient.invalidateQueries({ queryKey: ["deals"] });
  queryClient.invalidateQueries({ queryKey: ["users"] });
  return me;
}

function useMeMutation(request) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (result) => syncMe(queryClient, result),
  });
}

/** PATCH /me/ */
export const useSaveName = () => useMeMutation(({ first_name, last_name }) => api("/me/", { method: "PATCH", body: { first_name, last_name } }));

/** POST /me/avatar/ (multipart, campo `avatar`) */
export const useUploadAvatar = () =>
  useMeMutation((file) => {
    const body = new FormData();
    body.append("avatar", file, file.name);
    return api("/me/avatar/", { method: "POST", body });
  });

/** DELETE /me/avatar/ */
export const useRemoveAvatar = () => useMeMutation(() => api("/me/avatar/", { method: "DELETE" }));

/** POST /me/email/ (pede a senha atual) */
export const useChangeEmail = () => useMeMutation(({ email, current_password }) => api("/me/email/", { method: "POST", body: { email, current_password } }));

/** POST /me/password/ → 204; a sessão continua valendo, então não há o que sincronizar. */
export function useChangePassword() {
  return useMutation({
    mutationFn: ({ current_password, new_password }) => api("/me/password/", { method: "POST", body: { current_password, new_password } }),
  });
}
