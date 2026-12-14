import {
  Order,
  OrderItem,
  OrderStatus,
  PaymentStatus,
  Product,
  User,
  UserRole,
} from '@/types';
import { api } from './client';

export interface OrdersResponse {
  data: Order[];
  total: number;
  page: number;
  limit: number;
}

export interface OrderResponse {
  data: Order;
}

export interface DeliveryRedispatchPreviewResult {
  ok: boolean;
  warehouseId: string;
  warehouseName: string;
  pickupAddress: {
    streetName: string;
    cityName: string;
    latitude: number;
    longitude: number;
    warehouseName?: string;
  };
  currentPickupAddress: {
    streetName: string;
    cityName: string;
    latitude: number;
    longitude: number;
    warehouseName?: string;
  };
  distanceKm: number;
  previousDeliveryTotal: number;
  newDeliveryPrice: number;
  newDeliveryServiceFee: number;
  amountDue: number;
  newDeliveryProvider: {
    providerId: number;
    providerName: string;
    providerLogoUrl?: string;
  };
  newDeliverySpeed: string;
  providerPriceId: string;
  note?: string;
}

export type DeliveryAddressUpdateInput = {
  streetName: string;
  cityName: string;
  latitude: number;
  longitude: number;
  shippingAddress?: string;
};

export interface DeliveryAddressPreviewResult {
  ok: boolean;
  deliveryAddress: {
    streetName: string;
    cityName: string;
    latitude: number;
    longitude: number;
  };
  pickupAddress: {
    streetName: string;
    cityName: string;
    latitude: number;
    longitude: number;
    warehouseName?: string;
  };
  distanceKm: number;
  previousDeliveryTotal: number;
  newDeliveryPrice: number;
  newDeliveryServiceFee: number;
  newDeliveryTotal: number;
  newDeliveryProvider: {
    providerId: number;
    providerName: string;
    providerLogoUrl?: string;
  };
  newDeliverySpeed: string;
  providerPriceId: string;
  note?: string;
}

type ApiOrderItem = {
  /** ObjectId სტრიქონი ან populate-ილი პროდუქტი { _id, name, ... } */
  productId?: unknown;
  productName?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  imageUrl?: string;
  packSize?: string;
};

type ApiOrder = {
  id?: string;
  _id?: { toString(): string };
  userId?: unknown;
  /** მისაინდი საწყობი (Mongo ObjectId) */
  warehouseId?: unknown;
  items: ApiOrderItem[];
  totalAmount: number;
  status: string;
  shippingAddress?: string;
  phoneNumber?: string;
  comment?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
  bogOrderId?: string;
  bogPaymentStatus?: string;
  bogLastCallbackAt?: string | Date;
  bogLastCallbackRaw?: Record<string, unknown>;
  bogProductsRefundAmount?: number;
  bogProductsRefundAt?: string | Date;
  bogProductsRefundActionId?: string;
  bogProductsRefundStatus?: string;
  bogRefundKind?: 'products' | 'full';
  balanceRefundCreditPostedAt?: string | Date;
  balanceRefundCreditKind?: 'products' | 'full';
  balanceRefundCreditDocuments?: Array<{ warehouse: string; uid: string }>;
  balanceRefundCreditPostError?: string;
  balanceRefundCreditPutResponseStatus?: number;
  balanceSalePostedAt?: string | Date;
  balanceSalePostError?: string;
  balanceSalePutResponseAt?: string | Date;
  balanceSalePutResponseStatus?: number;
  balanceSaleDocuments?: Array<{ warehouse: string; uid: string }>;
  balanceWarehouseCreditPostedAt?: string | Date;
  balanceWarehouseCreditDocumentUid?: string;
  balanceWarehouseCreditPostError?: string;
  balanceWarehouseCreditPutResponseStatus?: number;
  deliveryProvider?: {
    providerId: number;
    providerName: string;
    providerLogoUrl?: string;
  };
  deliveryAddress?: {
    streetName: string;
    cityName: string;
    latitude: number;
    longitude: number;
  };
  deliveryPrice?: number;
  deliveryServiceFee?: number;
  deliverySpeed?: string;
  quickshipperOrderId?: string;
  quickshipperStatus?: string;
  quickshipperSentAt?: string | Date;
  pickupAddress?: {
    streetName: string;
    cityName: string;
    latitude: number;
    longitude: number;
    warehouseName?: string;
    phone?: string;
  };
  dispatchWarehouseId?: unknown;
  deliveryRedispatch?: {
    status: 'pending_payment' | 'paid' | 'cancelled';
    previousDeliveryTotal: number;
    newDeliveryPrice: number;
    newDeliveryServiceFee: number;
    amountDue: number;
    newWarehouseId: string;
    newWarehouseName: string;
    newPickupAddress: {
      streetName: string;
      cityName: string;
      latitude: number;
      longitude: number;
    };
    newDeliveryProvider?: {
      providerId: number;
      providerName: string;
      providerLogoUrl?: string;
    };
    newDeliverySpeed?: string;
    distanceKm?: number;
    createdAt?: string | Date;
    paidAt?: string | Date;
    warehouseCreditPostedAt?: string | Date;
    warehouseCreditDocumentUid?: string;
    warehouseCreditPostError?: string;
    balanceDeliverySalePostedAt?: string | Date;
    balanceDeliverySaleDocumentUid?: string;
    balanceDeliverySalePostError?: string;
    balanceDeliverySalePutResponseStatus?: number;
  };
};

