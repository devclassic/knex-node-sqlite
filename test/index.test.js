import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import knex from 'knex'
import client, { NodeSQLite } from '../index.js'

const memory = (extra = {}) => knex({ client, connection: { filename: ':memory:', ...extra } })

async function withDb(fn, extra) {
  const db = memory(extra)
  try {
    await fn(db)
  } finally {
    await db.destroy()
  }
}

async function withUsers(fn) {
  await withDb(async db => {
    await db.schema.createTable('users', t => {
      t.increments('id', { primaryKey: true })
      t.string('name')
      t.integer('age')
    })
    await fn(db)
  })
}

const tmp = mkdtempSync(join(tmpdir(), 'knex-node-sqlite-'))
after(() => rmSync(tmp, { recursive: true, force: true }))

describe('导出', () => {
  it('默认导出与命名导出是同一个 client', () => {
    assert.equal(client, NodeSQLite)
    assert.equal(typeof client, 'function')
  })

  it('可以直接当作 client 传给 knex', async () => {
    const db = knex({ client: NodeSQLite, connection: ':memory:' })
    assert.equal((await db.raw('select 1 as a')).at(0).a, 1)
    await db.destroy()
  })
})

describe('CRUD', () => {
  it('insert 返回自增 id', () =>
    withUsers(async db => {
      assert.deepEqual(await db('users').insert({ name: 'a', age: 1 }), [1])
      assert.deepEqual(await db('users').insert({ name: 'b', age: 2 }), [2])
    }))

  it('批量 insert 只返回最后一个 id（sqlite 只暴露 lastInsertRowid）', () =>
    withUsers(async db => {
      assert.deepEqual(
        await db('users').insert([
          { name: 'a', age: 1 },
          { name: 'b', age: 2 },
        ]),
        [2],
      )
      assert.equal(
        await db('users')
          .count('* as n')
          .first()
          .then(r => r.n),
        2,
      )
    }))

  it('select 返回普通对象数组', () =>
    withUsers(async db => {
      await db('users').insert({ name: 'a', age: 1 })
      const rows = await db('users').select()
      assert.equal(rows.length, 1)
      assert.deepEqual(rows[0], { id: 1, name: 'a', age: 1 })
      assert.equal(Object.getPrototypeOf(rows[0]), Object.prototype)
    }))

  it('first / pluck / where / orderBy / limit / offset', () =>
    withUsers(async db => {
      await db('users').insert([
        { name: 'a', age: 3 },
        { name: 'b', age: 1 },
        { name: 'c', age: 2 },
      ])
      assert.deepEqual(await db('users').where('name', 'b').first(), { id: 2, name: 'b', age: 1 })
      assert.deepEqual(await db('users').orderBy('age').pluck('name'), ['b', 'c', 'a'])
      assert.deepEqual(await db('users').orderBy('id').limit(1).offset(1).pluck('name'), ['b'])
    }))

  it('update / del 返回改动行数', () =>
    withUsers(async db => {
      await db('users').insert([
        { name: 'a', age: 1 },
        { name: 'b', age: 1 },
      ])
      assert.equal(await db('users').where('age', 1).update({ age: 9 }), 2)
      assert.equal(await db('users').where('age', 9).del(), 2)
      assert.equal(
        await db('users')
          .count('* as n')
          .first()
          .then(r => r.n),
        0,
      )
    }))

  it('increment / decrement', () =>
    withUsers(async db => {
      await db('users').insert({ name: 'a', age: 10 })
      await db('users').increment('age', 5)
      assert.equal((await db('users').first()).age, 15)
      await db('users').decrement('age', 20)
      assert.equal((await db('users').first()).age, -5)
    }))

  it('聚合 / groupBy / having / distinct', () =>
    withUsers(async db => {
      await db('users').insert([
        { name: 'a', age: 1 },
        { name: 'a', age: 2 },
        { name: 'b', age: 3 },
      ])
      const agg = await db('users')
        .select('name')
        .count('* as n')
        .sum('age as total')
        .groupBy('name')
        .orderBy('name')
      assert.deepEqual(agg, [
        { name: 'a', n: 2, total: 3 },
        { name: 'b', n: 1, total: 3 },
      ])
      assert.deepEqual(
        await db('users').select('name').groupBy('name').having('name', '=', 'b').pluck('name'),
        ['b'],
      )
      assert.deepEqual(await db('users').distinct('name').orderBy('name').pluck('name'), ['a', 'b'])
    }))

  it('join / whereIn / whereNull / whereBetween', () =>
    withUsers(async db => {
      await db.schema.createTable('posts', t => {
        t.increments('id')
        t.integer('user_id')
        t.string('title')
      })
      await db('users').insert([
        { name: 'a', age: 1 },
        { name: 'b', age: 2 },
        { name: 'c', age: null },
      ])
      await db('posts').insert([
        { user_id: 1, title: 'x' },
        { user_id: 2, title: 'y' },
      ])

      const joined = await db('posts')
        .join('users', 'users.id', 'posts.user_id')
        .select('posts.title', 'users.name')
        .orderBy('posts.id')
      assert.deepEqual(joined, [
        { title: 'x', name: 'a' },
        { title: 'y', name: 'b' },
      ])

      assert.deepEqual(await db('users').whereIn('name', ['a', 'c']).orderBy('id').pluck('name'), [
        'a',
        'c',
      ])
      assert.deepEqual(await db('users').whereNull('age').pluck('name'), ['c'])
      assert.deepEqual(await db('users').whereBetween('age', [1, 1]).pluck('name'), ['a'])
    }))

  it('truncate', () =>
    withUsers(async db => {
      await db('users').insert([
        { name: 'a', age: 1 },
        { name: 'b', age: 2 },
      ])
      await db('users').truncate()
      assert.equal(
        await db('users')
          .count('* as n')
          .first()
          .then(r => r.n),
        0,
      )
    }))
})

