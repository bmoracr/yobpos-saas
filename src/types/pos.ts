export interface CategoryDTO {
  id: string;
  name: string;
  color: string;
  _count?: { products: number };
}

export interface ProductVariantDTO {
  id: string;
  productId: string;
  size: string;
  color: string;
  sku: string;
  barcode: string;
  priceOverride: number | null;
  stock: number;
  minStock: number;
  isActive: boolean;
}

export interface ProductDTO {
  id: string;
  categoryId: string | null;
  category: CategoryDTO | null;
  name: string;
  description: string;
  sku: string;
  barcode: string;
  cabysCode: string;
  ivaRate: number;
  ivaTariffCode: string;
  unitOfMeasure: string;
  allowDecimalQty: boolean;
  hasVariants: boolean;
  price: number;
  cost: number;
  stock: number;
  minStock: number;
  isActive: boolean;
  variants: ProductVariantDTO[];
}

export interface SaleItemDTO {
  id: string;
  productId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string;
  cabysCode: string;
  unitOfMeasure: string;
  quantity: number;
  returnedQty?: number;
  unitPrice: number;
  discount: number;
  ivaRate: number;
  ivaTariffCode: string;
  netAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface SalePaymentDTO {
  id: string;
  methodCode: string;
  methodLabel: string;
  amountCrc: number;
  receivedCurrency: string;
  receivedAmount: number;
  reference: string | null;
}

export interface CreditNoteDTO {
  id: string;
  consecutive: string;
  clave: string;
  reason: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  isPartial?: boolean;
  haciendaStatus: string;
  xmlPayload: string;
  createdAt: string;
}

export interface SaleDTO {
  id: string;
  docType: string;
  docTypeCode: string;
  consecutive: string;
  clave: string;
  haciendaStatus: string;
  xmlPayload: string;
  customerName: string;
  customerIdType: string;
  customerTaxId: string;
  customerEmail: string;
  customerActivity: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  currency: string;
  exchangeRate: number;
  changeGiven: number;
  status: string;
  createdAt: string;
  user: { id: string; name: string };
  items: SaleItemDTO[];
  payments: SalePaymentDTO[];
  creditNotes?: CreditNoteDTO[];
}

export interface TenantDTO {
  id: string;
  name: string;
  legalName: string;
  businessType: string;
  idType: string;
  taxId: string;
  economicActivity: string;
  email: string;
  phone: string;
  sinpePhone: string;
  province: string;
  canton: string;
  district: string;
  address: string;
  usdExchangeRate: number;
  haciendaMode: string;
  branchCode: string;
  terminalCode: string;
  brandColor: string;
  logoInitials: string;
  logoUrl: string;
  receiptFooter: string;
}

export interface SubscriptionDTO {
  id: string;
  planCode: string;
  status: string;
  priceCrc: number;
  billingCycle: string;
  paymentProvider: string;
  trialEndsAt: string;
  currentPeriodEnd: string;
  maxUsers: number;
  maxProducts: number;
}
