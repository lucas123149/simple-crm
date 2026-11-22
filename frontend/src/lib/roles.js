// Escopo de negócios (contrato, "Escopo"): só o vendedor puro vê e atribui apenas o que é dele.

/** Supervisor, configurador ou desenvolvedor veem tudo e escolhem qualquer responsável. */
export const seesAllDeals = (me) => !!me?.roles && !!(me.roles.supervisor || me.roles.configurator || me.roles.developer);

/** Vendedor puro: o responsável fica travado nele mesmo. */
export const ownerLocked = (me) => !!me && !seesAllDeals(me);