describe('绑定值转换', () => {
  it('boolean → 0/1，undefined → null', () =>
    withDb(async db => {
      await db.schema.createTable('t', t => {
        t.increments('id')
        t.boolean('flag')
        t.string('note')
      })
      await db('t').insert({ flag: true, note: undefined })
      await db('t').insert({ flag: false, note: 'x' })
      assert.deepEqual(await db('t').orderBy('id').select(), [
        { id: 1, flag: 1, note: null },
        { id: 2, flag: 0, note: 'x' },
      ])
    }))

  it('Date → 毫秒时间戳', () =>
    withDb(async db => {
      await db.schema.createTable('t', t => {
        t.increments('id')
        t.bigInteger('at')
      })
      const now = new Date()
      await db('t').insert({ at: now })
      assert.equal((await db('t').first()).at, now.valueOf())
    }))

  it('BLOB 往返', () =>
    withDb(async db => {
      await db.schema.createTable('t', t => {
        t.increments('id')
        t.binary('data')
      })
      await db('t').insert({ data: Buffer.from('hello') })
      const row = await db('t').first()
      assert.equal(Buffer.from(row.data).toString(), 'hello')
    }))

  it('字符串含引号 / 分号 / emoji 不被误判', () =>
    withUsers(async db => {
      const name = `wei"; drop table users; --'🙂`
      await db('users').insert({ name, age: 1 })
      assert.equal((await db('users').first()).name, name)
    }))

  it('null 与 0 可区分', () =>
    withUsers(async db => {
      await db('users').insert([
        { name: 'a', age: null },
        { name: 'b', age: 0 },
      ])
      assert.deepEqual(await db('users').orderBy('id').pluck('age'), [null, 0])
    }))

  it('readBigInts: true 时大整数以 BigInt 返回', async () => {
    const db = memory({ readBigInts: true })
    await db.schema.createTable('t', t => {
      t.increments('id')
      t.bigInteger('big')
    })
    await db('t').insert({ big: 9007199254740993n })
    assert.equal((await db('t').first()).big, 9007199254740993n)
    await db.destroy()
  })

  it('plainRows: false 返回原生行对象', async () => {
    const db = memory({ plainRows: false })
    await db.schema.createTable('t', t => t.integer('x'))
    await db('t').insert({ x: 1 })
    const row = (await db('t').select())[0]
    assert.equal(Object.getPrototypeOf(row), null)
    assert.equal(row.x, 1)
    await db.destroy()
  })
})

