import { DatabaseSync } from 'node:sqlite'
import SQLite3 from 'knex/lib/dialects/sqlite3/index.js'

const DEFAULT_FILENAME = ':memory:'

function normalizeConfig(config = {}) {
  const { connection } = config

  return {
    useNullAsDefault: true,
    ...config,
    connection:
      connection && typeof connection === 'object'
        ? { filename: DEFAULT_FILENAME, ...connection }
        : connection,
  }
}

function toSqliteBinding(value) {
  if (value === undefined) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  if (value instanceof Date) return value.valueOf()
  return value
}

function toPlainRow(row) {
  return { ...row }
}

function isMultiStatement(sql) {
  let quote = null
  let afterSeparator = false

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i]
    const next = sql[i + 1]

    if (quote) {
      if (char === quote) {
        if (next === quote) i++
        else quote = null
      }
      continue
    }

    if (/\s/.test(char)) continue
    if (char === '-' && next === '-') {
      const end = sql.indexOf('\n', i)
      if (end < 0) return false
      i = end
      continue
    }
    if (char === '/' && next === '*') {
      const end = sql.indexOf('*/', i + 2)
      if (end < 0) return false
      i = end + 1
      continue
    }

    if (afterSeparator) return true

    if (char === "'" || char === '"' || char === '`') quote = char
    else if (char === '[') quote = ']'
    else if (char === ';') afterSeparator = true
  }

  return false
}

class NodeSQLite extends SQLite3 {
  constructor(config) {
    super(normalizeConfig(config))
  }

  // node:sqlite 是内置模块，不需要安装任何原生依赖
  _driver() {
    return { DatabaseSync }
  }

  async acquireRawConnection() {
    const settings = this.connectionSettings || {}

    return new DatabaseSync(settings.filename ?? DEFAULT_FILENAME, {
      open: settings.open,
      readOnly: settings.readOnly,
      enableForeignKeyConstraints: settings.enableForeignKeyConstraints,
      enableDoubleQuotedStringLiterals: settings.enableDoubleQuotedStringLiterals,
      allowExtension: settings.allowExtension,
      timeout: settings.timeout,
      ...settings.options,
    })
  }

  async destroyRawConnection(connection) {
    if (connection && connection.isOpen !== false) connection.close()
  }

  async _query(connection, obj) {
    if (!obj.sql) throw new Error('The query is empty')
    if (!connection) throw new Error('No connection provided')

    const bindings = this._formatBindings(obj.bindings)

    obj.context = { lastID: null, changes: 0 }

    if (isMultiStatement(obj.sql)) {
      if (bindings.length > 0) {
        throw new Error('Multiple SQL statements cannot be used with bindings')
      }
      connection.exec(obj.sql)
      obj.response = []
      return obj
    }

    const statement = connection.prepare(obj.sql)
    if (this.connectionSettings?.readBigInts) statement.setReadBigInts?.(true)

    if (statement.columns().length > 0) {
      const rows = statement.all(...bindings)
      obj.response = this.connectionSettings?.plainRows === false ? rows : rows.map(toPlainRow)
      return obj
    }

    const result = statement.run(...bindings)
    obj.response = result
    obj.context = {
      lastID: Number(result.lastInsertRowid ?? 0),
      changes: Number(result.changes ?? 0),
    }
    return obj
  }

  _formatBindings(bindings) {
    return Array.isArray(bindings) ? bindings.map(toSqliteBinding) : []
  }
}

export default NodeSQLite
export { NodeSQLite }
