import assert from 'node:assert/strict'
import knex from 'knex'
import client from './index.js'

const db = knex({ client, connection: { filename: ':memory:' } })

await db.schema.createTable('users', table => {
  table.increments('id', { primaryKey: true })
  table.string('name')
  table.integer('age')
})

const [id] = await db('users').insert({ name: 'whr001', age: 35 })
assert.equal(id, 1)

await db('users').insert([
  { name: 'a', age: 20 },
  { name: 'b', age: 30 },
])
assert.deepEqual(
  (await db('users').select('name').orderBy('id')).map(row => row.name),
  ['whr001', 'a', 'b'],
)

assert.equal(await db('users').where('name', 'a').update({ age: 21 }), 1)
assert.equal(await db('users').where('name', 'b').del(), 1)

await db.transaction(async trx => {
  await trx('users').insert({ name: 'tx', age: 1 })
})
assert.equal(
  await db('users')
    .count('* as n')
    .first()
    .then(row => row.n),
  3,
)

await db.raw('create table t (x int); insert into t values (1), (2);')
assert.equal(
  await db('t')
    .count('* as n')
    .first()
    .then(row => row.n),
  2,
)

console.log(await db('users').select().orderBy('id'))
await db.destroy()
console.log('ok')