describe('returning / upsert', () => {
  it('insert returning', () =>
    withUsers(async db => {
      const rows = await db('users').insert({ name: 'a', age: 1 }, ['id', 'name'])
      assert.deepEqual(rows, [{ id: 1, name: 'a' }])
    }))

  it('update returning', () =>
    withUsers(async db => {
      await db('users').insert({ name: 'a', age: 1 })
      const rows = await db('users').where('id', 1).update({ age: 2 }, ['age'])
      assert.deepEqual(rows, [{ age: 2 }])
    }))

  it('onConflict().merge()', () =>
    withDb(async db => {
      await db.schema.createTable('t', t => {
        t.string('k').primary()
        t.integer('v')
      })
      await db('t').insert({ k: 'a', v: 1 })
      await db('t').insert({ k: 'a', v: 2 }).onConflict('k').merge()
      assert.deepEqual(await db('t').select(), [{ k: 'a', v: 2 }])
    }))
})

describe('raw', () => {
  it('单语句带绑定', () =>
    withDb(async db => {
      assert.equal((await db.raw('select ? as a, ? as b', [1, true])).at(0).b, 1)
    }))

  it('字符串里的分号不算多语句', () =>
    withDb(async db => {
      assert.equal((await db.raw("select ';' as a")).at(0).a, ';')
    }))

  it('多语句走 exec（DDL 脚本）', () =>
    withDb(async db => {
      await db.raw('create table t (x int); insert into t values (1), (2);')
      assert.equal((await db('t').count('* as n').first()).n, 2)
    }))

  it('多语句 + 绑定 → 抛错', () =>
    withDb(async db => {
      await assert.rejects(
        () => db.raw('select 1; select ?', [1]),
        /Multiple SQL statements cannot be used with bindings/,
      )
    }))

  it('空 SQL → 抛错', () =>
    withDb(async db => {
      await assert.rejects(() => db.raw(''), /empty/i)
    }))

  it('whereRaw 绑定值', () =>
    withUsers(async db => {
      await db('users').insert([
        { name: 'a', age: 1 },
        { name: 'b', age: 2 },
      ])
      assert.deepEqual(await db('users').whereRaw('age > ?', [1]).pluck('name'), ['b'])
    }))
})

describe('事务', () => {
  it('commit', () =>
    withUsers(async db => {
      await db.transaction(async trx => {
        await trx('users').insert({ name: 'a', age: 1 })
      })
      assert.equal(
        await db('users')
          .count('* as n')
          .first()
          .then(r => r.n),
        1,
      )
    }))

  it('rollback 回滚已写入的数据', () =>
    withUsers(async db => {
      await assert.rejects(
        () =>
          db.transaction(async trx => {
            await trx('users').insert({ name: 'a', age: 1 })
            throw new Error('boom')
          }),
        /boom/,
      )
      assert.equal(
        await db('users')
          .count('* as n')
          .first()
          .then(r => r.n),
        0,
      )
    }))

  it('嵌套事务（savepoint）', () =>
    withUsers(async db => {
      await db.transaction(async trx => {
        await trx('users').insert({ name: 'outer', age: 1 })
        await assert.rejects(() =>
          trx.transaction(async inner => {
            await inner('users').insert({ name: 'inner', age: 2 })
            throw new Error('inner boom')
          }),
        )
        await trx('users').insert({ name: 'after', age: 3 })
      })
      assert.deepEqual(await db('users').orderBy('id').pluck('name'), ['outer', 'after'])
    }))

  it('batchInsert 分块写入', () =>
    withUsers(async db => {
      await db.batchInsert(
        'users',
        Array.from({ length: 250 }, (_, i) => ({ name: `u${i}`, age: i })),
        100,
      )
      assert.equal(
        await db('users')
          .count('* as n')
          .first()
          .then(r => r.n),
        250,
      )
    }))
})

