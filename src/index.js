import db from './db/database.js'

// 每次运行先清空，避免重复运行把数据攒起来（想保留历史数据就删掉这一行）
await db.table('users').del()

await db.table('users').insert({ name: 'whr001', age: 35 })

const users = await db.table('users').select().orderBy('id')
console.log(users)

// knex 的连接池会保持事件循环，脚本跑完必须销毁，否则进程不退出
await db.destroy()
