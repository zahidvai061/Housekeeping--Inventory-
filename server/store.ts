import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { INITIAL_INVENTORY_SEED } from '../src/data/initialInventory.ts';
import type {
  AuthUser,
  Product,
  WeeklyReport,
  WeeklyReportItem,
} from '../src/types.ts';

export interface StoredUser extends AuthUser {
  passwordHash: string; // format: saltHex:derivedKeyHex
  createdAt: string;
}

export interface StoreData {
  version: number;
  users: StoredUser[];
  products: Product[];
  weeklyReports: WeeklyReport[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'housekeeping-store.json');

let writeQueue: Promise<unknown> = Promise.resolve();

function buildSeedProducts(): Product[] {
  const now = new Date().toISOString();
  return INITIAL_INVENTORY_SEED.map((item, idx) => ({
    id: `item-${String(idx + 1).padStart(3, '0')}-${crypto.randomUUID().slice(0, 8)}`,
    name: item.name,
    category: item.category,
    unit: item.unit,
    minStock: item.minStock,
    currentQuantity: 0,
    previousQuantity: 0,
    createdAt: now,
    updatedAt: now,
  }));
}

async function ensureStoreFile(): Promise<StoreData> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      products: Array.isArray(parsed.products) ? parsed.products : buildSeedProducts(),
      weeklyReports: Array.isArray(parsed.weeklyReports) ? parsed.weeklyReports : [],
    };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'ENOENT') {
      const initial: StoreData = {
        version: 1,
        users: [],
        products: buildSeedProducts(),
        weeklyReports: [],
      };
      await atomicWrite(initial);
      return initial;
    }
    throw err;
  }
}

async function atomicWrite(data: StoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${DATA_FILE}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  await fs.rename(tempPath, DATA_FILE);
}

export function withStoreLock<T>(
  mutator: (data: StoreData) => Promise<{ data: StoreData; result: T }> | { data: StoreData; result: T },
): Promise<T> {
  const task = writeQueue.then(async () => {
    const current = await ensureStoreFile();
    const { data: next, result } = await mutator(current);
    await atomicWrite(next);
    return result;
  });
  writeQueue = task.catch(() => undefined);
  return task;
}

export async function readStore(): Promise<StoreData> {
  await writeQueue;
  return ensureStoreFile();
}

export function sanitizeProductInput(input: {
  name?: unknown;
  category?: unknown;
  unit?: unknown;
  minStock?: unknown;
  currentQuantity?: unknown;
}) {
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 120) : '';
  const category =
    typeof input.category === 'string' ? input.category.trim().slice(0, 80) : '';
  const unit =
    typeof input.unit === 'string' ? input.unit.trim().toUpperCase().slice(0, 24) : '';
  const minStockNum = Number(input.minStock);
  const minStock =
    Number.isFinite(minStockNum) && minStockNum >= 0
      ? Math.min(Math.round(minStockNum * 100) / 100, 1_000_000)
      : 0;
  const currentQtyNum = Number(input.currentQuantity);
  const currentQuantity =
    Number.isFinite(currentQtyNum) && currentQtyNum >= 0
      ? Math.min(Math.round(currentQtyNum * 100) / 100, 1_000_000)
      : 0;

  return { name, category, unit, minStock, currentQuantity };
}

export function computeWeeklySummary(items: WeeklyReportItem[]) {
  const totalItems = items.length;
  const availableItems = items.filter((i) => i.currentQuantity > 0).length;
  const outOfStockItems = items.filter((i) => i.currentQuantity === 0).length;
  const lowStockItems = items.filter(
    (i) => i.currentQuantity > 0 && i.currentQuantity <= i.minStock,
  ).length;
  const totalUnits = Math.round(
    items.reduce((sum, i) => sum + i.currentQuantity, 0) * 100,
  ) / 100;

  return {
    totalItems,
    availableItems,
    outOfStockItems,
    lowStockItems,
    totalUnits,
  };
}
