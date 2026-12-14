# knex-node-sqlite

[Knex](https://knexjs.org) 的 SQLite 驱动（dialect），直接跑在 Node.js 内置的
[`node:sqlite`](https://nodejs.org/api/sqlite.html) 上 —— 不需要 `sqlite3`、`better-sqlite3`
等任何原生依赖，装完即用。

## 安装

```bash
npm i knex knex-node-sqlite
```

要求 Node.js >= 22.5。

## 使用

```js
import knex from 'knex'
import client from 'knex-node-sqlite'

const db = knex({ client, connection: { filename: 'app.db' } })
```

也可以直接传给已有配置：

```js
import { NodeSQLite } from 'knex-node-sqlite'
const db = knex({ client: NodeSQLite, connection: ':memory:' })
```

## connection 配置项

| 配置项                        | 说明                                          |
| ----------------------------- | --------------------------------------------- |
| `filename`                    | 数据库文件，默认 `:memory:`；也可直接传字符串 |
| `readOnly`                    | 只读打开                                      |
| `timeout`                     | 忙等待超时（ms）                              |
| `enableForeignKeyConstraints` | 外键约束，默认 `true`                         |
| `readBigInts`                 | 以 BigInt 读取大整数，默认 `false`            |
| `plainRows`                   | `false` 时返回原生行对象（默认转成普通对象）  |
| `options`                     | 透传给 `DatabaseSync` 的其他选项              |

## 说明

- 启动时的 `ExperimentalWarning: SQLite is an experimental feature` 来自 Node 本身，可忽略。
- 同一进程内多次 `knex()` 会各自持有独立连接，池大小为 1（SQLite 写入天然串行）。
- 批量 `insert` 只返回最后一个 id（SQLite 只暴露 `lastInsertRowid`），与 `sqlite3` 驱动一致。

## 测试

```bash
npm test   # node:test，无额外依赖
```

覆盖 CRUD、聚合/join、绑定值转换（boolean/Date/Buffer/null/BigInt）、`returning`、
`onConflict`、raw 多语句、事务与 savepoint、schema/索引/外键、只读连接、并发与持久化。

## License

MIT