function parseDate(raw: string | Date | undefined): Date | undefined {
  if (raw == null) return undefined;
  if (raw instanceof Date) return raw;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** გადახდის სტატუსი UI-სთვის — BOG + შეკვეთის სტატუსი */
function derivePaymentStatus(raw: ApiOrder): PaymentStatus {
  if (raw.bogProductsRefundAt) {
    return PaymentStatus.REFUNDED;
  }
  const bog = (raw.bogPaymentStatus || '').toLowerCase();
  if (bog.includes('refund')) {
    return PaymentStatus.REFUNDED;
  }
  if (['completed', 'success', 'paid', 'captured'].includes(bog)) {
    return PaymentStatus.COMPLETED;
  }
  if (
    ['rejected', 'failed', 'cancelled', 'declined', 'canceled'].some((k) =>
      bog.includes(k),
    )
  ) {
    return PaymentStatus.FAILED;
  }
  const st = (raw.status || '').toLowerCase();
  if (st === 'confirmed' || st === 'shipped' || st === 'delivered') {
    return PaymentStatus.COMPLETED;
  }
  return PaymentStatus.PENDING;
}

function oid(raw: unknown): string {
  if (raw == null) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && 'toString' in raw) {
    return String((raw as { toString(): string }).toString());
  }
  return String(raw);
}

/** Nest OrderStatus → UI OrderStatus */
export function mapBackendOrderStatusToUi(status: string): OrderStatus {
  const s = (status || '').toLowerCase();
  switch (s) {
    case 'pending':
      return OrderStatus.CREATED;
    case 'confirmed':
      return OrderStatus.CONFIRMED;
    case 'shipped':
      return OrderStatus.OUT_FOR_DELIVERY;
    case 'delivered':
      return OrderStatus.DELIVERED;
    case 'cancelled':
      return OrderStatus.CANCELLED;
    default:
      return OrderStatus.CREATED;
  }
}

/** UI → Nest OrderStatus (სქემის enum სტრიქონები) */
export function mapUiOrderStatusToBackend(status: OrderStatus): string {
  switch (status) {
    case OrderStatus.CREATED:
      return 'pending';
    case OrderStatus.CONFIRMED:
    case OrderStatus.PACKED:
      return 'confirmed';
    case OrderStatus.OUT_FOR_DELIVERY:
      return 'shipped';
    case OrderStatus.DELIVERED:
      return 'delivered';
    case OrderStatus.CANCELLED:
    case OrderStatus.FAILED:
      return 'cancelled';
    default:
      return 'pending';
  }
}

function mapPopulatedUser(u: unknown): User | undefined {
  if (!u || typeof u !== 'object') return undefined;
  const o = u as Record<string, unknown>;
  const id = o.id != null ? String(o.id) : oid(o._id);
  if (!id) return undefined;
  return {
    id,
    role: (o.role as User['role']) || UserRole.CONSUMER,
    phoneNumber: String(o.phoneNumber ?? ''),
    email: o.email != null ? String(o.email) : undefined,
    fullName: o.fullName != null ? String(o.fullName) : undefined,
    status: (o.status as User['status']) || 'active',
    createdAt: o.createdAt ? new Date(o.createdAt as string) : new Date(),
    updatedAt: o.updatedAt ? new Date(o.updatedAt as string) : new Date(),
  };
}

