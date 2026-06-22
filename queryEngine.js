import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// ===========================================================================
// FEATURE 6: DATA PERSISTENCE — resolve path for db.json
// ===========================================================================
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE_PATH = path.join(__dirname, 'db.json');
const WAL_FILE_PATH = path.join(__dirname, 'wal.log');

// ===========================================================================
// PRIMARY KEY INDEXING & WRITE-AHEAD LOGGING (WAL)
// ===========================================================================
export let indexes = {};
let replayInProgress = false;
let mutationCounter = 0;
const CHECKPOINT_THRESHOLD = 10;

export function buildIndexes() {
  indexes = {};
  for (const dbName of Object.keys(schemas)) {
    indexes[dbName] = {};
    for (const table of schemas[dbName]) {
      const pkColIdx = table.columns.findIndex(c => c.isPK);
      if (pkColIdx !== -1) {
        indexes[dbName][table.name] = {};
        const rows = tableData[dbName]?.[table.name] || [];
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const pkVal = row[pkColIdx];
          if (pkVal !== null && pkVal !== undefined) {
            indexes[dbName][table.name][pkVal.toString().toLowerCase()] = i;
          }
        }
      }
    }
  }
  console.log('[INDEXING] Built Primary Key indexes for all tables.');
}

export function rebuildTableIndex(dbName, tableName) {
  if (!indexes[dbName]) {
    indexes[dbName] = {};
  }
  const table = (schemas[dbName] || []).find(t => t.name === tableName);
  if (!table) {
    delete indexes[dbName][tableName];
    return;
  }
  const pkColIdx = table.columns.findIndex(c => c.isPK);
  if (pkColIdx !== -1) {
    indexes[dbName][tableName] = {};
    const rows = tableData[dbName]?.[tableName] || [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const pkVal = row[pkColIdx];
      if (pkVal !== null && pkVal !== undefined) {
        indexes[dbName][tableName][pkVal.toString().toLowerCase()] = i;
      }
    }
  } else {
    delete indexes[dbName][tableName];
  }
}

export function writeToWal(database, sql) {
  try {
    fs.appendFileSync(WAL_FILE_PATH, `${database}|${sql}\n`, 'utf-8');
  } catch (err) {
    console.error('[WAL] Failed to write to WAL:', err.message);
  }
}

export function checkpoint() {
  try {
    console.log('[WAL] Checkpoint initiated. Flushing memory state to db.json...');
    saveToDisk();
    if (fs.existsSync(WAL_FILE_PATH)) {
      fs.writeFileSync(WAL_FILE_PATH, '', 'utf-8');
    }
    mutationCounter = 0;
    console.log('[WAL] Checkpoint completed. wal.log truncated.');
  } catch (err) {
    console.error('[WAL] Checkpoint failed:', err.message);
  }
}

export function replayWal() {
  if (replayInProgress) return;
  replayInProgress = true;
  try {
    if (fs.existsSync(WAL_FILE_PATH)) {
      const logContent = fs.readFileSync(WAL_FILE_PATH, 'utf-8');
      const lines = logContent.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length > 0) {
        console.log(`[WAL] Found wal.log with ${lines.length} uncheckpointed transaction(s). Replaying...`);
        let replayedCount = 0;
        for (const line of lines) {
          const pipeIdx = line.indexOf('|');
          if (pipeIdx === -1) continue;
          const dbName = line.substring(0, pipeIdx).trim();
          const sql = line.substring(pipeIdx + 1).trim();
          const dummyDbs = Object.keys(schemas).map(name => ({ name, tableCount: schemas[name].length }));
          executeSql(sql, dbName, dummyDbs, () => {});
          replayedCount++;
        }
        console.log(`[WAL] Replayed ${replayedCount} transaction(s) successfully.`);
        checkpoint();
      }
    }
  } catch (err) {
    console.error('[WAL] Recovery failed:', err.message);
  } finally {
    replayInProgress = false;
  }
}

// Global in-memory schemas definition
export let schemas = {
  orders_db: [
    {
      name: 'users',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'email', type: 'VARCHAR(255)', isPK: false },
        { name: 'role', type: 'VARCHAR(50)', isPK: false },
        { name: 'created_at', type: 'TIMESTAMP', isPK: false }
      ]
    },
    {
      name: 'orders',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'user_id', type: 'INT', isPK: false, isFK: true, fkRef: 'users.id' },
        { name: 'total_amount', type: 'DECIMAL(10,2)', isPK: false },
        { name: 'status', type: 'VARCHAR(50)', isPK: false },
        { name: 'created_at', type: 'TIMESTAMP', isPK: false }
      ]
    },
    {
      name: 'order_items',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'order_id', type: 'INT', isPK: false, isFK: true, fkRef: 'orders.id' },
        { name: 'product_name', type: 'VARCHAR(100)', isPK: false },
        { name: 'price', type: 'DECIMAL(10,2)', isPK: false },
        { name: 'quantity', type: 'INT', isPK: false }
      ]
    }
  ],
  analytics: [
    {
      name: 'events',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'event_name', type: 'VARCHAR(100)', isPK: false },
        { name: 'user_id', type: 'INT', isPK: false },
        { name: 'device_type', type: 'VARCHAR(50)', isPK: false },
        { name: 'timestamp', type: 'TIMESTAMP', isPK: false }
      ]
    },
    {
      name: 'page_views',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'url', type: 'VARCHAR(500)', isPK: false },
        { name: 'referrer', type: 'VARCHAR(500)', isPK: false },
        { name: 'duration_seconds', type: 'INT', isPK: false },
        { name: 'timestamp', type: 'TIMESTAMP', isPK: false }
      ]
    }
  ],
  users_db: [
    {
      name: 'profiles',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'bio', type: 'TEXT', isPK: false },
        { name: 'avatar_url', type: 'VARCHAR(255)', isPK: false },
        { name: 'updated_at', type: 'TIMESTAMP', isPK: false }
      ]
    },
    {
      name: 'credentials',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'password_hash', type: 'VARCHAR(255)', isPK: false },
        { name: 'salt', type: 'VARCHAR(255)', isPK: false },
        { name: 'last_changed', type: 'TIMESTAMP', isPK: false }
      ]
    }
  ],
  logs: [
    {
      name: 'system_logs',
      columns: [
        { name: 'id', type: 'INT', isPK: true },
        { name: 'level', type: 'VARCHAR(20)', isPK: false },
        { name: 'message', type: 'TEXT', isPK: false },
        { name: 'created_at', type: 'TIMESTAMP', isPK: false }
      ]
    }
  ]
};

