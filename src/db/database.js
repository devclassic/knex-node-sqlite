import knex from 'knex'
import sqlite from './knex_node_sqlite_dialect.js'

const db = knex({
  client: sqlite,
  connection: {
    filename: 'test.db',
  },
})

if (!(await db.schema.hasTable('users'))) {
  await db.schema.createTable('users', table => {
    table.increments('id', { primaryKey: true })
    table.string('name')
    table.integer('age')
  })
}

export default db