/** ხაზიდან: შენახული სახელი ან კატალოგიდან populate-ის name */
function resolveLineProductMeta(it: ApiOrderItem): {
  productId: string;
  displayName: string;
  packSize?: string;
} {
  const raw = it.productId;
  const savedName = it.productName?.trim();
  if (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    ('name' in raw || 'sku' in raw || 'packSize' in raw)
  ) {
    const o = raw as Record<string, unknown>;
    const id = o.id != null ? String(o.id) : oid(o._id);
    const fromCatalog =
      o.name != null ? String(o.name).trim() : '';
    const packFromLine = it.packSize?.trim();
    const packFromCatalog =
      o.packSize != null ? String(o.packSize).trim() : '';
    return {
      productId: id,
      displayName: savedName || fromCatalog || 'პროდუქტი',
      packSize: packFromLine || packFromCatalog || undefined,
    };
  }
  const id = oid(raw);
  return {
    productId: id,
    displayName: savedName || 'პროდუქტი',
    packSize: it.packSize?.trim() || undefined,
  };
}

function stubProduct(
  id: string,
  name: string,
  unitPrice: number,
  packSize?: string,
): Product {
  const now = new Date();
  return {
    id: id || 'unknown',
    productStrengthId: id || 'unknown',
    name,
    price: unitPrice,
    active: true,
    sku: (id || 'sku').slice(0, 24),
    packSize,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeOrderFromApi(raw: ApiOrder): Order {
  const orderId = raw.id || oid(raw._id);
  const populatedUser = mapPopulatedUser(raw.userId);
  const userIdStr =
    populatedUser?.id ||
    (raw.userId && typeof raw.userId === 'object' && raw.userId !== null && '_id' in raw.userId
      ? oid((raw.userId as { _id: unknown })._id)
      : oid(raw.userId));

  const items: OrderItem[] = (raw.items || []).map((it, idx) => {
    const { productId: pid, displayName, packSize: linePack } =
      resolveLineProductMeta(it);
    const lineId = `${orderId}-line-${idx}`;
    const unit = Number(it.unitPrice) || 0;
    return {
      id: lineId,
      orderId,
      productId: pid,
      quantity: Number(it.quantity) || 0,
      priceAtOrderTime: unit,
      product: stubProduct(
        pid || `p-${idx}`,
        displayName,
        unit,
        linePack,
      ),
    };
  });

  const deliveryAddr = raw.shippingAddress?.trim() || '—';
  const cityGuess = deliveryAddr.includes(',')
    ? deliveryAddr.split(',').pop()?.trim()
    : undefined;

  const whRaw = raw.warehouseId;
  const warehouseLocation =
    whRaw != null && typeof whRaw === 'object' && '_id' in (whRaw as object)
      ? oid((whRaw as { _id: unknown })._id)
      : oid(whRaw) || undefined;

  return {
    id: orderId,
    userId: userIdStr,
    user: populatedUser,
    status: mapBackendOrderStatusToUi(raw.status),
    totalAmount: Number(raw.totalAmount) || 0,
    deliveryFee:
      (Number(raw.deliveryPrice) || 0) + (Number(raw.deliveryServiceFee) || 0),
    paymentStatus: derivePaymentStatus(raw),
    deliveryAddress: deliveryAddr,
    deliveryCity: cityGuess || '—',
    deliveryPhone: raw.phoneNumber?.trim() || populatedUser?.phoneNumber || '—',
    warehouseLocation: warehouseLocation || undefined,
    comment: raw.comment?.trim() || undefined,
    bogOrderId:
      typeof raw.bogOrderId === 'string' && raw.bogOrderId.trim()
        ? raw.bogOrderId.trim()
        : undefined,
    bogPaymentStatus:
      typeof raw.bogPaymentStatus === 'string' && raw.bogPaymentStatus.trim()
        ? raw.bogPaymentStatus.trim()
        : undefined,
    bogLastCallbackAt: parseDate(raw.bogLastCallbackAt),
    bogLastCallbackRaw:
      raw.bogLastCallbackRaw &&
      typeof raw.bogLastCallbackRaw === 'object' &&
      !Array.isArray(raw.bogLastCallbackRaw)
        ? raw.bogLastCallbackRaw
        : undefined,
    bogProductsRefundAmount:
      typeof raw.bogProductsRefundAmount === 'number'
        ? raw.bogProductsRefundAmount
        : undefined,
    bogProductsRefundAt: parseDate(raw.bogProductsRefundAt),
    bogProductsRefundActionId:
      typeof raw.bogProductsRefundActionId === 'string'
        ? raw.bogProductsRefundActionId
        : undefined,
    bogProductsRefundStatus:
      typeof raw.bogProductsRefundStatus === 'string'
        ? raw.bogProductsRefundStatus
        : undefined,
    bogRefundKind:
      raw.bogRefundKind === 'products' || raw.bogRefundKind === 'full'
        ? raw.bogRefundKind
        : undefined,
    balanceRefundCreditPostedAt: parseDate(raw.balanceRefundCreditPostedAt),
    balanceRefundCreditKind:
      raw.balanceRefundCreditKind === 'products' ||
      raw.balanceRefundCreditKind === 'full'
        ? raw.balanceRefundCreditKind
        : undefined,
    balanceRefundCreditDocuments: Array.isArray(raw.balanceRefundCreditDocuments)
      ? raw.balanceRefundCreditDocuments.map((d) => ({
          warehouse: String(d.warehouse ?? ''),
          uid: String(d.uid ?? ''),
        }))
      : undefined,
    balanceRefundCreditPostError:
      typeof raw.balanceRefundCreditPostError === 'string'
        ? raw.balanceRefundCreditPostError
        : undefined,
    balanceRefundCreditPutResponseStatus:
      typeof raw.balanceRefundCreditPutResponseStatus === 'number'
        ? raw.balanceRefundCreditPutResponseStatus
        : undefined,
    balanceSalePostedAt: parseDate(raw.balanceSalePostedAt),
    balanceSalePostError:
      typeof raw.balanceSalePostError === 'string'
        ? raw.balanceSalePostError
        : undefined,
    balanceSalePutResponseAt: parseDate(raw.balanceSalePutResponseAt),
    balanceSalePutResponseStatus:
      typeof raw.balanceSalePutResponseStatus === 'number'
        ? raw.balanceSalePutResponseStatus
        : undefined,
    balanceSaleDocuments: Array.isArray(raw.balanceSaleDocuments)
      ? raw.balanceSaleDocuments.map((d) => ({
          warehouse: String(d.warehouse ?? ''),
          uid: String(d.uid ?? ''),
        }))
      : undefined,
    balanceWarehouseCreditPostedAt: parseDate(raw.balanceWarehouseCreditPostedAt),
    balanceWarehouseCreditDocumentUid:
      typeof raw.balanceWarehouseCreditDocumentUid === 'string'
        ? raw.balanceWarehouseCreditDocumentUid
        : undefined,
    balanceWarehouseCreditPostError:
      typeof raw.balanceWarehouseCreditPostError === 'string'
        ? raw.balanceWarehouseCreditPostError
        : undefined,
    balanceWarehouseCreditPutResponseStatus:
      typeof raw.balanceWarehouseCreditPutResponseStatus === 'number'
        ? raw.balanceWarehouseCreditPutResponseStatus
        : undefined,
    deliveryProvider: raw.deliveryProvider,
    deliveryAddress_quickshipper: raw.deliveryAddress,
    deliveryPrice: raw.deliveryPrice,
    deliveryServiceFee: raw.deliveryServiceFee,
    deliverySpeed: raw.deliverySpeed,
    quickshipperOrderId: raw.quickshipperOrderId?.trim() || undefined,
    quickshipperStatus: raw.quickshipperStatus?.trim() || undefined,
    quickshipperSentAt: parseDate(raw.quickshipperSentAt),
    pickupAddress: raw.pickupAddress,
    dispatchWarehouseId: oid(raw.dispatchWarehouseId) || undefined,
    deliveryRedispatch: raw.deliveryRedispatch
      ? {
          ...raw.deliveryRedispatch,
          createdAt: parseDate(raw.deliveryRedispatch.createdAt),
          paidAt: parseDate(raw.deliveryRedispatch.paidAt),
          warehouseCreditPostedAt: parseDate(
            raw.deliveryRedispatch.warehouseCreditPostedAt,
          ),
          balanceDeliverySalePostedAt: parseDate(
            raw.deliveryRedispatch.balanceDeliverySalePostedAt,
          ),
        }
      : undefined,
    createdAt: raw.createdAt ? new Date(raw.createdAt) : new Date(),
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt) : new Date(),
    items,
  };
}

export const ordersApi = {
  // Use the Orders page's status mappings without manufacturing a date for undated rows.
  getDashboardOrders: async (since: number) => {
    const rows = await api.get<ApiOrder[]>('/orders/admin/all');
    if (!Array.isArray(rows)) throw new Error('Invalid orders response');
    return rows.flatMap((row) => {
      const createdAt = parseDate(row.createdAt);
      if (!createdAt || createdAt.getTime() < since) return [];
      return [{
        createdAt,
        status: mapBackendOrderStatusToUi(row.status),
        paymentStatus: derivePaymentStatus(row),
        totalAmount: Number(row.totalAmount),
        deliveryFee: Number(row.deliveryPrice ?? 0) + Number(row.deliveryServiceFee ?? 0),
      }];
    });
  },

  getAll: async (params?: {
    page?: number;
    limit?: number;
    status?: string;
    paymentStatus?: string;
    search?: string;
    warehouseId?: string;
  }): Promise<OrdersResponse> => {
    const raw = await api.get<ApiOrder[]>(`/orders/admin/all`);
    const list = Array.isArray(raw) ? raw : [];
    let mapped = list.map(normalizeOrderFromApi);

    if (params?.status && params.status !== 'all') {
      mapped = mapped.filter((o) => o.status === params.status);
    }
    if (params?.paymentStatus && params.paymentStatus !== 'all') {
      mapped = mapped.filter((o) => o.paymentStatus === params.paymentStatus);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      mapped = mapped.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          (o.user?.fullName?.toLowerCase().includes(q) ?? false) ||
          (o.user?.phoneNumber?.includes(q) ?? false) ||
          (o.user?.email?.toLowerCase().includes(q) ?? false) ||
          o.items.some((it) => it.product?.name?.toLowerCase().includes(q)),
      );
    }
    if (params?.warehouseId) {
      mapped = mapped.filter((o) => o.warehouseLocation === params.warehouseId);
    }

    return {
      data: mapped,
      total: mapped.length,
      page: params?.page ?? 1,
      limit: params?.limit ?? (mapped.length || 1),
    };
  },

  getById: async (id: string): Promise<OrderResponse> => {
    const raw = await api.get<ApiOrder>(
      `/orders/admin/${encodeURIComponent(id)}`,
    );
    return { data: normalizeOrderFromApi(raw) };
  },

  /** საწყობის თანამშრომელი: ერთი შეკვეთა */
  getWarehouseOrderById: async (id: string): Promise<OrderResponse> => {
    const raw = await api.get<ApiOrder>(
      `/orders/warehouse/${encodeURIComponent(id)}`,
    );
    return { data: normalizeOrderFromApi(raw) };
  },

  updateStatus: async (id: string, status: OrderStatus): Promise<OrderResponse> => {
    const backendStatus = mapUiOrderStatusToBackend(status);
    const raw = await api.patch<ApiOrder>(
      `/orders/admin/${encodeURIComponent(id)}`,
      { status: backendStatus },
    );
    return { data: normalizeOrderFromApi(raw) };
  },

  /** ადმინი: შეკვეთის მისაინი კონკრეტულ საწყობზე */
  assignWarehouse: async (
    orderId: string,
    warehouseId: string,
  ): Promise<OrderResponse> => {
    const raw = await api.patch<ApiOrder>(
      `/orders/admin/${encodeURIComponent(orderId)}/assign-warehouse`,
      { warehouseId },
    );
    return { data: normalizeOrderFromApi(raw) };
  },

  /** ადმინი: შეკვეთები ერთი საწყობის მიხედვით */
  getAdminByWarehouse: async (
    warehouseId: string,
  ): Promise<OrdersResponse> => {
    const raw = await api.get<ApiOrder[]>(
      `/orders/admin/by-warehouse/${encodeURIComponent(warehouseId)}`,
    );
    const list = Array.isArray(raw) ? raw : [];
    const mapped = list.map(normalizeOrderFromApi);
    return {
      data: mapped,
      total: mapped.length,
      page: 1,
      limit: mapped.length || 1,
    };
  },

  /** საწყობის თანამშრომელი: ჩემი საწყობის შეკვეთები */
  getMyWarehouseOrders: async (): Promise<OrdersResponse> => {
    const raw = await api.get<ApiOrder[]>(`/orders/assigned-to-me`);
    const list = Array.isArray(raw) ? raw : [];
    const mapped = list.map(normalizeOrderFromApi);
    return {
      data: mapped,
      total: mapped.length,
      page: 1,
      limit: mapped.length || 1,
    };
  },

  /** საწყობის თანამშრომელი: სტატუსის განახლება (მხოლოდ თავისი საწყობის შეკვეთაზე) */
  updateWarehouseOrderStatus: async (
    id: string,
    status: OrderStatus,
  ): Promise<OrderResponse> => {
    const backendStatus = mapUiOrderStatusToBackend(status);
    const raw = await api.patch<ApiOrder>(
      `/orders/warehouse/${encodeURIComponent(id)}/status`,
      { status: backendStatus },
    );
    return { data: normalizeOrderFromApi(raw) };
  },

  cancel: async (id: string, _reason?: string): Promise<OrderResponse> => {
    return ordersApi.updateStatus(id, OrderStatus.CANCELLED);
  },

  /** ადმინი: შეკვეთის გაგზავნა Quickshipper-ზე */
  sendToQuickshipper: async (id: string): Promise<{ ok: boolean; message: string }> => {
    const result = await api.post<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(id)}/send-to-quickshipper`,
      {},
    );
    return result;
  },

  previewDeliveryRedispatch: async (
    orderId: string,
    warehouseId: string,
  ): Promise<DeliveryRedispatchPreviewResult> => {
    return api.post<DeliveryRedispatchPreviewResult>(
      `/orders/admin/${encodeURIComponent(orderId)}/delivery-redispatch/preview`,
      { warehouseId },
    );
  },

  applyDeliveryRedispatch: async (
    orderId: string,
    warehouseId: string,
    providerPriceId?: string,
  ): Promise<{ ok: boolean; message: string; quickshipperCancelled?: boolean }> => {
    return api.post<{ ok: boolean; message: string; quickshipperCancelled?: boolean }>(
      `/orders/admin/${encodeURIComponent(orderId)}/delivery-redispatch/apply`,
      { warehouseId, ...(providerPriceId ? { providerPriceId } : {}) },
    );
  },

  markDeliveryRedispatchPaid: async (
    orderId: string,
  ): Promise<{ ok: boolean; message: string }> => {
    return api.post<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(orderId)}/delivery-redispatch/mark-paid`,
      {},
    );
  },

  previewBogProductsRefund: async (orderId: string) => {
    return api.get<{
      productsAmount: number;
      deliveryTotal: number;
      fullAmount: number;
      deliveryNotRefunded: number;
      canRefund: boolean;
      canRefundProducts: boolean;
      canRefundFull: boolean;
      alreadyRefunded: boolean;
      refundKind: 'products' | 'full' | null;
      bogOrderId: string | null;
    }>(`/orders/admin/${encodeURIComponent(orderId)}/payment/bog/refund-preview`);
  },

  refundBogProducts: async (orderId: string) => {
    return api.post<{
      ok: boolean;
      message: string;
      refundKind?: 'products' | 'full';
      productsRefundAmount?: number;
      deliveryKeptAmount?: number;
      actionId?: string;
    }>(`/orders/admin/${encodeURIComponent(orderId)}/payment/bog/refund-products`, {});
  },

  refundBogFull: async (orderId: string) => {
    return api.post<{
      ok: boolean;
      message: string;
      refundKind?: 'products' | 'full';
      productsRefundAmount?: number;
      deliveryRefundedAmount?: number;
      actionId?: string;
    }>(`/orders/admin/${encodeURIComponent(orderId)}/payment/bog/refund-full`, {});
  },

  retryBalanceSale: async (orderId: string) => {
    return api.post<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(orderId)}/balance/retry-sale`,
      {},
    );
  },

  retryWarehouseCredit: async (orderId: string) => {
    return api.post<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(orderId)}/balance/retry-warehouse-credit`,
      {},
    );
  },

  retryDeliveryBalanceSale: async (orderId: string) => {
    return api.post<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(orderId)}/balance/retry-delivery-sale`,
      {},
    );
  },

  retryRefundBalanceCredit: async (orderId: string) => {
    return api.post<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(orderId)}/balance/retry-refund-credit`,
      {},
    );
  },

  previewDeliveryAddressUpdate: async (
    orderId: string,
    body: DeliveryAddressUpdateInput,
  ): Promise<DeliveryAddressPreviewResult> => {
    return api.post<DeliveryAddressPreviewResult>(
      `/orders/admin/${encodeURIComponent(orderId)}/delivery-address/preview`,
      body,
    );
  },

  applyDeliveryAddressUpdate: async (
    orderId: string,
    body: DeliveryAddressUpdateInput,
  ): Promise<{ ok: boolean; message: string }> => {
    return api.patch<{ ok: boolean; message: string }>(
      `/orders/admin/${encodeURIComponent(orderId)}/delivery-address`,
      body,
    );
  },
};
