import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const ALLOWED_REPO_IMAGES = new Set([
  'Er3.drawio.png',
  'RelationalSchema.jpeg',
  'Screenshot 2026-10-01 142951.png',
  'Screenshot 2026-10-01 143408.png',
  'Screenshot 2026-10-04 210146.png',
  'Screenshot 2026-10-04 210210.png',
  'Screenshot 2026-10-04 210721.png',
  'Screenshot 2026-10-04 210810.png',
]);

interface ParsedQuery {
  id: string;
  number: number;
  title: string;
  phase: string;
  sql: string;
}

let db: PGlite;
// Serialize writes/executions to keep PGlite state deterministic
let dbQueue: Promise<unknown> = Promise.resolve();

function enqueueDb<T>(fn: () => Promise<T>): Promise<T> {
  const next = dbQueue.then(fn, fn);
  dbQueue = next.catch(() => {});
  return next;
}

async function initDatabase(): Promise<void> {
  const instance = new PGlite();
  const ddl = fs.readFileSync(path.join(ROOT_DIR, 'sql/ddl.sql'), 'utf8');
  const dml = fs.readFileSync(path.join(ROOT_DIR, 'sql/dml'), 'utf8');

  await instance.exec(ddl);
  // Original ddl.sql defines Orders.address_id as NOT NULL, while sql/dml omits address_id.
  // Relax NOT NULL during seed so the original dml script executes cleanly without alteration.
  await instance.exec('ALTER TABLE Orders ALTER COLUMN address_id DROP NOT NULL;');
  await instance.exec(dml);

  if (db) {
    try {
      await db.close();
    } catch {
      // ignore close errors on old instance
    }
  }
  db = instance;
}

function parseSqlQueries(): ParsedQuery[] {
  const raw = fs.readFileSync(path.join(ROOT_DIR, 'sql/sql_queries'), 'utf8');
  const lines = raw.split(/\r?\n/);

  let currentPhase = 'Phase 1 - DQL / Basic Retrieval Queries';
  const queries: ParsedQuery[] = [];
  let currentQuery: { id: string; number: number; title: string; phase: string; sqlLines: string[] } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const phaseMatch = line.match(/^\s*(PHASE\s+\d+\s*-\s*.+?)\s*$/);
    if (phaseMatch) {
      currentPhase = phaseMatch[1].trim();
      continue;
    }

    const queryMatch = line.match(/\/\*\s*(Q(\d+))\.\s*(.+?)\s*\*\//);
    if (queryMatch) {
      if (currentQuery) {
        queries.push({
          id: currentQuery.id,
          number: currentQuery.number,
          title: currentQuery.title,
          phase: currentQuery.phase,
          sql: currentQuery.sqlLines.join('\n').trim(),
        });
      }
      currentQuery = {
        id: queryMatch[1],
        number: Number(queryMatch[2]),
        title: queryMatch[3].trim(),
        phase: currentPhase,
        sqlLines: [],
      };
      continue;
    }

    if (currentQuery) {
      // Stop collecting if we hit a phase banner separator or end-of-file banner
      if (line.includes('===') || line.includes('END OF SQL QUERIES')) {
        continue;
      }
      if (/^\s*\/\*\s*$/.test(line) || /^\s*\*\/\s*$/.test(line)) {
        continue;
      }
      currentQuery.sqlLines.push(line);
    }
  }

  if (currentQuery) {
    queries.push({
      id: currentQuery.id,
      number: currentQuery.number,
      title: currentQuery.title,
      phase: currentQuery.phase,
      sql: currentQuery.sqlLines.join('\n').trim(),
    });
  }

  return queries;
}

interface ColumnSchema {
  name: string;
  dataType: string;
  udtName: string;
  isNullable: boolean;
  maxLength: number | null;
  isPrimaryKey: boolean;
  foreignKey: { table: string; column: string } | null;
}

interface ConstraintSchema {
  name: string;
  type: string;
  definition: string;
}