// Global in-memory data store for table rows
export let tableData = {
  orders_db: {
    users: [
      ['1001', 'alpha@tablezero.dev', 'admin', '2026-01-10 09:12:00'],
      ['1002', 'beta@tablezero.dev', 'editor', '2026-02-14 12:20:00'],
      ['1003', 'gamma@tablezero.dev', 'viewer', '2026-03-01 15:45:00'],
      ['1004', 'delta@tablezero.dev', 'viewer', '2026-04-10 18:30:00'],
      ['1005', 'epsilon@tablezero.dev', 'editor', '2026-05-22 10:00:00']
    ],
    orders: [
      ['101', '1001', '189.97', 'DELIVERED', '2026-06-20 14:32:00'],
      ['102', '1003', '349.50', 'PROCESSING', '2026-06-21 09:15:00'],
      ['103', '1001', '118.99', 'SHIPPED', '2026-06-22 11:24:00'],
      ['104', '1002', '45.00', 'PENDING', '2026-06-22 13:02:00'],
      ['105', '1005', '1250.00', 'DELIVERED', '2026-06-18 16:45:00']
    ],
    order_items: [
      ['1', '101', 'Mechanical Keyboard', '149.99', '1'],
      ['2', '101', 'USB-C Cable (2m)', '19.99', '2'],
      ['3', '102', 'Ergonomic Desk Chair', '349.50', '1'],
      ['4', '103', 'Trackball Mouse', '79.99', '1'],
      ['5', '103', 'Felt Desk Pad', '39.00', '1']
    ]
  },
  analytics: {
    events: [
      ['201', 'login_success', '1001', 'desktop', '2026-06-22 14:00:00'],
      ['202', 'click_run_query', '1001', 'desktop', '2026-06-22 14:05:12'],
      ['203', 'logout', '1005', 'mobile', '2026-06-22 14:08:24'],
      ['204', 'click_new_database', '1002', 'desktop', '2026-06-22 14:10:00'],
      ['205', 'login_success', '1003', 'tablet', '2026-06-22 14:12:35']
    ],
    page_views: [
      ['501', '/docs/intro', 'https://google.com', '124', '2026-06-22 14:02:11'],
      ['502', '/dashboard', 'https://tablezero.dev/login', '340', '2026-06-22 14:05:00'],
      ['503', '/pricing', 'https://twitter.com', '45', '2026-06-22 14:10:45'],
      ['504', '/docs/faq', '/docs/intro', '92', '2026-06-22 14:12:10'],
      ['505', '/blog/release-v1', 'https://news.ycombinator.com', '180', '2026-06-22 14:15:00']
    ]
  },
  users_db: {
    profiles: [
      ['1', 'Developer profile', 'https://api.dicebear.com/7.x/bottts/svg?seed=admin', '2026-06-22 14:00:00']
    ],
    credentials: [
      ['1', 'pbkdf2_sha256$260000$hash', 'saltsalt', '2026-06-22 14:00:00']
    ]
  },
  logs: {
    system_logs: [
      ['8991', 'INFO', 'Database server started successfully', '2026-06-22 08:00:00'],
      ['8992', 'WARNING', 'High memory consumption detected (84%)', '2026-06-22 09:12:45'],
      ['8993', 'INFO', 'Connection pool established with client', '2026-06-22 09:15:00'],
      ['8994', 'ERROR', 'Deadlock detected: txn 123 waiting on txn 456', '2026-06-22 10:00:00'],
      ['8995', 'INFO', 'Transaction 456 resolved and aborted', '2026-06-22 10:00:02']
    ]
  }
};

// ===========================================================================
// FEATURE 6: DATA PERSISTENCE — Load from db.json on startup
// ===========================================================================
export function loadFromDisk() {
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
      const persisted = JSON.parse(raw);
      if (persisted.schemas) {
        // Replace in-memory state with persisted data
        Object.keys(schemas).forEach(k => delete schemas[k]);
        Object.assign(schemas, persisted.schemas);
      }
      if (persisted.tableData) {
        Object.keys(tableData).forEach(k => delete tableData[k]);
        Object.assign(tableData, persisted.tableData);
      }
      console.log('[PERSISTENCE] Loaded database state from db.json');
    }

    // Always build indexes and replay WAL even if db.json was empty/missing
    buildIndexes();
    replayWal();

    return true;
  } catch (err) {
    console.error('[PERSISTENCE] Failed to load db.json:', err.message);
  }
  return false;
}

// ===========================================================================
// FEATURE 6: DATA PERSISTENCE — Save the entire in-memory state to db.json
// ===========================================================================
export function saveToDisk() {
  try {
    const payload = JSON.stringify({ schemas, tableData }, null, 2);
    fs.writeFileSync(DB_FILE_PATH, payload, 'utf-8');
  } catch (err) {
    console.error('[PERSISTENCE] Failed to save db.json:', err.message);
  }
}

