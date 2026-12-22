import { apiClient } from './ApiClient';
import type { PartnerChefStatus, PartnerDashboardMetrics, PartnerDeliveryCommand, PartnerDeliveryRevision, PartnerDeliveryState, PartnerIncomeReport, PartnerOrder, PartnerPreorderSettings, PartnerProduct, PartnerProfile, PartnerRotiSettings, PartnerSubscriptionAvailability, PartnerSubscriptionDeliveriesResponse } from './partner.types';
import type { PartnerSubscription, PartnerSubscriptionDeliveryLog } from './subscription.types';

export const partnerApi = {
  commissionInvoices(){
    return apiClient.get<{rows:{id:string;order_id:string;invoice_number:string;gstPaise:number;totalPaise:number}[]}>('/api/partner/business-invoices');
  },
  async getDashboardMetrics() {
    return apiClient.get<PartnerDashboardMetrics>('/api/partner/dashboard/metrics');
  },

  async getOrders() {
    return apiClient.get<PartnerOrder[]>('/api/partner/orders');
  },

  async acceptOrder(orderId: string, delivery?: PartnerDeliveryRevision & { deliveryRoute: 'hotel' | 'platform' | 'review' }, signal?: AbortSignal) {
    const path = `/api/partner/orders/${orderId}/accept`;
    return delivery ? apiClient.post<PartnerOrder>(path, delivery, { signal }) : apiClient.post<PartnerOrder>(path);
  },

  async rejectOrder(orderId: string, reason: string, delivery?: PartnerDeliveryRevision, signal?: AbortSignal) {
    const path = `/api/partner/orders/${orderId}/reject`;
    return delivery ? apiClient.post<PartnerOrder>(path, { reason, ...delivery }, { signal }) : apiClient.post<PartnerOrder>(path, { reason });
  },

  async updateOrderStatus(orderId: string, status: 'preparing' | 'prepared', delivery?: PartnerDeliveryRevision, signal?: AbortSignal) {
    const path = `/api/partner/orders/${orderId}/status`;
    return delivery ? apiClient.patch<PartnerOrder>(path, { status, ...delivery }, { signal }) : apiClient.patch<PartnerOrder>(path, { status });
  },

  async getManagedDelivery(orderId: string, signal?: AbortSignal) {
    return apiClient.get<PartnerDeliveryState>(`/api/partner/orders/${orderId}/hybrid-delivery`, signal ? { signal } : undefined);
  },

  async updateManagedDelivery(orderId: string, command: PartnerDeliveryCommand, delivery: PartnerDeliveryRevision, signal?: AbortSignal) {
    return apiClient.post<PartnerDeliveryState>(`/api/partner/orders/${orderId}/hybrid-delivery`, { ...delivery, command }, signal ? { signal } : undefined);
  },

  async getRotiSettings() {
    return apiClient.get<PartnerRotiSettings>('/api/roti-settings');
  },

  async getCategories() {
    return apiClient.get<{ id: string; name: string }[]>('/api/categories');
  },

  async getProducts() {
    return apiClient.get<PartnerProduct[]>('/api/partner/products');
  },

  async setProductAvailability(productId: string, isAvailable: boolean) {
    return apiClient.patch<PartnerProduct>(`/api/partner/products/${productId}/availability`, { isAvailable });
  },

  async setProductFulfillmentMode(productId: string, fulfillmentMode: 'inherit' | 'instant' | 'preorder') {
    return apiClient.patch<PartnerProduct>(`/api/partner/products/${productId}/fulfillment-mode`, { fulfillmentMode });
  },

  async getDeliveryAgreement() {
    return apiClient.get<import('./partner.types').PartnerDeliveryAgreement>('/api/partner/delivery-agreement');
  },

  async updateDeliveryAgreement(command: import('./partner.types').PartnerDeliveryAgreementCommand) {
    return apiClient.post<import('./partner.types').PartnerDeliveryAgreement>('/api/partner/delivery-agreement', command);
  },

  async getReadiness() {
    return apiClient.get<{ application: { state: string; approvalState: string;
      steps: { requirement: string; status: string }[] } | null }>("/api/partner/onboarding/readiness");
  },

  async getProfile() {
    return apiClient.get<PartnerProfile>('/api/partner/profile');
  },

  async updateProfile(data: { email?: string; profilePictureUrl?: string | null }) {
    return apiClient.put<PartnerProfile>('/api/partner/profile', data);
  },

  async changePassword(currentPassword: string, newPassword: string) {
    return apiClient.put<{ message: string }>('/api/partner/change-password', { currentPassword, newPassword });
  },

  async getChefStatus() {
    return apiClient.get<PartnerChefStatus>('/api/partner/chef');
  },

  async updateChefStatus(manualAction: 'open_now' | 'close_for_today') {
    return apiClient.patch<PartnerChefStatus>('/api/partner/chef/status', { manualAction });
  },

  async getPreorderSettings() {
    return apiClient.get<PartnerPreorderSettings>('/api/partner/preorder-settings');
  },

  async updatePreorderOpeningTime(nextDayPreorderOpensAt: string) {
    return apiClient.patch<PartnerPreorderSettings>('/api/partner/preorder-settings', { nextDayPreorderOpensAt });
  },

  async getSubscriptions() {
    return apiClient.get<PartnerSubscription[]>('/api/partner/subscriptions');
  },

  async getSubscriptionLogs(subscriptionId: string) {
    return apiClient.get<PartnerSubscriptionDeliveryLog[]>(`/api/partner/subscriptions/${subscriptionId}/logs`);
  },

  async getIncomeReport() {
    return apiClient.get<PartnerIncomeReport>('/api/partner/income-report');
  },

  async getSubscriptionDeliveries() {
    return apiClient.get<PartnerSubscriptionDeliveriesResponse>('/api/partner/subscription-deliveries');
  },

  async updateSubscriptionDeliveryStatus(subscriptionId: string, status: 'preparing' | 'prepared', occurrence?: {
    occurrenceId?: string | null; serviceDate?: string; deliverySlotId?: string | null; assignmentRevision?: string;
  }) {
    return apiClient.patch(`/api/partner/subscription-deliveries/${subscriptionId}/status`, { status, ...occurrence });
  },

  async getSubscriptionAvailability() {
    return apiClient.get<PartnerSubscriptionAvailability>('/api/partner/chef/availability');
  },

  async updateSubscriptionAvailability(data: {
    subscriptionAvailabilityStatus: 'available' | 'unavailable_today' | 'on_leave';
    leaveStartDate?: string;
    leaveEndDate?: string;
  }) {
    return apiClient.patch<PartnerSubscriptionAvailability>('/api/partner/chef/availability', data);
  },
};
