// Type declarations for knex-node-sqlite.
// The runtime implementation lives in index.js; typed as `any` on purpose
// so that it can be passed straight to knex({ client }) without conflicts.

declare const NodeSQLite: any

export default NodeSQLite
export { NodeSQLite }