// SQL Value List Parser Helper
export function parseSqlValues(valuesStr) {
  const values = [];
  let currentVal = '';
  let inQuotes = false;
  let quoteChar = '';

  for (let i = 0; i < valuesStr.length; i++) {
    const char = valuesStr[i];
    if ((char === "'" || char === '"') && (i === 0 || valuesStr[i-1] !== '\\')) {
      if (inQuotes && char === quoteChar) {
        inQuotes = false;
      } else if (!inQuotes) {
        inQuotes = true;
        quoteChar = char;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(cleanVal(currentVal));
      currentVal = '';
    } else {
      currentVal += char;
    }
  }
  values.push(cleanVal(currentVal));
  return values;
}

export function cleanVal(val) {
  let cleaned = val.trim();
  if ((cleaned.startsWith("'") && cleaned.endsWith("'")) || (cleaned.startsWith('"') && cleaned.endsWith('"'))) {
    cleaned = cleaned.substring(1, cleaned.length - 1);
  }
  return cleaned;
}

// ===========================================================================
// FEATURE 4: MULTI-CONDITION WHERE (AND / OR) — helper
// Parses a WHERE clause string into a filter function against a row.
// Supports: col = val, col > val, col < val, col >= val, col <= val, col != val
// Combined with AND / OR operators.
// ===========================================================================
function parseWhereClause(whereStr, schemaCols) {
  whereStr = whereStr.trim().replace(/;$/, '');

  // Determine if this is OR or AND (AND takes precedence grouping, but
  // for simplicity we support flat AND / OR — not mixed in this version)
  let logicOp = 'AND'; // default
  let conditions = [];

  // Check for OR first (split on OR boundaries outside quotes)
  if (/\bOR\b/i.test(whereStr)) {
    logicOp = 'OR';
    conditions = whereStr.split(/\bOR\b/i).map(s => s.trim());
  } else if (/\bAND\b/i.test(whereStr)) {
    logicOp = 'AND';
    conditions = whereStr.split(/\bAND\b/i).map(s => s.trim());
  } else {
    // Single condition
    conditions = [whereStr.trim()];
  }

  // Parse each individual condition into { colIdx, operator, value }
  const parsedConditions = conditions.map(cond => {
    // Match patterns like: col >= val, col <= val, col != val, col > val, col < val, col = val
    const m = cond.match(/^([\w.]+)\s*(>=|<=|!=|>|<|=)\s*(.+)$/);
    if (!m) {
      throw new Error(`Syntax Error: Invalid WHERE condition: "${cond}"`);
    }
    const colName = m[1].toLowerCase();
    const operator = m[2];
    const rawValue = cleanVal(m[3].trim());

    const colIdx = schemaCols.findIndex(c => c.name.toLowerCase() === colName);
    if (colIdx === -1) {
      throw new Error(`Column "${colName}" does not exist.`);
    }
    return { colIdx, operator, value: rawValue };
  });

  // Return a function that tests a row
  return function testRow(row) {
    const results = parsedConditions.map(({ colIdx, operator, value }) => {
      const cellVal = row[colIdx] !== null && row[colIdx] !== undefined
        ? row[colIdx].toString()
        : '';
      const compareVal = value;

      // Try numeric comparison first
      const numCell = Number(cellVal);
      const numCmp = Number(compareVal);
      const bothNumeric = !isNaN(numCell) && !isNaN(numCmp) && cellVal !== '' && compareVal !== '';

      switch (operator) {
        case '=':
          return bothNumeric ? numCell === numCmp : cellVal.toLowerCase() === compareVal.toLowerCase();
        case '!=':
          return bothNumeric ? numCell !== numCmp : cellVal.toLowerCase() !== compareVal.toLowerCase();
        case '>':
          return bothNumeric ? numCell > numCmp : cellVal > compareVal;
        case '<':
          return bothNumeric ? numCell < numCmp : cellVal < compareVal;
        case '>=':
          return bothNumeric ? numCell >= numCmp : cellVal >= compareVal;
        case '<=':
          return bothNumeric ? numCell <= numCmp : cellVal <= compareVal;
        default:
          return false;
      }
    });

    if (logicOp === 'OR') {
      return results.some(r => r);
    }
    return results.every(r => r); // AND
  };
}


// Main Execute SQL Statement engine
export function executeSql(sql, database, databases, saveQueryToHistory) {
  // Split queries by semicolon, filtering out empty statements
  const statements = sql
    .split(';')
    .map(stmt => stmt.trim())
    .filter(stmt => stmt.length > 0);

  if (statements.length === 0) {
    throw new Error('No SQL statements found.');
  }

  let finalResult = null;
  // Track if any mutating operation happened so we persist once at the end
  let mutated = false;

  for (const stmt of statements) {
    const sqlClean = stmt;
    const sqlLower = sqlClean.toLowerCase();
    
    let headers = null;
    let rows = null;
    let executionTimeMs = 1 + Math.floor(Math.random() * 4);

    // 1. CREATE TABLE
    if (sqlLower.startsWith('create table')) {
      const match = sqlClean.match(/create\s+table\s+(\w+)/i);
      if (!match) {
        throw new Error('Syntax Error: Invalid CREATE TABLE statement.');
      }
      const tableName = match[1].toLowerCase();
      
      const firstParen = sqlClean.indexOf('(');
      const lastParen = sqlClean.lastIndexOf(')');
      if (firstParen === -1 || lastParen === -1 || lastParen <= firstParen) {
        throw new Error('Syntax Error: Missing or invalid column parentheses in CREATE TABLE.');
      }
      const colDefinitionsStr = sqlClean.substring(firstParen + 1, lastParen);
      
      const cols = colDefinitionsStr.split(/,(?![^(]*\))/).map(def => {

        const parts = def.trim().split(/\s+/);
        const name = parts[0];
        const type = parts[1] || 'VARCHAR(255)';
        return {
          name,
          type,
          isPK: name.toLowerCase() === 'id',
          isFK: false,
          fkRef: null
        };
      });

      if (!schemas[database]) {
        schemas[database] = [];
      }
      if (schemas[database].find(t => t.name === tableName)) {
        throw new Error(`Table "${tableName}" already exists in database "${database}".`);
      }

      schemas[database].push({ name: tableName, columns: cols });
      if (!tableData[database]) tableData[database] = {};
      tableData[database][tableName] = [];

      // Update table count in databases list
      const dbIdx = databases.findIndex(db => db.name === database);
      if (dbIdx !== -1) {
        databases[dbIdx].tableCount = schemas[database].length;
      }

      rebuildTableIndex(database, tableName);
      mutated = true;
      saveQueryToHistory(stmt, database, 0);
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: 0,
        message: `Table "${tableName}" created successfully.`
      };
    }
    // 2. INSERT INTO
    else if (sqlLower.startsWith('insert into')) {
      const parts = sqlClean.split(/\bvalues\b/i);
      if (parts.length < 2) {
        throw new Error('Syntax Error: Missing VALUES keyword in INSERT statement.');
      }

      const insertPart = parts[0].trim();
      const tableMatch = insertPart.match(/insert\s+into\s+(\w+)/i);
      if (!tableMatch) {
        throw new Error('Syntax Error: Invalid INSERT INTO statement.');
      }
      const tableName = tableMatch[1].toLowerCase();

      // Check if columns are specified
      let insertCols = [];
      const colsMatch = insertPart.match(/\((.*?)\)/);
      if (colsMatch) {
        insertCols = colsMatch[1].split(',').map(c => c.trim().toLowerCase());
      }

      const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
      if (!tableSchema) {
        throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
      }

      const schemaCols = tableSchema.columns;

      if (!tableData[database]) tableData[database] = {};
      if (!tableData[database][tableName]) tableData[database][tableName] = [];

      // Extract all value tuples: e.g. (1, "a"), (2, "b")
      const valuesPart = parts.slice(1).join('values').trim();
      const tupleMatches = [...valuesPart.matchAll(/\((.*?)\)/g)];
      if (tupleMatches.length === 0) {
        throw new Error('Syntax Error: No values specified after VALUES keyword.');
      }

      const allInsertVals = tupleMatches.map(m => parseSqlValues(m[1]));
      let countInserted = 0;

      // Check PK uniqueness constraints before inserting any rows
      const pkColIdx = schemaCols.findIndex(c => c.isPK);
      if (pkColIdx !== -1 && indexes[database]?.[tableName]) {
        const existingKeys = new Set(Object.keys(indexes[database][tableName]));
        for (const insertVals of allInsertVals) {
          let pkVal;
          if (insertCols.length > 0) {
            const idx = insertCols.indexOf(schemaCols[pkColIdx].name.toLowerCase());
            if (idx !== -1) {
              pkVal = insertVals[idx];
            }
          } else {
            pkVal = insertVals[pkColIdx];
          }
          if (pkVal !== null && pkVal !== undefined) {
            const pkStr = pkVal.toString().toLowerCase();
            if (existingKeys.has(pkStr)) {
              throw new Error(`Constraint Error: Duplicate primary key value "${pkVal}" for table "${tableName}".`);
            }
            existingKeys.add(pkStr);
          }
        }
      }

      for (const insertVals of allInsertVals) {
        const newRow = new Array(schemaCols.length).fill(null);

        if (insertCols.length > 0) {
          if (insertCols.length !== insertVals.length) {
            throw new Error('Column count does not match value count.');
          }
          insertCols.forEach((colName, idx) => {
            const colIdx = schemaCols.findIndex(c => c.name.toLowerCase() === colName);
            if (colIdx === -1) {
              throw new Error(`Column "${colName}" does not exist in table "${tableName}".`);
            }
            newRow[colIdx] = insertVals[idx];
          });
        } else {
          if (insertVals.length !== schemaCols.length) {
            throw new Error(`Table "${tableName}" has ${schemaCols.length} columns, but ${insertVals.length} values were provided.`);
          }
          insertVals.forEach((val, idx) => {
            newRow[idx] = val;
          });
        }

        tableData[database][tableName].push(newRow);
        countInserted++;
      }

      rebuildTableIndex(database, tableName);
      mutated = true;
      saveQueryToHistory(stmt, database, 0);
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: countInserted,
        message: `${countInserted} rows inserted successfully.`
      };
    }
    // 3. SELECT FROM (with JOIN, GROUP BY, LIMIT, multi-condition WHERE)
    else if (sqlLower.startsWith('select')) {

      // =====================================================================
      // FEATURE 1: JOIN SUPPORT — detect INNER JOIN syntax
      // =====================================================================
      const hasJoin = /\binner\s+join\b/i.test(sqlClean);

      if (hasJoin) {
        // -----------------------------------------------------------------
        // INNER JOIN path
        // -----------------------------------------------------------------
        // Parse: SELECT <cols> FROM <t1> [alias1] INNER JOIN <t2> [alias2] ON <cond> [WHERE ...] [ORDER BY ...] [LIMIT ...]
        // Aliases are optional — if omitted, the table name is used as the alias.
        const joinMatch = sqlClean.match(
          /select\s+(.*?)\s+from\s+(\w+)(?:\s+(?!inner\b)(\w+))?\s+inner\s+join\s+(\w+)(?:\s+(?!on\b)(\w+))?\s+on\s+([\w.]+)\s*=\s*([\w.]+)/i
        );
        if (!joinMatch) {
          throw new Error('Syntax Error: Invalid INNER JOIN syntax. Expected: SELECT ... FROM t1 [alias] INNER JOIN t2 [alias] ON t1.col = t2.col');
        }

        const selectColsStr = joinMatch[1].trim();
        const leftTable = joinMatch[2].toLowerCase();
        const leftAlias = (joinMatch[3] || joinMatch[2]).toLowerCase();  // default alias = table name
        const rightTable = joinMatch[4].toLowerCase();
        const rightAlias = (joinMatch[5] || joinMatch[4]).toLowerCase(); // default alias = table name
        const onLeft = joinMatch[6].toLowerCase();
        const onRight = joinMatch[7].toLowerCase();

        // Resolve ON clause: e.g. t1.id = t2.id
        function resolveJoinCol(dotNotation, alias, tableName) {
          const parts = dotNotation.split('.');
          if (parts.length === 2) {
            return parts[1]; // column name after the dot
          }
          return parts[0]; // no dot, use as-is
        }

        const leftJoinCol = resolveJoinCol(onLeft, leftAlias, leftTable);
        const rightJoinCol = resolveJoinCol(onRight, rightAlias, rightTable);

        const leftSchema = (schemas[database] || []).find(t => t.name === leftTable);
        const rightSchema = (schemas[database] || []).find(t => t.name === rightTable);
        if (!leftSchema) throw new Error(`Table "${leftTable}" does not exist in database "${database}".`);
        if (!rightSchema) throw new Error(`Table "${rightTable}" does not exist in database "${database}".`);

        const leftRows = tableData[database]?.[leftTable] || [];
        const rightRows = tableData[database]?.[rightTable] || [];

        const leftJoinIdx = leftSchema.columns.findIndex(c => c.name.toLowerCase() === leftJoinCol);
        const rightJoinIdx = rightSchema.columns.findIndex(c => c.name.toLowerCase() === rightJoinCol);
        if (leftJoinIdx === -1) throw new Error(`Column "${leftJoinCol}" does not exist in table "${leftTable}".`);
        if (rightJoinIdx === -1) throw new Error(`Column "${rightJoinCol}" does not exist in table "${rightTable}".`);

        // Build merged schema: alias.colName for each column
        const mergedSchema = [];
        leftSchema.columns.forEach(c => {
          mergedSchema.push({ alias: leftAlias, table: leftTable, name: c.name, fullName: `${leftAlias}.${c.name}` });
        });
        rightSchema.columns.forEach(c => {
          mergedSchema.push({ alias: rightAlias, table: rightTable, name: c.name, fullName: `${rightAlias}.${c.name}` });
        });

        // Perform INNER JOIN — nested loop
        let joinedRows = [];
        for (const lRow of leftRows) {
          for (const rRow of rightRows) {
            if (lRow[leftJoinIdx] !== null && rRow[rightJoinIdx] !== null &&
                lRow[leftJoinIdx].toString().toLowerCase() === rRow[rightJoinIdx].toString().toLowerCase()) {
              joinedRows.push([...lRow, ...rRow]);
            }
          }
        }

        // ---- Extract the rest of the SQL after the ON clause for WHERE / ORDER BY / LIMIT ----
        const afterOn = sqlClean.substring(joinMatch[0].length);

        // Parse WHERE (with multi-condition support)
        let filteredJoined = joinedRows;
        const whereMatchJ = afterOn.match(/\bwhere\b\s+(.*?)(?=\border\s+by\b|\blimit\b|$)/i);
        if (whereMatchJ) {
          const whereStr = whereMatchJ[1].trim();
          // Build a pseudo schemaCols array for the merged schema
          const pseudoCols = mergedSchema.map(m => ({ name: m.fullName }));
          // Also allow unqualified column names by adding them
          mergedSchema.forEach(m => {
            if (!pseudoCols.find(p => p.name === m.name)) {
              pseudoCols.push({ name: m.name });
            }
          });
          const testFn = parseWhereClause(whereStr, pseudoCols);
          filteredJoined = filteredJoined.filter(testFn);
        }

        // Parse ORDER BY
        const orderMatchJ = afterOn.match(/\border\s+by\b\s+([\w.]+)(?:\s+(asc|desc))?/i);
        if (orderMatchJ) {
          const orderColName = orderMatchJ[1].toLowerCase();
          const orderDir = (orderMatchJ[2] || 'asc').toLowerCase();
          const orderIdx = mergedSchema.findIndex(m => m.fullName === orderColName || m.name === orderColName);
          if (orderIdx === -1) throw new Error(`Column "${orderColName}" does not exist in joined result.`);
          filteredJoined.sort((a, b) => {
            let valA = a[orderIdx] || '';
            let valB = b[orderIdx] || '';
            const nA = Number(valA), nB = Number(valB);
            if (!isNaN(nA) && !isNaN(nB)) return orderDir === 'desc' ? nB - nA : nA - nB;
            return orderDir === 'desc' ? valB.toString().localeCompare(valA.toString()) : valA.toString().localeCompare(valB.toString());
          });
        }

        // Parse LIMIT
        const limitMatchJ = afterOn.match(/\blimit\b\s+(\d+)/i);
        if (limitMatchJ) {
          filteredJoined = filteredJoined.slice(0, parseInt(limitMatchJ[1], 10));
        }

        // Project columns
        if (selectColsStr === '*') {
          headers = mergedSchema.map(m => m.fullName);
          rows = filteredJoined;
        } else {
          const selectCols = selectColsStr.split(',').map(c => c.trim().toLowerCase());
          const colIndices = [];
          headers = [];
          selectCols.forEach(colExpr => {
            const idx = mergedSchema.findIndex(m => m.fullName === colExpr || m.name === colExpr);
            if (idx === -1) {
              throw new Error(`Column "${colExpr}" does not exist in joined result.`);
            }
            colIndices.push(idx);
            headers.push(mergedSchema[idx].fullName);
          });
          rows = filteredJoined.map(row => colIndices.map(i => row[i]));
        }

        saveQueryToHistory(stmt, database, rows.length);
        finalResult = { headers, rows, executionTimeMs, rowsAffected: rows.length };

      } else {
        // -----------------------------------------------------------------
        // Standard SELECT (non-JOIN) — enhanced with GROUP BY, LIMIT, multi-WHERE
        // -----------------------------------------------------------------

        // ===================================================================
        // FEATURE 3: LIMIT — strip LIMIT clause before other parsing
        // ===================================================================
        let limitValue = null;
        let sqlWithoutLimit = sqlClean;
        const limitMatch = sqlClean.match(/\blimit\b\s+(\d+)\s*$/i);
        if (limitMatch) {
          limitValue = parseInt(limitMatch[1], 10);
          sqlWithoutLimit = sqlClean.substring(0, limitMatch.index).trim();
        }

        // Strip ORDER BY
        const orderParts = sqlWithoutLimit.split(/\border\s+by\b/i);
        const selectAndWherePart = orderParts[0].trim();
        
        let orderCol = null;
        let direction = 'asc';
        if (orderParts.length > 1) {
          const orderExpr = orderParts[1].trim();
          const exprParts = orderExpr.split(/\s+/);
          orderCol = exprParts[0].replace(';', '').trim().toLowerCase();
          if (exprParts.length > 1) {
            const dir = exprParts[1].replace(';', '').trim().toLowerCase();
            if (dir === 'desc' || dir === 'asc') {
              direction = dir;
            }
          }
        }

        // ===================================================================
        // FEATURE 2: GROUP BY — strip GROUP BY clause before WHERE parsing
        // ===================================================================
        let groupByCol = null;
        let selectAndWhereNoGroup = selectAndWherePart;
        const groupByMatch = selectAndWherePart.match(/\bgroup\s+by\b\s+(\w+)\s*$/i);
        if (groupByMatch) {
          groupByCol = groupByMatch[1].toLowerCase();
          selectAndWhereNoGroup = selectAndWherePart.substring(0, groupByMatch.index).trim();
        }

        // ===================================================================
        // FEATURE 4: MULTI-CONDITION WHERE — parse WHERE with AND/OR
        // ===================================================================
        const whereParts = selectAndWhereNoGroup.split(/\bwhere\b/i);
        const selectPart = whereParts[0].trim();
        let whereClauseStr = null;
        if (whereParts.length > 1) {
          whereClauseStr = whereParts[1].trim();
        }

        const match = selectPart.match(/select\s+(.*?)\s+from\s+(\w+)/i);
        if (!match) {
          throw new Error('Syntax Error: Invalid SELECT statement.');
        }
        
        const selectColsStr = match[1].trim();
        const tableName = match[2].toLowerCase();

        const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
        if (!tableSchema) {
          throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
        }

        const allRows = tableData[database]?.[tableName] || [];
        const schemaCols = tableSchema.columns;

        // Filter rows using the multi-condition WHERE parser (optimized with PK index)
        let filteredRows = [];
        let usedIndex = false;

        if (whereClauseStr) {
          const pkColIdx = schemaCols.findIndex(c => c.isPK);
          if (pkColIdx !== -1 && indexes[database]?.[tableName]) {
            const cleanWhere = whereClauseStr.trim().replace(/;$/, '');
            const eqMatch = cleanWhere.match(/^([\w.]+)\s*=\s*(.+)$/i);
            if (eqMatch) {
              const colName = eqMatch[1].toLowerCase();
              const rawValue = cleanVal(eqMatch[2].trim());
              const pkColName = schemaCols[pkColIdx].name.toLowerCase();
              
              if (colName === pkColName || colName === `${tableName}.${pkColName}`) {
                const pkStr = rawValue.toLowerCase();
                const matchedRowIdx = indexes[database][tableName][pkStr];
                if (matchedRowIdx !== undefined && allRows[matchedRowIdx]) {
                  filteredRows = [allRows[matchedRowIdx]];
                } else {
                  filteredRows = [];
                }
                usedIndex = true;
                console.log(`[INDEX SCAN] Used Primary Key Hash Index on "${tableName}.${pkColName}" for value "${rawValue}"`);
              }
            }
          }

          if (!usedIndex) {
            const testFn = parseWhereClause(whereClauseStr, schemaCols);
            filteredRows = allRows.filter(testFn);
          }
        } else {
          filteredRows = [...allRows];
        }

        // ===================================================================
        // FEATURE 2: GROUP BY + AGGREGATE FUNCTIONS — compute groups
        // ===================================================================
        if (groupByCol) {
          const groupColIdx = schemaCols.findIndex(c => c.name.toLowerCase() === groupByCol);
          if (groupColIdx === -1) {
            throw new Error(`Column "${groupByCol}" does not exist in table "${tableName}".`);
          }

          // Group the filtered rows
          const groups = {};
          for (const row of filteredRows) {
            const key = row[groupColIdx] !== null ? row[groupColIdx].toString() : 'NULL';
            if (!groups[key]) groups[key] = [];
            groups[key].push(row);
          }

          // Parse SELECT columns — these can be plain columns or aggregate fns
          const selectExprs = selectColsStr.split(',').map(s => s.trim());
          headers = [];
          const rowBuilders = []; // functions that build a cell from a group

          for (const expr of selectExprs) {
            const aggMatch = expr.match(/^(count|sum|avg|max|min)\s*\(\s*(\*|\w+)\s*\)$/i);
            if (aggMatch) {
              const fn = aggMatch[1].toUpperCase();
              const argCol = aggMatch[2];
              headers.push(`${fn}(${argCol})`);

              if (fn === 'COUNT') {
                rowBuilders.push((groupRows) => groupRows.length.toString());
              } else {
                // SUM, AVG, MAX, MIN need a numeric column
                const argColIdx = schemaCols.findIndex(c => c.name.toLowerCase() === argCol.toLowerCase());
                if (argColIdx === -1) throw new Error(`Column "${argCol}" does not exist in table "${tableName}".`);

                if (fn === 'SUM') {
                  rowBuilders.push((groupRows) => {
                    let total = 0;
                    for (const r of groupRows) { total += Number(r[argColIdx]) || 0; }
                    return total.toString();
                  });
                } else if (fn === 'AVG') {
                  rowBuilders.push((groupRows) => {
                    let total = 0;
                    for (const r of groupRows) { total += Number(r[argColIdx]) || 0; }
                    return (total / groupRows.length).toFixed(2);
                  });
                } else if (fn === 'MAX') {
                  rowBuilders.push((groupRows) => {
                    let max = -Infinity;
                    for (const r of groupRows) { const v = Number(r[argColIdx]); if (!isNaN(v) && v > max) max = v; }
                    return max === -Infinity ? 'NULL' : max.toString();
                  });
                } else if (fn === 'MIN') {
                  rowBuilders.push((groupRows) => {
                    let min = Infinity;
                    for (const r of groupRows) { const v = Number(r[argColIdx]); if (!isNaN(v) && v < min) min = v; }
                    return min === Infinity ? 'NULL' : min.toString();
                  });
                }
              }
            } else {
              // Plain column reference — must be the GROUP BY column
              const colIdx = schemaCols.findIndex(c => c.name.toLowerCase() === expr.toLowerCase());
              if (colIdx === -1) throw new Error(`Column "${expr}" does not exist in table "${tableName}".`);
              headers.push(schemaCols[colIdx].name);
              rowBuilders.push((groupRows) => groupRows[0][colIdx] !== null ? groupRows[0][colIdx].toString() : 'NULL');
            }
          }

          // Build result rows from groups
          rows = Object.keys(groups).map(key => {
            const groupRows = groups[key];
            return rowBuilders.map(builder => builder(groupRows));
          });

          // ORDER BY on the aggregated result
          if (orderCol) {
            const orderIdx = headers.findIndex(h => h.toLowerCase() === orderCol);
            if (orderIdx !== -1) {
              rows.sort((a, b) => {
                const nA = Number(a[orderIdx]), nB = Number(b[orderIdx]);
                if (!isNaN(nA) && !isNaN(nB)) return direction === 'desc' ? nB - nA : nA - nB;
                return direction === 'desc' ? b[orderIdx].localeCompare(a[orderIdx]) : a[orderIdx].localeCompare(b[orderIdx]);
              });
            }
          }

          // Apply LIMIT
          if (limitValue !== null) {
            rows = rows.slice(0, limitValue);
          }

        } else {
          // No GROUP BY — standard column projection

          // Sort rows
          if (orderCol) {
            const colIdxSort = schemaCols.findIndex(c => c.name.toLowerCase() === orderCol);
            if (colIdxSort === -1) {
              throw new Error(`Column "${orderCol}" does not exist in table "${tableName}".`);
            }
            filteredRows.sort((a, b) => {
              let valA = a[colIdxSort];
              let valB = b[colIdxSort];
              if (valA === null) valA = '';
              if (valB === null) valB = '';
              
              const numA = Number(valA);
              const numB = Number(valB);
              if (!isNaN(numA) && !isNaN(numB)) {
                return direction === 'desc' ? numB - numA : numA - numB;
              }
              
              return direction === 'desc' 
                ? valB.toString().localeCompare(valA.toString())
                : valA.toString().localeCompare(valB.toString());
            });
          }

          // Project columns
          if (selectColsStr === '*') {
            headers = schemaCols.map(c => c.name);
            rows = filteredRows;
          } else {
            const selectCols = selectColsStr.split(',').map(c => c.trim().toLowerCase());
            const colIndices = [];
            headers = [];

            selectCols.forEach(colName => {
              const idx = schemaCols.findIndex(c => c.name.toLowerCase() === colName);
              if (idx === -1) {
                throw new Error(`Column "${colName}" does not exist in table "${tableName}".`);
              }
              colIndices.push(idx);
              headers.push(schemaCols[idx].name);
            });

            rows = filteredRows.map(row => colIndices.map(idx => row[idx]));
          }

          // ===================================================================
          // FEATURE 3: LIMIT — slice results after projection
          // ===================================================================
          if (limitValue !== null) {
            rows = rows.slice(0, limitValue);
          }
        }

        saveQueryToHistory(stmt, database, rows.length);
        finalResult = {
          headers,
          rows,
          executionTimeMs,
          rowsAffected: rows.length
        };
      }
    }

    // 4. UPDATE
    else if (sqlLower.startsWith('update')) {
      const whereParts = sqlClean.split(/\bwhere\b/i);
      const updatePart = whereParts[0].trim();
      const match = updatePart.match(/update\s+(\w+)\s+set\s+(.*)/i);
      if (!match) {
        throw new Error('Syntax Error: Invalid UPDATE statement.');
      }
      const tableName = match[1].toLowerCase();
      const assignmentsStr = match[2];

      const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
      if (!tableSchema) {
        throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
      }
      const schemaCols = tableSchema.columns;

      // Use multi-condition WHERE parser for UPDATE too
      let testRow = null;
      if (whereParts.length > 1) {
        testRow = parseWhereClause(whereParts[1].trim(), schemaCols);
      }
      
      const assignments = assignmentsStr.split(',').map(assign => {
        const eqIdx = assign.indexOf('=');
        if (eqIdx === -1) {
          throw new Error('Syntax Error: Invalid assignments in SET clause.');
        }
        const colName = assign.substring(0, eqIdx).trim().toLowerCase();
        const colVal = cleanVal(assign.substring(eqIdx + 1));
        
        const colIdx = schemaCols.findIndex(c => c.name.toLowerCase() === colName);
        if (colIdx === -1) {
          throw new Error(`Column "${colName}" does not exist in table "${tableName}".`);
        }
        return { colIdx, val: colVal };
      });

      const allRows = tableData[database]?.[tableName] || [];
      let countUpdated = 0;

      // Check PK uniqueness on UPDATE
      const pkColIdx = schemaCols.findIndex(c => c.isPK);
      if (pkColIdx !== -1 && indexes[database]?.[tableName]) {
        const pkAssign = assignments.find(a => a.colIdx === pkColIdx);
        if (pkAssign) {
          const newValStr = pkAssign.val.toString().toLowerCase();
          const existingRowIdx = indexes[database][tableName][newValStr];
          if (existingRowIdx !== undefined) {
            let violation = false;
            allRows.forEach((row, i) => {
              let shouldUpdate = testRow ? testRow(row) : true;
              if (shouldUpdate && i !== existingRowIdx) {
                violation = true;
              }
            });
            if (violation) {
              throw new Error(`Constraint Error: Duplicate primary key value "${pkAssign.val}" for table "${tableName}".`);
            }
          }
        }
      }

      allRows.forEach((row, idx) => {
        let shouldUpdate = testRow ? testRow(row) : true;
        if (shouldUpdate) {
          assignments.forEach(assign => {
            row[assign.colIdx] = assign.val;
          });
          countUpdated++;
        }
      });

      rebuildTableIndex(database, tableName);
      mutated = true;
      saveQueryToHistory(stmt, database, 0);
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: countUpdated,
        message: `${countUpdated} rows updated successfully.`
      };
    }
    // 5. DELETE
    else if (sqlLower.startsWith('delete from')) {
      const whereParts = sqlClean.split(/\bwhere\b/i);
      const deletePart = whereParts[0].trim();
      const match = deletePart.match(/delete\s+from\s+(\w+)/i);
      if (!match) {
        throw new Error('Syntax Error: Invalid DELETE statement.');
      }
      const tableName = match[1].toLowerCase();

      const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
      if (!tableSchema) {
        throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
      }

      const schemaCols = tableSchema.columns;
      const allRows = tableData[database]?.[tableName] || [];
      let remainingRows = [];
      let countDeleted = 0;

      if (whereParts.length > 1) {
        const testRow = parseWhereClause(whereParts[1].trim(), schemaCols);
        allRows.forEach(row => {
          if (testRow(row)) {
            countDeleted++;
          } else {
            remainingRows.push(row);
          }
        });
        tableData[database][tableName] = remainingRows;
      } else {
        countDeleted = allRows.length;
        tableData[database][tableName] = [];
      }

      rebuildTableIndex(database, tableName);
      mutated = true;
      saveQueryToHistory(stmt, database, 0);
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: countDeleted,
        message: `${countDeleted} rows deleted successfully.`
      };
    }
    // 6. DROP TABLE
    else if (sqlLower.startsWith('drop table')) {
      const match = sqlClean.match(/drop\s+table\s+(\w+)/i);
      if (!match) {
        throw new Error('Syntax Error: Invalid DROP TABLE statement.');
      }
      const tableName = match[1].toLowerCase();

      const tableIdx = (schemas[database] || []).findIndex(t => t.name === tableName);
      if (tableIdx === -1) {
        throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
      }

      schemas[database].splice(tableIdx, 1);
      if (tableData[database]) {
        delete tableData[database][tableName];
      }

      // Update database table count
      const dbIdx = databases.findIndex(db => db.name === database);
      if (dbIdx !== -1) {
        databases[dbIdx].tableCount = schemas[database].length;
      }

      if (indexes[database]) {
        delete indexes[database][tableName];
      }
      mutated = true;
      saveQueryToHistory(stmt, database, 0);
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: 0,
        message: `Table "${tableName}" dropped successfully.`
      };
    }
    // 7. TRUNCATE TABLE
    else if (sqlLower.startsWith('truncate table') || sqlLower.startsWith('truncate ')) {
      const match = sqlClean.match(/truncate\s+(?:table\s+)?(\w+)/i);
      if (!match) {
        throw new Error('Syntax Error: Invalid TRUNCATE statement.');
      }
      const tableName = match[1].toLowerCase();

      const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
      if (!tableSchema) {
        throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
      }

      if (tableData[database]) {
        tableData[database][tableName] = [];
      }

      rebuildTableIndex(database, tableName);
      mutated = true;
      saveQueryToHistory(stmt, database, 0);
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: 0,
        message: `Table "${tableName}" truncated successfully.`
      };
    }
    // =====================================================================
    // FEATURE 5: ALTER TABLE — ADD COLUMN / DROP COLUMN
    // =====================================================================
    else if (sqlLower.startsWith('alter table')) {
      const addMatch = sqlClean.match(/alter\s+table\s+(\w+)\s+add\s+column\s+(\w+)\s+(\S+)/i);
      const dropMatch = sqlClean.match(/alter\s+table\s+(\w+)\s+drop\s+column\s+(\w+)/i);

      if (addMatch) {
        const tableName = addMatch[1].toLowerCase();
        const colName = addMatch[2].toLowerCase();
        const colType = addMatch[3].toUpperCase();

        const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
        if (!tableSchema) {
          throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
        }

        if (tableSchema.columns.find(c => c.name.toLowerCase() === colName)) {
          throw new Error(`Column "${colName}" already exists in table "${tableName}".`);
        }

        // Add column to schema
        tableSchema.columns.push({
          name: colName,
          type: colType,
          isPK: false,
          isFK: false,
          fkRef: null
        });

        // Push null to every existing row
        const allRows = tableData[database]?.[tableName] || [];
        for (const row of allRows) {
          row.push(null);
        }

        rebuildTableIndex(database, tableName);
        mutated = true;
        saveQueryToHistory(stmt, database, 0);
        finalResult = {
          headers: null,
          rows: null,
          executionTimeMs,
          rowsAffected: 0,
          message: `Column "${colName}" (${colType}) added to table "${tableName}" successfully.`
        };

      } else if (dropMatch) {
        const tableName = dropMatch[1].toLowerCase();
        const colName = dropMatch[2].toLowerCase();

        const tableSchema = (schemas[database] || []).find(t => t.name === tableName);
        if (!tableSchema) {
          throw new Error(`Table "${tableName}" does not exist in database "${database}".`);
        }

        const colIdx = tableSchema.columns.findIndex(c => c.name.toLowerCase() === colName);
        if (colIdx === -1) {
          throw new Error(`Column "${colName}" does not exist in table "${tableName}".`);
        }

        // Remove column from schema
        tableSchema.columns.splice(colIdx, 1);

        // Remove column data from every row
        const allRows = tableData[database]?.[tableName] || [];
        for (const row of allRows) {
          row.splice(colIdx, 1);
        }

        rebuildTableIndex(database, tableName);
        mutated = true;
        saveQueryToHistory(stmt, database, 0);
        finalResult = {
          headers: null,
          rows: null,
          executionTimeMs,
          rowsAffected: 0,
          message: `Column "${colName}" dropped from table "${tableName}" successfully.`
        };

      } else {
        throw new Error('Syntax Error: Invalid ALTER TABLE statement. Use ALTER TABLE <name> ADD COLUMN <col> <type> or ALTER TABLE <name> DROP COLUMN <col>.');
      }
    }
    // 8. CHECKPOINT
    else if (sqlLower.startsWith('checkpoint')) {
      checkpoint();
      finalResult = {
        headers: null,
        rows: null,
        executionTimeMs,
        rowsAffected: 0,
        message: 'Database checkpoint executed. Memory state flushed to db.json, WAL log cleared.'
      };
    }
    else {
      throw new Error('Statement unsupported in mock database engine. Use CREATE TABLE, INSERT INTO, SELECT, UPDATE, DELETE, DROP TABLE, TRUNCATE TABLE, ALTER TABLE, or CHECKPOINT.');
    }
  }

  // ===========================================================================
  // FEATURE 6: DATA PERSISTENCE — Write to WAL and conditionally checkpoint
  // ===========================================================================
  if (mutated && !replayInProgress) {
    for (const stmt of statements) {
      const stmtLower = stmt.toLowerCase();
      const isMutation = stmtLower.startsWith('create table') ||
                         stmtLower.startsWith('insert into') ||
                         stmtLower.startsWith('update') ||
                         stmtLower.startsWith('delete from') ||
                         stmtLower.startsWith('drop table') ||
                         stmtLower.startsWith('truncate table') ||
                         stmtLower.startsWith('truncate ') ||
                         stmtLower.startsWith('alter table');
      if (isMutation) {
        writeToWal(database, stmt);
        mutationCounter++;
      }
    }
    if (mutationCounter >= CHECKPOINT_THRESHOLD) {
      checkpoint();
    }
  }

  return finalResult;
}

