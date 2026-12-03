export type StockStatus = 'In Stock' | 'Low Stock' | 'Pre-Order' | 'Out of Stock';
export type PositioningTier = 'Good' | 'Better' | 'Best';
export type ViewMode = 'sales' | 'customer';
export type UserRole = 'pending' | 'rejected' | 'grosir' | 'end_user' | 'customer' | 'sales';
export type OrderStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';

export interface Product {
  id?: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  imageUrl: string;
  specification: string;
  compatibility: string;
  sellingPoint1: string;
  sellingPoint2: string;
  sellingPoint3: string;
  /** Dealer cost. Loaded only into admin memory from productAdmin/{id}. Not stored on products. */
  wholesalePrice?: number;
  suggestedRetailPrice: number; // HET used as the authoritative checkout price
  stockStatus: StockStatus;
  positioning: PositioningTier;
  targetCustomer: string;
  isProductFocus: boolean;
  isBestSeller: boolean;
  crossSellNotes: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductFilterState {
  searchQuery: string;
  category: string;
  brand: string;
  minPrice: number | null;
  maxPrice: number | null;
  stockStatus: string;
  isProductFocus: boolean | null;
  isBestSeller: boolean | null;
  promoOnly: boolean;
  positioning: string;
  compatibilityVehicle: string;
  sortBy: 'featured' | 'price-asc' | 'price-desc' | 'name-asc' | 'margin-desc';
}

export interface CanvasserProfile {
  name: string;
  email: string;
  role: 'admin' | 'customer';
  territory: string;
  dailyTargetVisit: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  phone?: string;
  /** Tier asked for via /grosir or /eceran. Prices still follow the approved role. */
  requestedRole?: 'grosir' | 'end_user' | '';
  /** Set once at signup. Later share links do not replace it. Admin can reassign. */
  salesRepCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  brand: string;
  imageUrl: string;
  unitPrice: number;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  lineDiscount?: number;
}

export interface Order {
  id?: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: OrderItem[];
  itemCount: number;
  subtotal: number;
  total: number;
  pointsDiscount?: number;
  pointsRedeemed?: number;
  salesRepCode?: string;
  salesRepName?: string;
  status: OrderStatus;
  note?: string;
  createdAt: string;
  updatedAt: string;
}
