# knex-node-sqlite

[Knex](https://knexjs.org) 的 SQLite 驱动（dialect），直接跑在 [`node:sqlite`](https://nodejs.org/api/sqlite.html)
上 —— 不需要 `sqlite3`、`better-sqlite3` 等任何原生依赖，装完即用。

同时支持 **Node、Deno、Bun** 三个运行时：它们都内置了兼容 Node 的 `node:sqlite` 模块，本驱动直接复用该模块，因此同一份代码可以在三者间无缝切换。

## 安装

```bash
npm i knex knex-node-sqlite
```

## 运行时支持

| 运行时      | 最低版本 | 说明                                                            |
| ----------- | -------- | --------------------------------------------------------------- |
| **Node.js** | >= 22.5  | 22.5 ~ 22.12 需加 `--experimental-sqlite`；22.13+ 开箱即用      |
| **Deno**    | >= 2.2   | 自 v2.2 起内置 `node:sqlite`；读写数据库文件需授予 `-R -W` 权限 |
| **Bun**     | >= 1.4   | 内置了 `node:sqlite` 实现，无需额外安装依赖                     |

> 不同运行时对 `node:sqlite` 的实现细节可能略有差异（例如 `readBigInts`、部分 `DatabaseSync` 选项），
> 请以各自运行时的文档为准。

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
npm test
```

覆盖 CRUD、聚合/join、绑定值转换（boolean/Date/Buffer/null/BigInt）、`returning`、
`onConflict`、raw 多语句、事务与 savepoint、schema/索引/外键、只读连接、并发与持久化。

## License

MIT