interface TableSchema {
  name: string;
  type: 'BASE TABLE' | 'VIEW';
  rowCount: number;
  primaryKeyColumn: string | null;
  columns: ColumnSchema[];
  constraints: ConstraintSchema[];
}

async function getDatabaseSchema(): Promise<TableSchema[]> {
  const tablesRes = await db.query<{ table_name: string; table_type: string }>(`
    SELECT table_name, table_type
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY
      CASE WHEN table_type = 'BASE TABLE' THEN 0 ELSE 1 END,
      table_name;
  `);

  const colsRes = await db.query<{
    table_name: string;
    column_name: string;
    data_type: string;
    udt_name: string;
    is_nullable: string;
    character_maximum_length: number | null;
    ordinal_position: number;
  }>(`
    SELECT table_name, column_name, data_type, udt_name, is_nullable, character_maximum_length, ordinal_position
    FROM information_schema.columns
    WHERE table_schema = 'public'
    ORDER BY table_name, ordinal_position;
  `);

  const pkRes = await db.query<{ table_name: string; column_name: string }>(`
    SELECT tc.table_name, kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = 'public';
  `);

  const fkRes = await db.query<{
    table_name: string;
    column_name: string;
    foreign_table_name: string;
    foreign_column_name: string;
  }>(`
    SELECT
      tc.table_name,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public';
  `);

  const constraintsRes = await db.query<{
    table_name: string;
    constraint_name: string;
    contype: string;
    definition: string;
  }>(`
    SELECT
      c.relname AS table_name,
      con.conname AS constraint_name,
      con.contype::text AS contype,
      pg_get_constraintdef(con.oid) AS definition
    FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
    ORDER BY c.relname, con.contype, con.conname;
  `);

  const pkMap = new Map<string, Set<string>>();
  for (const row of pkRes.rows) {
    if (!pkMap.has(row.table_name)) pkMap.set(row.table_name, new Set());
    pkMap.get(row.table_name)!.add(row.column_name);
  }

  const fkMap = new Map<string, { table: string; column: string }>();
  for (const row of fkRes.rows) {
    fkMap.set(`${row.table_name}.${row.column_name}`, {
      table: row.foreign_table_name,
      column: row.foreign_column_name,
    });
  }

  const constraintTypeLabel: Record<string, string> = {
    p: 'PRIMARY KEY',
    f: 'FOREIGN KEY',
    u: 'UNIQUE',
    c: 'CHECK',
  };

  const constraintsByTable = new Map<string, ConstraintSchema[]>();
  for (const row of constraintsRes.rows) {
    if (!constraintsByTable.has(row.table_name)) {
      constraintsByTable.set(row.table_name, []);
    }
    constraintsByTable.get(row.table_name)!.push({
      name: row.constraint_name,
      type: constraintTypeLabel[row.contype] || row.contype,
      definition: row.definition,
    });
  }

  // Canonical order from ddl.sql for base tables
  const ddlOrder = [
    'customer',
    'seller',
    'category',
    'product',
    'address',
    'cart',
    'orders',
    'payment',
    'review',
    'return',
  ];

  const tables: TableSchema[] = [];
  for (const tbl of tablesRes.rows) {
    const quotedName = `"${tbl.table_name.replace(/"/g, '""')}"`;
    let rowCount = 0;
    try {
      const cntRes = await db.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM ${quotedName};`);
      rowCount = Number(cntRes.rows[0]?.count ?? 0);
    } catch {
      rowCount = 0;
    }

    const tblCols = colsRes.rows
      .filter((c) => c.table_name === tbl.table_name)
      .map((c) => ({
        name: c.column_name,
        dataType: c.data_type,
        udtName: c.udt_name,
        isNullable: c.is_nullable === 'YES',
        maxLength: c.character_maximum_length,
        isPrimaryKey: pkMap.get(tbl.table_name)?.has(c.column_name) ?? false,
        foreignKey: fkMap.get(`${tbl.table_name}.${c.column_name}`) ?? null,
      }));

    const pkCol = tblCols.find((c) => c.isPrimaryKey)?.name ?? null;

    tables.push({
      name: tbl.table_name,
      type: tbl.table_type === 'VIEW' ? 'VIEW' : 'BASE TABLE',
      rowCount,
      primaryKeyColumn: pkCol,
      columns: tblCols,
      constraints: constraintsByTable.get(tbl.table_name) ?? [],
    });
  }

  tables.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'BASE TABLE' ? -1 : 1;
    const ia = ddlOrder.indexOf(a.name.toLowerCase());
    const ib = ddlOrder.indexOf(b.name.toLowerCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  return tables;
}

function formatPgError(err: unknown): { message: string; detail?: string; constraint?: string; code?: string } {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;
    return {
      message: typeof e.message === 'string' ? e.message : 'Database execution error',
      detail: typeof e.detail === 'string' ? e.detail : undefined,
      constraint: typeof e.constraint === 'string' ? e.constraint : undefined,
      code: typeof e.code === 'string' ? e.code : undefined,
    };
  }
  return { message: String(err) };
}

function quoteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

function coerceColumnValue(val: unknown, col: ColumnSchema): unknown {
  if (val === '' || val === undefined || val === null) {
    return null;
  }
  if (col.udtName.startsWith('int') || col.dataType === 'integer') {
    const parsed = Number(val);
    return Number.isNaN(parsed) ? val : Math.trunc(parsed);
  }
  if (col.udtName === 'float4' || col.udtName === 'float8' || col.dataType === 'real' || col.dataType === 'numeric') {
    const parsed = Number(val);
    return Number.isNaN(parsed) ? val : parsed;
  }
  return val;
}

async function startServer() {
  await initDatabase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Serve original repository diagram and screenshot images safely
  app.get('/repo-assets/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!ALLOWED_REPO_IMAGES.has(filename)) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    const fullPath = path.join(ROOT_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Asset not found on disk' });
    }
    return res.sendFile(fullPath);
  });

  // Repo artifacts & raw SQL scripts
  app.get('/api/repo-files', (_req, res) => {
    try {
      const ddl = fs.readFileSync(path.join(ROOT_DIR, 'sql/ddl.sql'), 'utf8');
      const dml = fs.readFileSync(path.join(ROOT_DIR, 'sql/dml'), 'utf8');
      const sqlQueries = fs.readFileSync(path.join(ROOT_DIR, 'sql/sql_queries'), 'utf8');
      const readme = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
      const screenshots = Array.from(ALLOWED_REPO_IMAGES).filter((f) => f.startsWith('Screenshot '));

      res.json({
        ddl,
        dml,
        sqlQueries,
        readme,
        diagrams: [
          { name: 'ER Diagram (Er3.drawio.png)', url: '/repo-assets/Er3.drawio.png' },
          { name: 'Relational Schema (RelationalSchema.jpeg)', url: '/repo-assets/RelationalSchema.jpeg' },
        ],
        screenshots: screenshots.map((name) => ({
          name,
          url: `/repo-assets/${encodeURIComponent(name)}`,
        })),
      });
    } catch (err) {
      res.status(500).json(formatPgError(err));
    }
  });

  // Overview stats & live relational joins
  app.get('/api/overview', async (_req, res) => {
    try {
      const result = await enqueueDb(async () => {
        const counts = await db.query<{
          customers: string;
          sellers: string;
          categories: string;
          products: string;
          orders: string;
          returns: string;
          reviews: string;
          cart_items: string;
          total_order_value: string;
          total_refund_value: string;
          avg_product_price: string;
        }>(`
          SELECT
            (SELECT COUNT(*) FROM Customer)::text AS customers,
            (SELECT COUNT(*) FROM Seller)::text AS sellers,
            (SELECT COUNT(*) FROM Category)::text AS categories,
            (SELECT COUNT(*) FROM Product)::text AS products,
            (SELECT COUNT(*) FROM Orders)::text AS orders,
            (SELECT COUNT(*) FROM Return)::text AS returns,
            (SELECT COUNT(*) FROM Review)::text AS reviews,
            (SELECT COUNT(*) FROM Cart)::text AS cart_items,
            COALESCE((SELECT SUM(total_amount) FROM Orders), 0)::text AS total_order_value,
            COALESCE((SELECT SUM(refund_amount) FROM Return), 0)::text AS total_refund_value,
            COALESCE((SELECT ROUND(AVG(price)::numeric, 2) FROM Product), 0)::text AS avg_product_price;
        `);

        const products = await db.query(`
          SELECT
            p.product_id,
            p.product_name,
            c.category_name,
            s.shop_name,
            p.price,
            p.discount_pct,
            p.final_price,
            p.stock
          FROM Product p
          JOIN Category c ON p.category_id = c.category_id
          JOIN Seller s ON p.seller_id = s.seller_id
          ORDER BY p.product_id;
        `);

        const orders = await db.query(`
          SELECT
            o.order_id,
            c.first_name || ' ' || c.last_name AS customer_name,
            o.order_date::text AS order_date,
            o.total_amount,
            o.order_status,
            o.estimated_delivery::text AS estimated_delivery
          FROM Orders o
          JOIN Customer c ON o.customer_id = c.customer_id
          ORDER BY o.order_id;
        `);

        const returns = await db.query(`
          SELECT
            r.return_id,
            r.order_id,
            c.first_name || ' ' || c.last_name AS customer_name,
            r.reason,
            r.return_date::text AS return_date,
            r.status,
            r.refund_amount
          FROM Return r
          JOIN Customer c ON r.customer_id = c.customer_id
          ORDER BY r.return_id;
        `);

        const reviews = await db.query(`
          SELECT
            rv.review_id,
            p.product_name,
            c.first_name || ' ' || c.last_name AS customer_name,
            rv.rating,
            rv.comment_text,
            rv.review_date::text AS review_date
          FROM Review rv
          JOIN Product p ON rv.product_id = p.product_id
          JOIN Customer c ON rv.customer_id = c.customer_id
          ORDER BY rv.review_id;
        `);

        const row = counts.rows[0];
        return {
          metrics: {
            customers: Number(row.customers),
            sellers: Number(row.sellers),
            categories: Number(row.categories),
            products: Number(row.products),
            orders: Number(row.orders),
            returns: Number(row.returns),
            reviews: Number(row.reviews),
            cartItems: Number(row.cart_items),
            totalOrderValue: Number(row.total_order_value),
            totalRefundValue: Number(row.total_refund_value),
            avgProductPrice: Number(row.avg_product_price),
          },
          products: products.rows,
          orders: orders.rows,
          returns: returns.rows,
          reviews: reviews.rows,
        };
      });
      res.json(result);
    } catch (err) {
      res.status(500).json(formatPgError(err));
    }
  });

  // Schema introspection
  app.get('/api/schema', async (_req, res) => {
    try {
      const schema = await enqueueDb(() => getDatabaseSchema());
      res.json({ tables: schema });
    } catch (err) {
      res.status(500).json(formatPgError(err));
    }
  });

  // Get table rows + schema metadata
  app.get('/api/tables/:table', async (req, res) => {
    try {
      const tableName = req.params.table;
      const payload = await enqueueDb(async () => {
        const schema = await getDatabaseSchema();
        const tbl = schema.find((t) => t.name.toLowerCase() === tableName.toLowerCase());
        if (!tbl) {
          return null;
        }
        const orderClause = tbl.primaryKeyColumn ? `ORDER BY ${quoteIdent(tbl.primaryKeyColumn)} ASC` : '';
        const rowsRes = await db.query(`SELECT * FROM ${quoteIdent(tbl.name)} ${orderClause};`);
        return {
          table: tbl,
          rows: rowsRes.rows,
        };
      });

      if (!payload) {
        return res.status(404).json({ error: `Table "${tableName}" not found` });
      }
      return res.json(payload);
    } catch (err) {
      return res.status(400).json(formatPgError(err));
    }
  });

  // Insert row into table
  app.post('/api/tables/:table', async (req, res) => {
    try {
      const tableName = req.params.table;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const inserted = await enqueueDb(async () => {
        const schema = await getDatabaseSchema();
        const tbl = schema.find((t) => t.name.toLowerCase() === tableName.toLowerCase() && t.type === 'BASE TABLE');
        if (!tbl) {
          throw new Error(`Base table "${tableName}" not found`);
        }

        const colsToInsert: ColumnSchema[] = [];
        const values: unknown[] = [];

        for (const col of tbl.columns) {
          if (Object.prototype.hasOwnProperty.call(body, col.name)) {
            const coerced = coerceColumnValue(body[col.name], col);
            if (coerced !== null || !col.isNullable) {
              colsToInsert.push(col);
              values.push(coerced);
            }
          }
        }

        if (colsToInsert.length === 0) {
          throw new Error('No valid column values provided');
        }

        const colNamesSql = colsToInsert.map((c) => quoteIdent(c.name)).join(', ');
        const placeholdersSql = colsToInsert.map((_, idx) => `$${idx + 1}`).join(', ');
        const sql = `INSERT INTO ${quoteIdent(tbl.name)} (${colNamesSql}) VALUES (${placeholdersSql}) RETURNING *;`;

        const result = await db.query(sql, values);
        return result.rows[0];
      });

      res.status(201).json({ row: inserted });
    } catch (err) {
      res.status(400).json(formatPgError(err));
    }
  });

  // Update row in table by primary key
  app.put('/api/tables/:table/:pkValue', async (req, res) => {
    try {
      const { table: tableName, pkValue } = req.params;
      const body = (req.body ?? {}) as Record<string, unknown>;

      const updated = await enqueueDb(async () => {
        const schema = await getDatabaseSchema();
        const tbl = schema.find((t) => t.name.toLowerCase() === tableName.toLowerCase() && t.type === 'BASE TABLE');
        if (!tbl || !tbl.primaryKeyColumn) {
          throw new Error(`Updatable base table "${tableName}" not found`);
        }

        const pkCol = tbl.columns.find((c) => c.name === tbl.primaryKeyColumn)!;
        const setClauses: string[] = [];
        const values: unknown[] = [];

        for (const col of tbl.columns) {
          if (col.name === tbl.primaryKeyColumn) continue;
          if (Object.prototype.hasOwnProperty.call(body, col.name)) {
            values.push(coerceColumnValue(body[col.name], col));
            setClauses.push(`${quoteIdent(col.name)} = $${values.length}`);
          }
        }

        if (setClauses.length === 0) {
          throw new Error('No updatable fields provided');
        }

        values.push(coerceColumnValue(pkValue, pkCol));
        const sql = `UPDATE ${quoteIdent(tbl.name)} SET ${setClauses.join(', ')} WHERE ${quoteIdent(
          tbl.primaryKeyColumn
        )} = $${values.length} RETURNING *;`;

        const result = await db.query(sql, values);
        if (result.rows.length === 0) {
          throw new Error(`Row with ${tbl.primaryKeyColumn}=${pkValue} not found`);
        }
        return result.rows[0];
      });

      res.json({ row: updated });
    } catch (err) {
      res.status(400).json(formatPgError(err));
    }
  });

  // Delete row from table by primary key
  app.delete('/api/tables/:table/:pkValue', async (req, res) => {
    try {
      const { table: tableName, pkValue } = req.params;

      const deleted = await enqueueDb(async () => {
        const schema = await getDatabaseSchema();
        const tbl = schema.find((t) => t.name.toLowerCase() === tableName.toLowerCase() && t.type === 'BASE TABLE');
        if (!tbl || !tbl.primaryKeyColumn) {
          throw new Error(`Base table "${tableName}" not found`);
        }

        const pkCol = tbl.columns.find((c) => c.name === tbl.primaryKeyColumn)!;
        const sql = `DELETE FROM ${quoteIdent(tbl.name)} WHERE ${quoteIdent(tbl.primaryKeyColumn)} = $1 RETURNING *;`;
        const result = await db.query(sql, [coerceColumnValue(pkValue, pkCol)]);
        if (result.rows.length === 0) {
          throw new Error(`Row with ${tbl.primaryKeyColumn}=${pkValue} not found`);
        }
        return result.rows[0];
      });

      res.json({ deleted });
    } catch (err) {
      res.status(400).json(formatPgError(err));
    }
  });

  // Return parsed Q1-Q32 queries from sql/sql_queries
  app.get('/api/queries', (_req, res) => {
    try {
      const queries = parseSqlQueries();
      res.json({ queries });
    } catch (err) {
      res.status(500).json(formatPgError(err));
    }
  });

  // Execute arbitrary PostgreSQL query/statements
  app.post('/api/sql/execute', async (req, res) => {
    const sql = typeof req.body?.sql === 'string' ? req.body.sql.trim() : '';
    if (!sql) {
      return res.status(400).json({ message: 'SQL statement cannot be empty' });
    }

    try {
      const start = performance.now();
      const results = await enqueueDb(async () => {
        return await db.exec(sql);
      });
      const durationMs = Math.round((performance.now() - start) * 100) / 100;

      const formatted = results.map((r, idx) => ({
        statementIndex: idx + 1,
        fields: r.fields.map((f) => f.name),
        rows: r.rows,
        affectedRows: r.affectedRows ?? r.rows.length,
      }));

      res.json({
        ok: true,
        durationMs,
        results: formatted,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        ...formatPgError(err),
      });
    }
  });

  // Run all Q1-Q32 in order on a fresh or current DB
  app.post('/api/sql/run-all', async (req, res) => {
    const resetFirst = req.body?.resetFirst !== false;
    try {
      const report = await enqueueDb(async () => {
        if (resetFirst) {
          await initDatabase();
        }
        const queries = parseSqlQueries();
        const items = [];
        for (const q of queries) {
          const t0 = performance.now();
          try {
            const execRes = await db.exec(q.sql);
            const last = execRes[execRes.length - 1];
            items.push({
              id: q.id,
              number: q.number,
              title: q.title,
              phase: q.phase,
              ok: true,
              rowCount: last?.rows?.length ?? 0,
              affectedRows: last?.affectedRows ?? 0,
              durationMs: Math.round((performance.now() - t0) * 100) / 100,
              fields: last?.fields.map((f) => f.name) ?? [],
              sampleRows: last?.rows.slice(0, 5) ?? [],
            });
          } catch (err) {
            const pgErr = formatPgError(err);
            items.push({
              id: q.id,
              number: q.number,
              title: q.title,
              phase: q.phase,
              ok: false,
              rowCount: 0,
              affectedRows: 0,
              durationMs: Math.round((performance.now() - t0) * 100) / 100,
              error: pgErr.message,
              fields: [],
              sampleRows: [],
            });
          }
        }
        return items;
      });
      res.json({ ok: true, report });
    } catch (err) {
      res.status(500).json({ ok: false, ...formatPgError(err) });
    }
  });

  // Reset database back to clean DDL + DML seed
  app.post('/api/sql/reset', async (_req, res) => {
    try {
      await enqueueDb(() => initDatabase());
      res.json({ ok: true, message: 'Database reset to initial sql/ddl.sql and sql/dml state.' });
    } catch (err) {
      res.status(500).json(formatPgError(err));
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Online Shopping System DBMS running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