// ===========================================================================
// TEST BLOCK — Uncomment to run manual verification tests
// ===========================================================================
/*
// --- Test Helper ---
function testLog(label, result) {
  console.log(`\n--- ${label} ---`);
  if (result.message) console.log('Message:', result.message);
  if (result.headers) {
    console.log('Columns:', result.headers.join(' | '));
    (result.rows || []).forEach((row, i) => console.log(`  Row ${i+1}:`, row.join(' | ')));
  }
  console.log(`Rows affected: ${result.rowsAffected}, Time: ${result.executionTimeMs}ms`);
}

const mockDatabases = [{ name: 'test_db', tableCount: 0 }];
schemas['test_db'] = [];
tableData['test_db'] = {};
const noopHistory = () => {};

// 1. Setup tables for testing
testLog('CREATE emp', executeSql(
  "CREATE TABLE emp (id INT, name VARCHAR(100), department VARCHAR(50), salary DECIMAL(10,2), phone VARCHAR(20))",
  'test_db', mockDatabases, noopHistory));

testLog('INSERT emp', executeSql(
  `INSERT INTO emp VALUES
   (1, 'Alice', 'Engineering', '95000', '555-0101'),
   (2, 'Bob', 'HR', '72000', '555-0102'),
   (3, 'Charlie', 'Engineering', '88000', '555-0103'),
   (4, 'Diana', 'Finance', '105000', '555-0104'),
   (5, 'Eve', 'HR', '68000', '555-0105')`,
  'test_db', mockDatabases, noopHistory));

testLog('CREATE product', executeSql(
  "CREATE TABLE product (id INT, name VARCHAR(100), price DECIMAL(10,2))",
  'test_db', mockDatabases, noopHistory));

testLog('INSERT product', executeSql(
  `INSERT INTO product VALUES
   (1, 'Keyboard', '129.99'),
   (2, 'Mouse', '59.50'),
   (3, 'Monitor', '449.99'),
   (5, 'Headset', '89.00')`,
  'test_db', mockDatabases, noopHistory));

// 2. JOIN test
testLog('INNER JOIN', executeSql(
  "SELECT e.name, p.name, p.price FROM emp e INNER JOIN product p ON e.id = p.id",
  'test_db', mockDatabases, noopHistory));

// 3. GROUP BY test
testLog('GROUP BY', executeSql(
  "SELECT department, COUNT(*), AVG(salary) FROM emp GROUP BY department",
  'test_db', mockDatabases, noopHistory));

// 4. LIMIT test
testLog('LIMIT', executeSql(
  "SELECT * FROM product ORDER BY price DESC LIMIT 3",
  'test_db', mockDatabases, noopHistory));

// 5. AND / OR test
testLog('WHERE AND', executeSql(
  "SELECT * FROM emp WHERE salary > 70000 AND department = 'Engineering'",
  'test_db', mockDatabases, noopHistory));

testLog('WHERE OR', executeSql(
  "SELECT * FROM emp WHERE department = 'HR' OR department = 'Finance'",
  'test_db', mockDatabases, noopHistory));

// 6. ALTER TABLE test
testLog('ALTER ADD', executeSql(
  "ALTER TABLE emp ADD COLUMN bonus INT",
  'test_db', mockDatabases, noopHistory));

testLog('SELECT after ADD', executeSql(
  "SELECT * FROM emp",
  'test_db', mockDatabases, noopHistory));

testLog('ALTER DROP', executeSql(
  "ALTER TABLE emp DROP COLUMN phone",
  'test_db', mockDatabases, noopHistory));

testLog('SELECT after DROP', executeSql(
  "SELECT * FROM emp",
  'test_db', mockDatabases, noopHistory));
*/
