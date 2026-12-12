export type StockUnit =
  | 'PCS'
  | 'BOX'
  | 'CRT'
  | 'BOTTLE'
  | 'PACK'
  | 'ROLL'
  | 'LITER'
  | string;

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: StockUnit;
  minStock: number;
  currentQuantity: number;
  previousQuantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReportItem {
  productId: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  previousQuantity: number;
  currentQuantity: number;
  delta: number;
}

export interface WeeklyReportSummary {
  totalItems: number;
  availableItems: number;
  outOfStockItems: number;
  lowStockItems: number;
  totalUnits: number;
}

export interface WeeklyReport {
  id: string;
  weekNumber: number;
  submittedAt: string;
  submittedBy: string;
  notes: string;
  summary: WeeklyReportSummary;
  items: WeeklyReportItem[];
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: 'admin' | 'storekeeper';
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  envPasscodeActive: boolean;
}

export interface StoreBootstrapResponse {
  products: Product[];
  categories: string[];
  reports: WeeklyReport[];
  users: Array<AuthUser & { createdAt: string }>;
}
