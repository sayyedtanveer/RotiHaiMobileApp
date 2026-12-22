export type PartnerOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'accepted_by_chef'
  | 'preparing'
  | 'prepared'
  | 'accepted_by_delivery'
  | 'out_for_delivery'
  | 'delivered'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | string;

export type PartnerOrderItem = {
  id: string;
  name: string;
  price?: number;
  hotelPrice?: number | null;
  quantity: number;
  variantName?: string | null;
  specialInstructions?: string | null;
};

/** Sanitized by GET /api/partner/orders; customer contact and address are omitted by the backend. */
export type PartnerOrder = {
  orderSource?: string;
  id: string;
  customerName: string;
  items: PartnerOrderItem[];
  status: PartnerOrderStatus;
  paymentStatus: 'pending' | 'pending_verification' | 'paid' | 'confirmed' | string;
  createdAt: string | Date;
  partnerTotal?: number;
  total?: number;
  requiresChefConfirmation?: boolean;
  isReassigned?: boolean;
  deliveryTime?: string | null;
  deliveryDate?: string | null;
  deliverySlotId?: string | null;
  pickedUpAt?: string | Date | null;
  preparedAt?: string | Date | null;
  deliveryAcceptedAt?: string | Date | null;
  assignedTo?: string | null;
  deliveryPersonName?: string | null;
  hybridDeliveryVersion?: 1;
};

export type PartnerDeliveryCommand =
  | { type: 'confirm_hotel' | 'hotel_pickup'; commitmentReference: string }
  | { type: 'request_platform'; reason: string };

export type PartnerManagedAction =
  | { type: 'accept'; deliveryRoute: 'hotel' | 'platform' | 'review' }
  | { type: 'reject'; reason: string }
  | { type: 'ready' }
  | PartnerDeliveryCommand;

export type PartnerDeliveryRevision = {
  expectedRevision: number;
  operationId: string;
};

export type PartnerDeliveryAgreement = {
  effectiveMode: string;
  configuredMode: string;
  configurationEnabled: boolean;
  readiness: 'approved' | 'pending' | 'revoked';
  available: boolean;
  availabilityEventId: string | null;
  blockers: string[];
  agreement: { id: string; version: number; digest: string; effectiveAt: string; acceptedAt: string | null; settlementTerms: string } | null;
  terms: {
    minimumPaise: number | null;
    aboveMinimumPaise: number;
    payout: { belowMinimumPaise: number; slabOverrides: { deliverySettingId: string; amountPaise: number }[] } | null;
    fallback: { ceilingPaise: number | null; sponsor: string; maxShortfallPaise: number } | null;
  } | null;
};
export type PartnerDeliveryAgreementCommand =
  | { action: 'accept'; agreementId: string; digest: string; accepted: true }
  | { action: 'availability'; available: boolean; expectedEventId: string | null; reason: string };

export type PartnerDeliveryState = {
  expectedRevision: number;
  route: 'pending' | 'hotel_pending' | 'hotel_confirmed' | 'platform_offer' | 'platform_assigned' | 'exception' | 'completed' | 'cancelled';
  serverNow?: string;
  foodAcceptedAt: string | null;
  prepared: boolean;
  confirmationDeadline: string | null;
  offerDeadline: string | null;
  confirmedHotel: boolean;
  pickedUpAt: string | null;
  exceptionReason: string | null;
  options: { hotel: boolean; platformFallback: boolean };
  hotelSubtotalPaise: number | null;
  hotelMinimumPaise: number;
  deliveryBlocker?: string | null;
  hotelMinimumMet?: boolean | null;
  hotelCompensationPaise: number | null;
  commitmentReference: string | null;
  entitlement: { status: string; amountPaise: number; reversedPaise: number } | null;
  allowedActions?: {
    acceptFood?: boolean;
    acceptHotel: boolean;
    acceptPlatform: boolean;
    reject: boolean;
    ready: boolean;
    confirmHotel: boolean;
    requestPlatform: boolean;
    hotelPickup: boolean;
  };
};

export type PartnerDashboardMetrics = {
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalRevenue: number;
  unavailableManagedOrderCount?: number;
};

export type PartnerRotiSettings = {
  prepareWindowHours?: number;
};

export type PartnerProduct = {
  categoryId?: string;
  id: string;
  name: string;
  description?: string | null;
  price: number;
  hotelPrice?: number | null;
  isAvailable: boolean;
  fulfillmentMode?: 'inherit' | 'instant' | 'preorder' | string;
  image?: string | null;
};

export type PartnerProfile = {
  id: string;
  username: string;
  email: string;
  profilePictureUrl?: string | null;
  chefId: string;
  chefName: string;
  lastLoginAt?: string | null;
  createdAt?: string | null;
};

export type PartnerSubscriptionAvailability = {
  subscriptionAvailabilityStatus: 'available' | 'unavailable_today' | 'on_leave' | string;
  leaveStartDate?: string | null;
  leaveEndDate?: string | null;
  affectedCount?: number;
  message?: string;
};

export type PartnerSubscriptionDelivery = {
  occurrenceId?: string | null;
  serviceDate?: string;
  deliverySlotId?: string | null;
  assignmentRevision?: string;
  id: string;
  subscriptionId: string;
  customerName?: string;
  planName?: string;
  nextDeliveryDate?: string | Date;
  nextDeliveryTime?: string;
  remainingDeliveries?: number;
  totalDeliveries?: number;
  planItems?: { id?: string; name: string; quantity: number }[];
  status: string;
  isReassigned?: boolean;
  chefName?: string;
};

export type PartnerSubscriptionDeliveriesResponse = {
  todayCount: number;
  preparing: number;
  outForDelivery: number;
  delivered: number;
  deliveries: PartnerSubscriptionDelivery[];
};

export type PartnerIncomeReport = {
  totalIncome: number;
  unavailableManagedOrderCount?: number;
  thisMonth: number;
  lastMonth: number;
  monthlyBreakdown: {
    month: string;
    orders: number;
    revenue: number;
    avgOrderValue: number;
  }[];
  orderBreakdown: {
    orderId: string;
    customerName: string;
    createdAt: string | Date;
    orderIncome: number | null;
    status: string;
  }[];
};

export type PartnerChefStatus = {
  fssaiNumber?: string;
  fssaiVerified?: boolean;
  chefType?: string;
  complianceStatus?: string;
  name?: string;
  isActive?: boolean;
  isCurrentlyOpen?: boolean;
  autoScheduleEnabled?: boolean;
  openingTime?: string | null;
  closingTime?: string | null;
  currentScheduleStatus?: string;
  nextOpeningTime?: string | null;
};

export type PartnerPreorderSettings = {
  nextDayPreorderOpensAt: string;
  lunchEnabled?: boolean;
  lunchMinNoticeHours?: number;
  dinnerEnabled?: boolean;
  dinnerMinNoticeHours?: number;
};
