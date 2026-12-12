import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_CATEGORIES } from './src/data/initialInventory.ts';
import type { Product, WeeklyReport, WeeklyReportItem } from './src/types.ts';
import {
  createSessionToken,
  hashPassword,
  isEnvPasscodeActive,
  requireAuth,
  verifyEnvPasscode,
  verifyPassword,
  type AuthRequest,
} from './server/auth.ts';
import {
  computeWeeklySummary,
  readStore,
  sanitizeProductInput,
  withStoreLock,
} from './server/store.ts';

dotenv.config();

const PORT = Number(process.env['PORT'] || 3000);
const IS_PROD = process.env['NODE_ENV'] === 'production';

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

function getOrderedCategories(products: Product[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const cat of DEFAULT_CATEGORIES) {
    seen.add(cat);
    ordered.push(cat);
  }
  for (const p of products) {
    if (p.category && !seen.has(p.category)) {
      seen.add(p.category);
      ordered.push(p.category);
    }
  }
  return ordered;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Auth status (public)
  app.get('/api/auth/status', async (_req, res) => {
    try {
      const store = await readStore();
      const envPasscodeActive = isEnvPasscodeActive();
      const needsSetup = !envPasscodeActive && store.users.length === 0;
      res.json({ needsSetup, envPasscodeActive });
    } catch (err) {
      console.error('Auth status check failed:', err);
      res.status(500).json({ error: 'Unable to check authentication status.' });
    }
  });

  // First-run admin setup (only allowed when env passcode is unset AND zero users exist)
  app.post('/api/auth/setup', async (req, res) => {
    try {
      const displayName =
        typeof req.body?.displayName === 'string'
          ? req.body.displayName.trim().slice(0, 80)
          : '';
      const username =
        typeof req.body?.username === 'string'
          ? req.body.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40)
          : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!displayName || !username || password.length < 4) {
        res.status(400).json({
          error: 'Display name, username, and password (at least 4 characters) are required.',
        });
        return;
      }

      const result = await withStoreLock((store) => {
        if (isEnvPasscodeActive() || store.users.length > 0) {
          throw new Error('SETUP_ALREADY_CLAIMED');
        }
        const now = new Date().toISOString();
        const userRecord = {
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          username,
          displayName,
          role: 'admin' as const,
          passwordHash: hashPassword(password),
          createdAt: now,
        };
        const nextStore = {
          ...store,
          users: [userRecord],
        };
        const publicUser = {
          id: userRecord.id,
          username: userRecord.username,
          displayName: userRecord.displayName,
          role: userRecord.role,
        };
        return { data: nextStore, result: publicUser };
      });

      const token = createSessionToken(result);
      res.status(201).json({ user: result, token });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'SETUP_ALREADY_CLAIMED') {
        res.status(409).json({
          error: 'Storekeeper account has already been set up. Please sign in.',
        });
        return;
      }
      console.error('Setup failed:', err);
      res.status(500).json({ error: 'Failed to create storekeeper account.' });
    }
  });

  // Sign in (username + password, or staff name + STORE_ACCESS_PASSCODE when env passcode active)
  app.post('/api/auth/login', async (req, res) => {
    try {
      const usernameRaw =
        typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';

      if (!usernameRaw || !password) {
        res.status(400).json({ error: 'Username and password are required.' });
        return;
      }

      const store = await readStore();
      const normalized = usernameRaw.toLowerCase();

      // Check registered users first
      const matched = store.users.find((u) => u.username.toLowerCase() === normalized);
      if (matched && verifyPassword(password, matched.passwordHash)) {
        const publicUser = {
          id: matched.id,
          username: matched.username,
          displayName: matched.displayName,
          role: matched.role,
        };
        res.json({ user: publicUser, token: createSessionToken(publicUser) });
        return;
      }

      // Check shared environment passcode if configured
      if (isEnvPasscodeActive() && verifyEnvPasscode(password)) {
        const publicUser = {
          id: `env-${normalized.replace(/[^a-z0-9]/g, '') || 'staff'}`,
          username: normalized,
          displayName: usernameRaw,
          role: 'admin' as const,
        };
        res.json({ user: publicUser, token: createSessionToken(publicUser) });
        return;
      }

      res.status(401).json({ error: 'Invalid credentials. Please verify and try again.' });
    } catch (err) {
      console.error('Login failed:', err);
      res.status(500).json({ error: 'Sign-in failed. Please try again.' });
    }
  });

  // Verify current session
  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.user });
  });

  // Add staff account (admin only)
  app.post('/api/users', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Only Executive Housekeepers / Admins can add staff accounts.' });
        return;
      }
      const displayName =
        typeof req.body?.displayName === 'string'
          ? req.body.displayName.trim().slice(0, 80)
          : '';
      const username =
        typeof req.body?.username === 'string'
          ? req.body.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40)
          : '';
      const password =
        typeof req.body?.password === 'string' ? req.body.password : '';
      const role = req.body?.role === 'admin' ? 'admin' : 'storekeeper';

      if (!displayName || !username || password.length < 4) {
        res.status(400).json({
          error: 'Staff name, username, and password (at least 4 characters) are required.',
        });
        return;
      }

      const created = await withStoreLock((store) => {
        if (store.users.some((u) => u.username.toLowerCase() === username)) {
          throw new Error('DUPLICATE_USERNAME');
        }
        const now = new Date().toISOString();
        const userRecord = {
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          username,
          displayName,
          role: role as 'admin' | 'storekeeper',
          passwordHash: hashPassword(password),
          createdAt: now,
        };
        return {
          data: { ...store, users: [...store.users, userRecord] },
          result: {
            id: userRecord.id,
            username: userRecord.username,
            displayName: userRecord.displayName,
            role: userRecord.role,
            createdAt: userRecord.createdAt,
          },
        };
      });

      res.status(201).json({ user: created });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'DUPLICATE_USERNAME') {
        res.status(409).json({ error: 'That username already exists.' });
        return;
      }
      console.error('Create user failed:', err);
      res.status(500).json({ error: 'Failed to create staff account.' });
    }
  });

  // Bootstrap store state
  app.get('/api/store', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const store = await readStore();
      res.json({
        products: store.products,
        categories: getOrderedCategories(store.products),
        reports: [...store.weeklyReports].sort(
          (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
        ),
        users: store.users.map((u) => ({
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          role: u.role,
          createdAt: u.createdAt,
        })),
      });
    } catch (err) {
      console.error('Failed to load store data:', err);
      res.status(500).json({ error: 'Failed to load store inventory.' });
    }
  });

  // Create product
  app.post('/api/products', requireAuth, async (req: AuthRequest, res) => {
    try {
      const clean = sanitizeProductInput(req.body ?? {});
      if (!clean.name || !clean.category || !clean.unit) {
        res.status(400).json({ error: 'Product name, category, and unit are required.' });
        return;
      }

      const product = await withStoreLock((store) => {
        const duplicate = store.products.some(
          (p) => p.name.toLowerCase() === clean.name.toLowerCase(),
        );
        if (duplicate) {
          throw new Error('DUPLICATE_PRODUCT');
        }
        const now = new Date().toISOString();
        const created: Product = {
          id: `item-${crypto.randomUUID().slice(0, 10)}`,
          name: clean.name,
          category: clean.category,
          unit: clean.unit,
          minStock: clean.minStock,
          currentQuantity: clean.currentQuantity,
          previousQuantity: clean.currentQuantity,
          createdAt: now,
          updatedAt: now,
        };
        return {
          data: { ...store, products: [...store.products, created] },
          result: created,
        };
      });

      res.status(201).json({ product });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'DUPLICATE_PRODUCT') {
        res.status(409).json({ error: 'A product with this name already exists.' });
        return;
      }
      console.error('Create product failed:', err);
      res.status(500).json({ error: 'Failed to add product.' });
    }
  });

  // Update product (rename, recategorize, unit, minStock, optional quantity adjustment)
  app.patch('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params['id'] || '');
      const clean = sanitizeProductInput(req.body ?? {});
      if (!clean.name || !clean.category || !clean.unit) {
        res.status(400).json({ error: 'Product name, category, and unit are required.' });
        return;
      }

      const updated = await withStoreLock((store) => {
        const idx = store.products.findIndex((p) => p.id === id);
        if (idx === -1) {
          throw new Error('NOT_FOUND');
        }
        const duplicate = store.products.some(
          (p) => p.id !== id && p.name.toLowerCase() === clean.name.toLowerCase(),
        );
        if (duplicate) {
          throw new Error('DUPLICATE_PRODUCT');
        }
        const existing = store.products[idx];
        const hasQtyOverride =
          req.body?.currentQuantity !== undefined &&
          Number.isFinite(Number(req.body.currentQuantity));

        const nextProduct: Product = {
          ...existing,
          name: clean.name,
          category: clean.category,
          unit: clean.unit,
          minStock: clean.minStock,
          currentQuantity: hasQtyOverride ? clean.currentQuantity : existing.currentQuantity,
          updatedAt: new Date().toISOString(),
        };
        const nextProducts = [...store.products];
        nextProducts[idx] = nextProduct;
        return {
          data: { ...store, products: nextProducts },
          result: nextProduct,
        };
      });

      res.json({ product: updated });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      if (err instanceof Error && err.message === 'DUPLICATE_PRODUCT') {
        res.status(409).json({ error: 'Another product already uses that name.' });
        return;
      }
      console.error('Update product failed:', err);
      res.status(500).json({ error: 'Failed to update product.' });
    }
  });

  // Delete product from master inventory (never touches immutable historical reports)
  app.delete('/api/products/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params['id'] || '');
      await withStoreLock((store) => {
        const exists = store.products.some((p) => p.id === id);
        if (!exists) {
          throw new Error('NOT_FOUND');
        }
        return {
          data: {
            ...store,
            products: store.products.filter((p) => p.id !== id),
          },
          result: true,
        };
      });
      res.json({ deleted: true });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      console.error('Delete product failed:', err);
      res.status(500).json({ error: 'Failed to delete product.' });
    }
  });

  // Submit weekly inventory count (immutable append-only history record)
  app.post('/api/weekly-reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const notes =
        typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';

      const submittedMap = new Map<string, number>();
      for (const entry of rawItems) {
        if (entry && typeof entry.productId === 'string') {
          const num = Number(entry.quantity);
          if (!Number.isFinite(num) || num < 0 || num > 1_000_000) {
            res.status(400).json({ error: 'All quantities must be valid numbers >= 0.' });
            return;
          }
          submittedMap.set(entry.productId, Math.round(num * 100) / 100);
        }
      }

      const report = await withStoreLock((store) => {
        if (store.products.length === 0) {
          throw new Error('NO_PRODUCTS');
        }
        const now = new Date().toISOString();
        const nextWeekNumber =
          store.weeklyReports.reduce((max, r) => Math.max(max, r.weekNumber), 0) + 1;

        const reportItems: WeeklyReportItem[] = [];
        const updatedProducts: Product[] = store.products.map((product) => {
          const prevQty = product.currentQuantity;
          const nextQty = submittedMap.has(product.id)
            ? submittedMap.get(product.id)!
            : product.currentQuantity;
          const delta = Math.round((nextQty - prevQty) * 100) / 100;

          reportItems.push({
            productId: product.id,
            name: product.name,
            category: product.category,
            unit: product.unit,
            minStock: product.minStock,
            previousQuantity: prevQty,
            currentQuantity: nextQty,
            delta,
          });

          return {
            ...product,
            previousQuantity: prevQty,
            currentQuantity: nextQty,
            updatedAt: now,
          };
        });

        const newReport: WeeklyReport = {
          id: `rep-${crypto.randomUUID().slice(0, 10)}`,
          weekNumber: nextWeekNumber,
          submittedAt: now,
          submittedBy: req.user?.displayName || 'Storekeeper',
          notes,
          summary: computeWeeklySummary(reportItems),
          items: reportItems,
        };

        return {
          data: {
            ...store,
            products: updatedProducts,
            weeklyReports: [...store.weeklyReports, newReport],
          },
          result: newReport,
        };
      });

      res.status(201).json({ report });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NO_PRODUCTS') {
        res.status(400).json({ error: 'Cannot submit a weekly count with an empty catalog.' });
        return;
      }
      console.error('Submit weekly report failed:', err);
      res.status(500).json({ error: 'Failed to save weekly inventory report.' });
    }
  });

  // Export master inventory CSV (Excel-compatible UTF-8 BOM)
  app.get('/api/export/inventory.csv', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const store = await readStore();
      const csv = formatCsv(
        ['Item Name', 'Category', 'Unit', 'Current Qty', 'Previous Qty', 'Change', 'Min Stock', 'Status', 'Last Updated'],
        store.products.map((p) => {
          const status =
            p.currentQuantity === 0
              ? 'OUT OF STOCK'
              : p.currentQuantity <= p.minStock
                ? 'LOW STOCK'
                : 'AVAILABLE';
          return [
            p.name,
            p.category,
            p.unit,
            p.currentQuantity,
            p.previousQuantity,
            Math.round((p.currentQuantity - p.previousQuantity) * 100) / 100,
            p.minStock,
            status,
            p.updatedAt,
          ];
        }),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="housekeeping-master-inventory-${new Date().toISOString().slice(0, 10)}.csv"`,
      );
      res.send(csv);
    } catch (err) {
      console.error('Export inventory CSV failed:', err);
      res.status(500).json({ error: 'Failed to export inventory CSV.' });
    }
  });

  // Export specific weekly report CSV
  app.get('/api/export/reports/:id.csv', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = String(req.params['id'] || '');
      const store = await readStore();
      const report = store.weeklyReports.find((r) => r.id === id);
      if (!report) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }
      const available = report.items.filter((i) => i.currentQuantity > 0);
      const outOfStock = report.items.filter((i) => i.currentQuantity === 0);
      const ordered = [...available, ...outOfStock];

      const csv = formatCsv(
        ['Section', 'Item Name', 'Category', 'Quantity', 'Unit', 'Previous Qty', 'Change', 'Min Stock'],
        ordered.map((item) => [
          item.currentQuantity > 0 ? 'AVAILABLE STOCK' : 'OUT OF STOCK',
          item.name,
          item.category,
          item.currentQuantity,
          item.unit,
          item.previousQuantity,
          item.delta,
          item.minStock,
        ]),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="housekeeping-week-${report.weekNumber}-${report.submittedAt.slice(0, 10)}.csv"`,
      );
      res.send(csv);
    } catch (err) {
      console.error('Export report CSV failed:', err);
      res.status(500).json({ error: 'Failed to export weekly report CSV.' });
    }
  });

  // Download full JSON backup (never includes password hashes)
  app.get('/api/backup', requireAuth, async (_req: AuthRequest, res) => {
    try {
      const store = await readStore();
      const backupPayload = {
        exportedAt: new Date().toISOString(),
        application: 'Housekeeping Store Management',
        version: store.version,
        products: store.products,
        weeklyReports: store.weeklyReports,
      };
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="housekeeping-store-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      res.send(JSON.stringify(backupPayload, null, 2));
    } catch (err) {
      console.error('Backup export failed:', err);
      res.status(500).json({ error: 'Failed to create backup.' });
    }
  });

  // Restore backup (validates schema, preserves existing historical reports + auth accounts)
  app.post('/api/backup/restore', requireAuth, async (req: AuthRequest, res) => {
    try {
      const incomingProducts = req.body?.products;
      const incomingReports = req.body?.weeklyReports;
      if (!Array.isArray(incomingProducts) || !Array.isArray(incomingReports)) {
        res.status(400).json({ error: 'Invalid backup file format.' });
        return;
      }

      const validatedProducts: Product[] = [];
      for (const raw of incomingProducts) {
        const clean = sanitizeProductInput(raw ?? {});
        if (!clean.name || !clean.category || !clean.unit) continue;
        validatedProducts.push({
          id:
            typeof raw?.id === 'string' && raw.id.trim()
              ? raw.id.trim().slice(0, 64)
              : `item-${crypto.randomUUID().slice(0, 10)}`,
          name: clean.name,
          category: clean.category,
          unit: clean.unit,
          minStock: clean.minStock,
          currentQuantity: clean.currentQuantity,
          previousQuantity: Number.isFinite(Number(raw?.previousQuantity))
            ? Math.max(0, Number(raw.previousQuantity))
            : clean.currentQuantity,
          createdAt:
            typeof raw?.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
          updatedAt:
            typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
        });
      }

      if (validatedProducts.length === 0) {
        res.status(400).json({ error: 'Backup contains no valid products.' });
        return;
      }

      const validatedReports: WeeklyReport[] = [];
      for (const rawRep of incomingReports) {
        if (!rawRep || typeof rawRep.id !== 'string' || !Array.isArray(rawRep.items)) {
          continue;
        }
        const items: WeeklyReportItem[] = rawRep.items
          .filter((i: unknown) => Boolean(i && typeof i === 'object'))
          .map((i: Record<string, unknown>) => {
            const curr = Math.max(0, Number(i['currentQuantity']) || 0);
            const prev = Math.max(0, Number(i['previousQuantity']) || 0);
            return {
              productId: String(i['productId'] || ''),
              name: String(i['name'] || 'Item').slice(0, 120),
              category: String(i['category'] || 'General').slice(0, 80),
              unit: String(i['unit'] || 'PCS').slice(0, 24),
              minStock: Math.max(0, Number(i['minStock']) || 0),
              previousQuantity: prev,
              currentQuantity: curr,
              delta: Math.round((curr - prev) * 100) / 100,
            };
          });
        validatedReports.push({
          id: rawRep.id.slice(0, 64),
          weekNumber: Math.max(1, Number(rawRep.weekNumber) || validatedReports.length + 1),
          submittedAt:
            typeof rawRep.submittedAt === 'string'
              ? rawRep.submittedAt
              : new Date().toISOString(),
          submittedBy:
            typeof rawRep.submittedBy === 'string'
              ? rawRep.submittedBy.slice(0, 80)
              : 'Storekeeper',
          notes: typeof rawRep.notes === 'string' ? rawRep.notes.slice(0, 500) : '',
          summary: computeWeeklySummary(items),
          items,
        });
      }

      await withStoreLock((store) => {
        // Merge existing historical reports so historical records are never deleted
        const reportById = new Map<string, WeeklyReport>();
        for (const rep of store.weeklyReports) {
          reportById.set(rep.id, rep);
        }
        for (const rep of validatedReports) {
          if (!reportById.has(rep.id)) {
            reportById.set(rep.id, rep);
          }
        }
        return {
          data: {
            ...store,
            products: validatedProducts,
            weeklyReports: Array.from(reportById.values()),
          },
          result: true,
        };
      });

      res.json({
        restored: true,
        productCount: validatedProducts.length,
        reportCount: validatedReports.length,
      });
    } catch (err) {
      console.error('Backup restore failed:', err);
      res.status(500).json({ error: 'Failed to restore backup file.' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Housekeeping Store Management server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