describe('schema', () => {
  it('createTable / hasTable / hasColumn / dropTable', () =>
    withDb(async db => {
      assert.equal(await db.schema.hasTable('users'), false)
      await db.schema.createTable('users', t => {
        t.increments('id')
        t.string('name')
      })
      assert.equal(await db.schema.hasTable('users'), true)
      assert.equal(await db.schema.hasColumn('users', 'name'), true)
      assert.equal(await db.schema.hasColumn('users', 'nope'), false)
      await db.schema.dropTable('users')
      assert.equal(await db.schema.hasTable('users'), false)
    }))

  it('alterTable 增加列并带默认值', () =>
    withUsers(async db => {
      await db('users').insert({ name: 'a', age: 1 })
      await db.schema.alterTable('users', t => t.integer('score').defaultTo(7))
      assert.equal((await db('users').first()).score, 7)
    }))

  it('索引与唯一约束', () =>
    withDb(async db => {
      await db.schema.createTable('t', t => {
        t.increments('id')
        t.string('email').unique()
        t.integer('n')
        t.index('n')
      })
      await db('t').insert({ email: 'a@x.com', n: 1 })
      await assert.rejects(() => db('t').insert({ email: 'a@x.com', n: 2 }), /UNIQUE/)
    }))

  it('外键约束生效（默认开启）', () =>
    withDb(async db => {
      await db.schema.createTable('parents', t => t.increments('id'))
      await db.schema.createTable('children', t => {
        t.increments('id')
        t.integer('parent_id').references('id').inTable('parents')
      })
      await assert.rejects(() => db('children').insert({ parent_id: 999 }), /FOREIGN KEY/i)
    }))
})

describe('连接', () => {
  it('文件库：关闭后重开数据仍在', async () => {
    const filename = join(tmp, 'persist.db')
    const a = knex({ client, connection: { filename } })
    await a.schema.createTable('t', tb => tb.integer('x'))
    await a('t').insert({ x: 42 })
    await a.destroy()

    const b = knex({ client, connection: { filename } })
    assert.equal((await b('t').first()).x, 42)
    await b.destroy()
  })

  it('readOnly 打开后写入失败、读取正常', async () => {
    const filename = join(tmp, 'ro.db')
    const rw = knex({ client, connection: { filename } })
    await rw.schema.createTable('t', tb => tb.integer('x'))
    await rw('t').insert({ x: 1 })
    await rw.destroy()

    const ro = knex({ client, connection: { filename, readOnly: true } })
    assert.equal((await ro('t').first()).x, 1)
    await assert.rejects(() => ro('t').insert({ x: 2 }), /readonly|read-only/i)
    await ro.destroy()
  })

  it('destroy 之后再查询会报错', async () => {
    const db = memory()
    await db.destroy()
    await assert.rejects(() => db.raw('select 1'), /destroyed|acquire/i)
  })

  it('并发查询结果互不串扰', () =>
    withUsers(async db => {
      await db('users').insert(Array.from({ length: 20 }, (_, i) => ({ name: `u${i}`, age: i })))
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) => db('users').where('age', i).first()),
      )
      assert.deepEqual(
        results.map(r => r.name),
        Array.from({ length: 20 }, (_, i) => `u${i}`),
      )
    }))

  it('并发事务正确串行化', () =>
    withDb(async db => {
      await db.schema.createTable('t', t => {
        t.increments('id')
        t.integer('v')
      })
      await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          db.transaction(async trx => {
            await trx('t').insert({ v: i })
          }),
        ),
      )
      assert.equal(
        await db('t')
          .count('* as n')
          .first()
          .then(r => r.n),
        5,
      )
    }))
})
