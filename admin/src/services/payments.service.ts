import { apiFetch } from './api';

export type IosSubscriptionFilter =
  | 'pending_activation'
  | 'approved'
  | 'rejected'
  | 'unpaid'
  | 'all';

export interface IosSubscriptionUser {
  _id: string;
  username?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  subscriptionExpiresAt?: string | null;
  subscriptionPlanLabel?: string | null;
  assistanceExpiresAt?: string | null;
  assistancePlanLabel?: string | null;
  hasAllContactsUnlocked?: boolean;
}

export interface IosSubscriptionAdminActor {
  _id: string;
  username?: string;
  email?: string;
}

export interface IosSubscriptionItem {
  _id: string;
  ref: string;
  amount: number;
  operator: string;
  papiPaymentMethod?: string | null;
  phoneNumber?: string;
  status: 'pending' | 'confirmed' | 'refused' | 'redone' | 'failed';
  category: 'agency_assistance' | 'time_subscription';
  assistancePlanId?: string | null;
  assistanceDurationHours?: number | null;
  assistanceExpiresAt?: string | null;
  subscriptionExpiresAt?: string | null;
  subscriptionDurationHours?: number | null;
  planLabel: string;
  adminActivationStatus?: 'pending' | 'approved' | 'rejected' | null;
  effectiveAdminStatus: 'pending' | 'approved' | 'rejected' | 'unpaid';
  adminActivatedAt?: string | null;
  adminActivatedBy?: IosSubscriptionAdminActor | null;
  adminNote?: string | null;
  failureReason?: string | null;
  created_at: string;
  user?: IosSubscriptionUser | null;
}

export interface IosSubscriptionStats {
  pendingActivationCount: number;
  approvedCount: number;
  rejectedCount: number;
  unpaidCount: number;
  approvedTodayCount: number;
  totalConfirmedRevenueMga: number;
}

export interface IosSubscriptionListResponse {
  items: IosSubscriptionItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  stats: IosSubscriptionStats;
}

export interface ApproveIosSubscriptionResponse {
  success: boolean;
  payment: IosSubscriptionItem | null;
  user: IosSubscriptionUser | null;
  subscriptionExpiresAt: string;
  subscriptionPlanLabel: string;
}

export const adminPaymentsService = {
  async listIosSubscriptions(params: {
    filter?: IosSubscriptionFilter;
    search?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<IosSubscriptionListResponse> {
    const query: Record<string, string> = {};
    if (params.filter) query.filter = params.filter;
    if (params.search?.trim()) query.search = params.search.trim();
    if (params.page) query.page = String(params.page);
    if (params.limit) query.limit = String(params.limit);

    return apiFetch<IosSubscriptionListResponse>(
      '/admin/payments/ios-subscriptions',
      { params: query },
    );
  },

  async getPendingCount(): Promise<{ pendingActivationCount: number }> {
    return apiFetch<{ pendingActivationCount: number }>(
      '/admin/payments/ios-subscriptions/pending-count',
    );
  },

  async approve(
    paymentId: string,
    payload?: { durationHours?: number; note?: string },
  ): Promise<ApproveIosSubscriptionResponse> {
    return apiFetch<ApproveIosSubscriptionResponse>(
      `/admin/payments/ios-subscriptions/${encodeURIComponent(paymentId)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      },
    );
  },

  async reject(
    paymentId: string,
    payload?: { note?: string },
  ): Promise<{ success: boolean; payment: IosSubscriptionItem | null }> {
    return apiFetch<{ success: boolean; payment: IosSubscriptionItem | null }>(
      `/admin/payments/ios-subscriptions/${encodeURIComponent(paymentId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      },
    );
  },

  async revoke(
    paymentId: string,
    payload?: { note?: string },
  ): Promise<{ success: boolean; payment: IosSubscriptionItem | null }> {
    return apiFetch<{ success: boolean; payment: IosSubscriptionItem | null }>(
      `/admin/payments/ios-subscriptions/${encodeURIComponent(paymentId)}/revoke`,
      {
        method: 'POST',
        body: JSON.stringify(payload || {}),
      },
    );
  },

  async syncWithPapi(ref: string): Promise<{ status: string; ref: string }> {
    return apiFetch<{ status: string; ref: string }>(
      `/admin/payments/ios-subscriptions/${encodeURIComponent(ref)}/sync`,
      {
        method: 'POST',
      },
    );
  },
};
