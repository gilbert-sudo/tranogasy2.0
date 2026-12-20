import { apiFetch } from './api';

export type AdminUserSegment =
  | 'all'
  | 'new'
  | 'current'
  | 'old_active'
  | 'old_inactive'
  | 'subscribed'
  | 'banned'
  | 'admins'
  | 'shadow';

export type AdminUserSort =
  | 'newest'
  | 'oldest'
  | 'last_active'
  | 'most_spent'
  | 'most_listings';

export type UserLifecycleTag =
  | 'new'
  | 'old_active'
  | 'old_inactive'
  | 'shadow'
  | 'banned';

export type SubscriptionStatus = 'active' | 'expired' | 'none';

export interface UsersAnalyticsSummary {
  totalUsers: number;
  currentUsers: number;
  shadowAccountsCount: number;
  adminCount: number;
  bannedCount: number;
  pushEnabledCount: number;
  newToday: number;
  newLast7d: number;
  newLast30d: number;
  newInPeriod: number;
  newPreviousPeriod: number;
  growthPct: number;
  active24h: number;
  active7d: number;
  active30d: number;
  oldUsersTotal: number;
  oldUsersReturning: number;
  oldUsersInactive: number;
  retentionRatePct: number;
  activeSubscriptionsCount: number;
  activeAssistanceCount: number;
  expiredSubscriptionsCount: number;
  neverSubscribedCount: number;
  payingUsersCount: number;
  totalConfirmedRevenueMga: number;
  periodRevenueMga: number;
  totalListingsByRealUsers: number;
  realUsersWithListings: number;
  totalFavorites: number;
  totalComments: number;
  totalNotifications: number;
}

export interface UsersDailyPoint {
  date: string;
  label: string;
  weekday: string;
  newUsers: number;
  activeUsers: number;
  returningOldUsers: number;
  cumulativeUsers: number;
  confirmedPayments: number;
  revenueMga: number;
}

export interface UsersAgeCohort {
  key: string;
  label: string;
  total: number;
  active30d: number;
  subscribed: number;
}

export interface UsersBreakdownItem {
  key: string;
  label: string;
  value: number;
  color: string;
}

export interface UsersAnalyticsResponse {
  periodDays: number;
  generatedAt: string;
  summary: UsersAnalyticsSummary;
  dailySeries: UsersDailyPoint[];
  ageCohorts: UsersAgeCohort[];
  lifecycleBreakdown: UsersBreakdownItem[];
  subscriptionBreakdown: UsersBreakdownItem[];
  topLocations: Array<{ name: string; count: number }>;
}

export interface AdminUserListItem {
  _id: string;
  username: string;
  phone: string | null;
  email: string | null;
  avatar: string | null;
  location: string | null;
  role: string;
  origin: 'organic' | 'facebook_scraper';
  isShadowAccount: boolean;
  banned: boolean;
  banReason: string | null;
  created_at: string | null;
  lastConnectedAt: string | null;
  lifecycleTag: UserLifecycleTag;
  hasPushTokens: boolean;
  fcmTokenCount: number;
  hasAllContactsUnlocked: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlanLabel: string | null;
  subscriptionExpiresAt: string | null;
  assistanceStatus: SubscriptionStatus;
  assistancePlanLabel: string | null;
  assistanceExpiresAt: string | null;
  activity: {
    propertiesCount: number;
    favoritesCount: number;
    commentsCount: number;
    totalPaymentsCount: number;
    confirmedPaymentsCount: number;
    totalSpentMga: number;
    lastPaymentAt: string | null;
  };
}

export interface AdminUsersListResponse {
  items: AdminUserListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface AdminUserDetailResponse {
  user: {
    _id: string;
    username: string;
    bio: string | null;
    avatar: string | null;
    coverImage: string | null;
    location: string | null;
    email: string | null;
    phone: string | null;
    role: string;
    origin: 'organic' | 'facebook_scraper';
    isShadowAccount: boolean;
    fbUserId: string | null;
    fbProfileUrl: string | null;
    banned: boolean;
    banReason: string | null;
    coords: { lat: number; lng: number } | null;
    fcmTokenCount: number;
    created_at: string | null;
    updated_at: string | null;
    lastConnectedAt: string | null;
    lifecycleTag: UserLifecycleTag;
    hasAllContactsUnlocked: boolean;
    subscriptionStatus: SubscriptionStatus;
    subscriptionPlanLabel: string | null;
    subscriptionExpiresAt: string | null;
    assistanceStatus: SubscriptionStatus;
    assistancePlanLabel: string | null;
    assistanceExpiresAt: string | null;
  };
  summary: {
    totalPropertiesCount: number;
    totalFavoritesCount: number;
    totalCommentsCount: number;
    totalPaymentsCount: number;
    confirmedPaymentsCount: number;
    totalSpentMga: number;
    totalNotifications: number;
    unreadNotifications: number;
  };
  recentProperties: Array<{
    _id: string;
    title: string;
    type: string;
    price: number | null;
    rent: number | null;
    topProperty: boolean;
    city: string | null;
    thumbnail: string | null;
    created_at: string | null;
  }>;
  recentPayments: Array<{
    _id: string;
    ref: string;
    amount: number;
    status: string;
    category: string;
    operator: string;
    papiPaymentMethod: string | null;
    reason: string;
    subscriptionPlanId: string | null;
    assistancePlanId: string | null;
    adminActivationStatus: string | null;
    created_at: string | null;
  }>;
  recentComments: Array<{
    _id: string;
    content: string;
    likes: number;
    propertyId: string | null;
    propertyTitle: string;
    created_at: string | null;
  }>;
  recentFavorites: Array<{
    _id: string;
    propertyId: string | null;
    propertyTitle: string;
    propertyType: string | null;
    price: number | null;
    rent: number | null;
    created_at: string | null;
  }>;
}

export const adminUsersService = {
  getAnalytics(days = 30): Promise<UsersAnalyticsResponse> {
    return apiFetch<UsersAnalyticsResponse>('/api/admin/users/analytics', {
      params: { days: String(days) },
    });
  },

  listUsers(opts?: {
    segment?: AdminUserSegment;
    search?: string;
    sort?: AdminUserSort;
    page?: number;
    limit?: number;
  }): Promise<AdminUsersListResponse> {
    const params: Record<string, string> = {};
    if (opts?.segment) params.segment = opts.segment;
    if (opts?.search) params.search = opts.search;
    if (opts?.sort) params.sort = opts.sort;
    if (opts?.page) params.page = String(opts.page);
    if (opts?.limit) params.limit = String(opts.limit);
    return apiFetch<AdminUsersListResponse>('/api/admin/users', { params });
  },

  getUserDetail(userId: string): Promise<AdminUserDetailResponse> {
    return apiFetch<AdminUserDetailResponse>(`/api/admin/users/${userId}`);
  },

  updateBanStatus(
    userId: string,
    banned: boolean,
    reason?: string,
  ): Promise<{
    _id: string;
    username: string;
    banned: boolean;
    banReason: string | null;
  }> {
    return apiFetch(`/api/admin/users/${userId}/ban`, {
      method: 'PATCH',
      body: JSON.stringify({ banned, reason }),
    });
  },
};
