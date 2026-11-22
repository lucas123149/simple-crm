// Formatos do contrato da API (docs/frontend-contract.md), só para o editor.
// Sem TypeScript: use `@type {import("@/lib/types.js").Deal}` nos pontos de uso.

/**
 * @typedef {Object} Roles
 * @property {boolean} seller
 * @property {boolean} supervisor
 * @property {boolean} configurator
 * @property {boolean} developer
 */

/**
 * @typedef {Object} Me
 * @property {number} id
 * @property {string} username
 * @property {string} first_name
 * @property {string} last_name
 * @property {string} name
 * @property {string} email
 * @property {string|null} avatar  URL em /media/...
 * @property {boolean} is_superuser
 * @property {Roles} roles
 * @property {boolean} tour_seen  salvo no perfil; o tour guiado em si é a fatia 7
 */

/**
 * @typedef {Object} Stage
 * @property {number} id
 * @property {number} pipeline
 * @property {string} name
 * @property {number} order
 * @property {string} color  hex, ex.: "#64748b"
 * @property {boolean} allows_won
 * @property {boolean} allows_lost
 */

/**
 * @typedef {"text"|"number"|"date"|"select"|"bool"} FormFieldType
 */

/**
 * @typedef {Object} FormField
 * @property {number} id
 * @property {number} pipeline
 * @property {string} key  gerada do rótulo, imutável
 * @property {string} label
 * @property {FormFieldType} type
 * @property {string[]} options  só para "select"
 * @property {boolean} required
 * @property {number} order
 */

/**
 * @typedef {Object} Pipeline
 * @property {number} id
 * @property {string} name
 * @property {string} created_at
 * @property {Stage[]} stages
 * @property {FormField[]} form_fields
 */

/**
 * @typedef {Object} Deal
 * @property {number} id
 * @property {string} title
 * @property {number} contact
 * @property {string} contact_name
 * @property {number} pipeline
 * @property {number} stage
 * @property {"open"|"won"|"lost"} status
 * @property {string|null} closed_at
 * @property {string} lost_reason
 * @property {string} source  nome da origem
 * @property {string} phone  E.164
 * @property {string} email
 * @property {string} value  decimal em string, ex.: "1500.00"
 * @property {string} recurring_value
 * @property {number} owner
 * @property {string} owner_name
 * @property {string|null} owner_avatar
 * @property {{id: number, code: string, name: string}|null} campaign
 * @property {boolean} duplicate_contact  outro contato com o mesmo telefone ou e-mail
 * @property {string[]} tags  nomes
 * @property {Record<string, unknown>} form_data
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * @typedef {Object} Activity
 * @property {number} id
 * @property {number} contact
 * @property {number} deal
 * @property {"note"|"stage_change"|"status_change"|"message_in"|"message_out"} kind
 * @property {string} text
 * @property {Record<string, unknown>} payload
 * @property {string} channel
 * @property {string} external_id
 * @property {number|null} author
 * @property {string} author_name
 * @property {string} created_at
 */

/**
 * @template T
 * @typedef {Object} Paginated
 * @property {number} count
 * @property {string|null} next
 * @property {string|null} previous
 * @property {T[]} results
 */

/**
 * Erros de validação (400): `{campo: [mensagem]}` ou `{detail: mensagem}`.
 * @typedef {Record<string, string[]|string>} ApiErrorData
 */

export {};
