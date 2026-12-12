export interface SeedProduct {
  name: string;
  category: string;
  unit: string;
  minStock: number;
}

export const DEFAULT_CATEGORIES = [
  'Cleaning Chemicals',
  'Guest Room Amenities',
  'Pantry & Beverage Supplies',
  'Cleaning Equipment',
  'General Supplies & Safety',
] as const;

export const STANDARD_UNITS = [
  'PCS',
  'BOX',
  'CRT',
  'BOTTLE',
  'PACK',
  'ROLL',
  'LITER',
] as const;

export const INITIAL_INVENTORY_SEED: SeedProduct[] = [
  // Category 1: Cleaning Chemicals (12)
  { name: 'R1', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'R2', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'R3', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'R4', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'R7', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'Sprint Flower', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'Oxivir Excel', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'Carpet Shampoo', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'Soft Care', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'Feetclean', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },
  { name: 'Fairy', category: 'Cleaning Chemicals', unit: 'BOTTLE', minStock: 6 },
  { name: 'Good Sense', category: 'Cleaning Chemicals', unit: 'LITER', minStock: 5 },

  // Category 2: Guest Room Amenities (14)
  { name: 'Shampoo', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Hand & Body Wash', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Body Lotion', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Laundry Bag', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Shaving Kit', category: 'Guest Room Amenities', unit: 'PCS', minStock: 30 },
  { name: 'Comb', category: 'Guest Room Amenities', unit: 'PCS', minStock: 30 },
  { name: 'Shower Cap', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Vanity Kit', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Sewing Kit', category: 'Guest Room Amenities', unit: 'PCS', minStock: 30 },
  { name: 'Loofah', category: 'Guest Room Amenities', unit: 'PCS', minStock: 30 },
  { name: 'Slippers', category: 'Guest Room Amenities', unit: 'PCS', minStock: 40 },
  { name: 'Sanitary Bag', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Dental Kit', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },
  { name: 'Water Tag', category: 'Guest Room Amenities', unit: 'PCS', minStock: 50 },

  // Category 3: Pantry & Beverage Supplies (7)
  { name: 'Creamer', category: 'Pantry & Beverage Supplies', unit: 'BOX', minStock: 5 },
  { name: 'Coffee', category: 'Pantry & Beverage Supplies', unit: 'BOX', minStock: 5 },
  { name: 'Red Tea', category: 'Pantry & Beverage Supplies', unit: 'BOX', minStock: 5 },
  { name: 'Green Tea', category: 'Pantry & Beverage Supplies', unit: 'BOX', minStock: 5 },
  { name: 'Brown Sugar', category: 'Pantry & Beverage Supplies', unit: 'BOX', minStock: 5 },
  { name: 'White Sugar', category: 'Pantry & Beverage Supplies', unit: 'BOX', minStock: 5 },
  { name: 'Wooden Sticks', category: 'Pantry & Beverage Supplies', unit: 'PACK', minStock: 5 },

  // Category 4: Cleaning Equipment (11)
  { name: 'File / Folder', category: 'Cleaning Equipment', unit: 'PCS', minStock: 3 },
  { name: 'WC Ball', category: 'Cleaning Equipment', unit: 'PCS', minStock: 4 },
  { name: 'Mop', category: 'Cleaning Equipment', unit: 'PCS', minStock: 4 },
  { name: 'Small Wiper', category: 'Cleaning Equipment', unit: 'PCS', minStock: 4 },
  { name: 'Microfiber Flat Mop', category: 'Cleaning Equipment', unit: 'PCS', minStock: 6 },
  { name: 'Large Wiper', category: 'Cleaning Equipment', unit: 'PCS', minStock: 3 },
  { name: 'Spray Bottle (Chemical)', category: 'Cleaning Equipment', unit: 'BOTTLE', minStock: 6 },
  { name: 'Big Bottles (Shampoo/Body Wash)', category: 'Cleaning Equipment', unit: 'BOTTLE', minStock: 6 },
  { name: 'Hard Brush (Escalator Cleaning)', category: 'Cleaning Equipment', unit: 'PCS', minStock: 2 },
  { name: 'Large Wiper Stick', category: 'Cleaning Equipment', unit: 'PCS', minStock: 3 },
  { name: 'Coaster', category: 'Cleaning Equipment', unit: 'PACK', minStock: 5 },

  // Category 5: General Supplies & Safety (5)
  { name: 'Auto Cut Tissue', category: 'General Supplies & Safety', unit: 'ROLL', minStock: 12 },
  { name: 'Large Garbage Bags', category: 'General Supplies & Safety', unit: 'ROLL', minStock: 10 },
  { name: 'Small Garbage Bags', category: 'General Supplies & Safety', unit: 'ROLL', minStock: 10 },
  { name: 'Hand Gloves', category: 'General Supplies & Safety', unit: 'BOX', minStock: 6 },
  { name: 'Face Masks', category: 'General Supplies & Safety', unit: 'BOX', minStock: 5 },
];
