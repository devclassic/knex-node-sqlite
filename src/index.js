import db from './db/database.js'

await db.table('users').insert({ name: 'whr001', age: 35 })

const users = await db.table('users').select().orderBy('id')
console.log(users)

await db.destroy()
