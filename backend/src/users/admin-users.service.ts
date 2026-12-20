import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';
import {
  Property,
  PropertyDocument,
} from '../properties/schemas/property.schema';
import {
  Favorite,
  FavoriteDocument,
} from '../favorites/schemas/favorite.schema';
import {
  Comment,
  CommentDocument,
} from '../comments/schemas/comment.schema';
import {
  Notification,
  NotificationDocument,
} from '../notifications/schemas/notification.schema';
import { Payment, PaymentDocument } from '../payments/schemas/payment.schema';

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

const TANA_OFFSET_MS = 3 * 60 * 60 * 1000; // UTC+3 (Indian/Antananarivo)
const DAY_MS = 24 * 60 * 60 * 1000;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getTanaDayKey(date: Date): string {
  const shifted = new Date(date.getTime() + TANA_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStartOfTanaDayUtc(reference: Date): Date {
  const shifted = new Date(reference.getTime() + TANA_OFFSET_MS);
  const midnightShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return new Date(midnightShifted - TANA_OFFSET_MS);
}

function formatTanaShortDate(dayKey: string): {
  label: string;
  weekday: string;
} {
  const [y, m, d] = dayKey.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const label = utcDate.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  });
  const weekday = utcDate.toLocaleDateString('fr-FR', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return { label, weekday };
}

function resolveEffectiveDate(
  primary?: Date | string | null,
  fallback?: Date | string | null,
): Date | null {
  const raw = primary || fallback;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Property.name)
    private readonly propertyModel: Model<PropertyDocument>,
    @InjectModel(Favorite.name)
    private readonly favoriteModel: Model<FavoriteDocument>,
    @InjectModel(Comment.name)
    private readonly commentModel: Model<CommentDocument>,
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
  ) {}

  private getRealUsersBaseFilter(): Record<string, any> {
    return {
      isShadowAccount: { $ne: true },
      mergedIntoUserId: null,
    };
  }

  private getNonJpPaymentFilter(): Record<string, any> {
    return {
      $and: [
        { ref: { $not: /^JP-/i } },
        { reason: { $not: /\bJP\b/i } },
      ],
    };
  }

  private computeLifecycleTag(
    user: {
      isShadowAccount?: boolean;
      banned?: boolean;
      created_at?: Date | string | null;
      lastConnectedAt?: Date | string | null;
    },
    now: Date,
  ): 'new' | 'old_active' | 'old_inactive' | 'shadow' | 'banned' {
    if (user.isShadowAccount) return 'shadow';
    if (user.banned) return 'banned';
    const thirtyDaysAgo = now.getTime() - 30 * DAY_MS;
    const createdAt = resolveEffectiveDate(user.created_at);
    if (createdAt && createdAt.getTime() >= thirtyDaysAgo) {
      return 'new';
    }
    const lastActive = resolveEffectiveDate(
      user.lastConnectedAt,
      user.created_at,
    );
    if (lastActive && lastActive.getTime() >= thirtyDaysAgo) {
      return 'old_active';
    }
    return 'old_inactive';
  }

  private computeSubscriptionStatus(
    user: {
      hasAllContactsUnlocked?: boolean;
      subscriptionExpiresAt?: Date | string | null;
    },
    now: Date,
  ): 'active' | 'expired' | 'none' {
    const exp = resolveEffectiveDate(user.subscriptionExpiresAt);
    if (user.hasAllContactsUnlocked) {
      if (!exp || exp.getTime() > now.getTime()) return 'active';
      return 'expired';
    }
    if (exp) {
      return exp.getTime() > now.getTime() ? 'active' : 'expired';
    }
    return 'none';
  }

  private computeAssistanceStatus(
    user: { assistanceExpiresAt?: Date | string | null },
    now: Date,
  ): 'active' | 'expired' | 'none' {
    const exp = resolveEffectiveDate(user.assistanceExpiresAt);
    if (!exp) return 'none';
    return exp.getTime() > now.getTime() ? 'active' : 'expired';
  }

  async getUsersAnalytics(rawDays = 30) {
    const days = Math.min(90, Math.max(7, Number(rawDays) || 30));
    const now = new Date();
    const todayStartUtc = getStartOfTanaDayUtc(now);
    const periodStartUtc = new Date(
      todayStartUtc.getTime() - (days - 1) * DAY_MS,
    );
    const prevPeriodStartUtc = new Date(
      periodStartUtc.getTime() - days * DAY_MS,
    );
    const last24h = new Date(now.getTime() - DAY_MS);
    const last7d = new Date(now.getTime() - 7 * DAY_MS);
    const last30d = new Date(now.getTime() - 30 * DAY_MS);
    const last90d = new Date(now.getTime() - 90 * DAY_MS);
    const last180d = new Date(now.getTime() - 180 * DAY_MS);

    const [
      allUsers,
      confirmedPayments,
      totalFavorites,
      totalComments,
      totalNotifications,
      realUserPropertyStats,
    ] = await Promise.all([
      this.userModel
        .find(
          { mergedIntoUserId: null },
          {
            _id: 1,
            role: 1,
            origin: 1,
            isShadowAccount: 1,
            banned: 1,
            location: 1,
            fcmTokens: 1,
            hasAllContactsUnlocked: 1,
            subscriptionExpiresAt: 1,
            subscriptionPlanLabel: 1,
            assistanceExpiresAt: 1,
            assistancePlanLabel: 1,
            created_at: 1,
            lastConnectedAt: 1,
          },
        )
        .lean()
        .exec(),
      this.paymentModel
        .find(
          { status: 'confirmed', ...this.getNonJpPaymentFilter() },
          {
            user: 1,
            amount: 1,
            category: 1,
            operator: 1,
            created_at: 1,
          },
        )
        .lean()
        .exec(),
      this.favoriteModel.countDocuments().exec(),
      this.commentModel.countDocuments().exec(),
      this.notificationModel.countDocuments().exec(),
      this.propertyModel
        .aggregate([
          { $match: { owner: { $ne: null } } },
          { $group: { _id: '$owner', count: { $sum: 1 } } },
        ])
        .exec(),
    ]);

    const realUsers = allUsers.filter((u) => !u.isShadowAccount);
    const shadowAccountsCount = allUsers.length - realUsers.length;
    const realUserIdsSet = new Set(realUsers.map((u) => String(u._id)));

    let totalListingsByRealUsers = 0;
    let realUsersWithListings = 0;
    for (const row of realUserPropertyStats) {
      if (realUserIdsSet.has(String(row._id))) {
        totalListingsByRealUsers += Number(row.count || 0);
        realUsersWithListings += 1;
      }
    }

    // Core KPI accumulators
    let adminCount = 0;
    let bannedCount = 0;
    let pushEnabledCount = 0;

    let newToday = 0;
    let newLast7d = 0;
    let newLast30d = 0;
    let newInPeriod = 0;
    let newPreviousPeriod = 0;

    let active24h = 0;
    let active7d = 0;
    let active30d = 0;

    let oldUsersTotal = 0;
    let oldUsersReturning = 0;
    let oldUsersInactive = 0;

    let activeSubscriptionsCount = 0;
    let activeAssistanceCount = 0;
    let expiredSubscriptionsCount = 0;
    let neverSubscribedCount = 0;

    // Daily buckets initialization
    const dailyMap = new Map<
      string,
      {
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
    >();
    const dayKeys: string[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(periodStartUtc.getTime() + i * DAY_MS);
      const key = getTanaDayKey(d);
      dayKeys.push(key);
      const { label, weekday } = formatTanaShortDate(key);
      dailyMap.set(key, {
        date: key,
        label,
        weekday,
        newUsers: 0,
        activeUsers: 0,
        returningOldUsers: 0,
        cumulativeUsers: 0,
        confirmedPayments: 0,
        revenueMga: 0,
      });
    }

    // Age cohorts
    const cohorts = [
      { key: 'lt_7d', label: '< 7 jours', total: 0, active30d: 0, subscribed: 0 },
      { key: '7d_30d', label: '7 – 30 jours', total: 0, active30d: 0, subscribed: 0 },
      { key: '1m_3m', label: '1 – 3 mois', total: 0, active30d: 0, subscribed: 0 },
      { key: '3m_6m', label: '3 – 6 mois', total: 0, active30d: 0, subscribed: 0 },
      { key: 'gt_6m', label: '6+ mois', total: 0, active30d: 0, subscribed: 0 },
    ];

    const locationCounts = new Map<string, number>();
    let usersBeforePeriodStart = 0;

    for (const u of realUsers) {
      if (u.role === 'admin' || u.role === 'superadmin') adminCount += 1;
      if (u.banned) bannedCount += 1;
      if (Array.isArray(u.fcmTokens) && u.fcmTokens.length > 0) {
        pushEnabledCount += 1;
      }

      const createdAt = resolveEffectiveDate(u.created_at);
      const lastActive = resolveEffectiveDate(u.lastConnectedAt, u.created_at);

      const isActive24h = Boolean(
        lastActive && lastActive.getTime() >= last24h.getTime(),
      );
      const isActive7d = Boolean(
        lastActive && lastActive.getTime() >= last7d.getTime(),
      );
      const isActive30d = Boolean(
        lastActive && lastActive.getTime() >= last30d.getTime(),
      );

      if (isActive24h) active24h += 1;
      if (isActive7d) active7d += 1;
      if (isActive30d) active30d += 1;

      const subStatus = this.computeSubscriptionStatus(u, now);
      const assistStatus = this.computeAssistanceStatus(u, now);
      const hasAnyActiveSub = subStatus === 'active' || assistStatus === 'active';

      if (subStatus === 'active') activeSubscriptionsCount += 1;
      if (assistStatus === 'active') activeAssistanceCount += 1;
      if (!hasAnyActiveSub) {
        if (subStatus === 'expired' || assistStatus === 'expired') {
          expiredSubscriptionsCount += 1;
        } else {
          neverSubscribedCount += 1;
        }
      }

      // New vs Old classification
      if (createdAt) {
        const createdMs = createdAt.getTime();
        if (createdMs >= todayStartUtc.getTime()) newToday += 1;
        if (createdMs >= last7d.getTime()) newLast7d += 1;
        if (createdMs >= last30d.getTime()) newLast30d += 1;
        if (createdMs >= periodStartUtc.getTime()) {
          newInPeriod += 1;
          const dayKey = getTanaDayKey(createdAt);
          const bucket = dailyMap.get(dayKey);
          if (bucket) bucket.newUsers += 1;
        } else {
          usersBeforePeriodStart += 1;
          if (createdMs >= prevPeriodStartUtc.getTime()) {
            newPreviousPeriod += 1;
          }
        }

        if (createdMs < last30d.getTime()) {
          oldUsersTotal += 1;
          if (isActive30d) {
            oldUsersReturning += 1;
          } else {
            oldUsersInactive += 1;
          }
        }

        // Cohort assignment
        let cohortIdx = 4;
        if (createdMs >= last7d.getTime()) cohortIdx = 0;
        else if (createdMs >= last30d.getTime()) cohortIdx = 1;
        else if (createdMs >= last90d.getTime()) cohortIdx = 2;
        else if (createdMs >= last180d.getTime()) cohortIdx = 3;

        cohorts[cohortIdx].total += 1;
        if (isActive30d) cohorts[cohortIdx].active30d += 1;
        if (hasAnyActiveSub) cohorts[cohortIdx].subscribed += 1;
      } else {
        usersBeforePeriodStart += 1;
        oldUsersTotal += 1;
        if (isActive30d) oldUsersReturning += 1;
        else oldUsersInactive += 1;
        cohorts[4].total += 1;
        if (isActive30d) cohorts[4].active30d += 1;
        if (hasAnyActiveSub) cohorts[4].subscribed += 1;
      }

      // Daily active users & returning old users
      if (lastActive && lastActive.getTime() >= periodStartUtc.getTime()) {
        const activeKey = getTanaDayKey(lastActive);
        const bucket = dailyMap.get(activeKey);
        if (bucket) {
          bucket.activeUsers += 1;
          // Count as returning old user if account was created at least 7 days before that connection
          if (
            !createdAt ||
            lastActive.getTime() - createdAt.getTime() >= 7 * DAY_MS
          ) {
            bucket.returningOldUsers += 1;
          }
        }
      }

      // Top locations
      const rawLoc = typeof u.location === 'string' ? u.location.trim() : '';
      if (rawLoc) {
        const normalizedLoc = rawLoc.split(',')[0].trim();
        if (normalizedLoc) {
          locationCounts.set(
            normalizedLoc,
            (locationCounts.get(normalizedLoc) || 0) + 1,
          );
        }
      }
    }

    // Payments & Revenue aggregation
    let totalConfirmedRevenueMga = 0;
    const payingUserIds = new Set<string>();
    let periodRevenueMga = 0;
    for (const p of confirmedPayments) {
      const amount = Number(p.amount || 0);
      totalConfirmedRevenueMga += amount;
      if (p.user) payingUserIds.add(String(p.user));
      const pDate = resolveEffectiveDate(p.created_at);
      if (pDate && pDate.getTime() >= periodStartUtc.getTime()) {
        periodRevenueMga += amount;
        const pKey = getTanaDayKey(pDate);
        const bucket = dailyMap.get(pKey);
        if (bucket) {
          bucket.confirmedPayments += 1;
          bucket.revenueMga += amount;
        }
      }
    }

    // Build cumulative users across daily series
    let runningTotal = usersBeforePeriodStart;
    const dailySeries = dayKeys.map((key) => {
      const bucket = dailyMap.get(key)!;
      runningTotal += bucket.newUsers;
      return {
        ...bucket,
        cumulativeUsers: runningTotal,
      };
    });

    const growthPct =
      newPreviousPeriod > 0
        ? Math.round(
            ((newInPeriod - newPreviousPeriod) / newPreviousPeriod) * 100,
          )
        : newInPeriod > 0
          ? 100
          : 0;

    const retentionRatePct =
      oldUsersTotal > 0
        ? Math.round((oldUsersReturning / oldUsersTotal) * 100)
        : 0;

    const currentActiveUsers = Math.max(0, realUsers.length - bannedCount);
    const activeNonBannedNew = realUsers.filter(
      (u) => !u.banned && this.computeLifecycleTag(u, now) === 'new',
    ).length;
    const activeNonBannedOldActive = realUsers.filter(
      (u) => !u.banned && this.computeLifecycleTag(u, now) === 'old_active',
    ).length;
    const activeNonBannedOldInactive = realUsers.filter(
      (u) => !u.banned && this.computeLifecycleTag(u, now) === 'old_inactive',
    ).length;

    const topLocations = Array.from(locationCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      periodDays: days,
      generatedAt: now.toISOString(),
      summary: {
        totalUsers: realUsers.length,
        currentUsers: currentActiveUsers,
        shadowAccountsCount,
        adminCount,
        bannedCount,
        pushEnabledCount,
        newToday,
        newLast7d,
        newLast30d,
        newInPeriod,
        newPreviousPeriod,
        growthPct,
        active24h,
        active7d,
        active30d,
        oldUsersTotal,
        oldUsersReturning,
        oldUsersInactive,
        retentionRatePct,
        activeSubscriptionsCount,
        activeAssistanceCount,
        expiredSubscriptionsCount,
        neverSubscribedCount,
        payingUsersCount: payingUserIds.size,
        totalConfirmedRevenueMga,
        periodRevenueMga,
        totalListingsByRealUsers,
        realUsersWithListings,
        totalFavorites,
        totalComments,
        totalNotifications,
      },
      dailySeries,
      ageCohorts: cohorts,
      lifecycleBreakdown: [
        {
          key: 'new',
          label: 'Nouveaux (< 30j)',
          value: activeNonBannedNew,
          color: '#7cbd1e',
        },
        {
          key: 'old_active',
          label: 'Anciens actifs',
          value: activeNonBannedOldActive,
          color: '#0ea5e9',
        },
        {
          key: 'old_inactive',
          label: 'Anciens inactifs',
          value: activeNonBannedOldInactive,
          color: '#94a3b8',
        },
        {
          key: 'banned',
          label: 'Suspendus',
          value: bannedCount,
          color: '#f43f5e',
        },
      ],
      subscriptionBreakdown: [
        {
          key: 'active_contacts',
          label: 'Abonnement Contacts actif',
          value: activeSubscriptionsCount,
          color: '#7cbd1e',
        },
        {
          key: 'active_assistance',
          label: 'Assistance iOS active',
          value: activeAssistanceCount,
          color: '#8b5cf6',
        },
        {
          key: 'expired',
          label: 'Abonnement expiré',
          value: expiredSubscriptionsCount,
          color: '#f59e0b',
        },
        {
          key: 'none',
          label: 'Gratuit / Jamais abonné',
          value: neverSubscribedCount,
          color: '#cbd5e1',
        },
      ],
      topLocations,
    };
  }

  async listUsers(params: {
    segment?: AdminUserSegment;
    search?: string;
    sort?: AdminUserSort;
    page?: number;
    limit?: number;
  }) {
    const now = new Date();
    const last30d = new Date(now.getTime() - 30 * DAY_MS);
    const segment: AdminUserSegment = params.segment || 'all';
    const sort: AdminUserSort = params.sort || 'newest';
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(50, Math.max(5, Number(params.limit) || 20));
    const skip = (page - 1) * limit;

    const query: Record<string, any> = { mergedIntoUserId: null };

    if (segment === 'shadow') {
      query.isShadowAccount = true;
    } else {
      query.isShadowAccount = { $ne: true };
    }

    switch (segment) {
      case 'new':
        query.banned = { $ne: true };
        query.created_at = { $gte: last30d };
        break;
      case 'current':
        query.banned = { $ne: true };
        query.$or = [
          { lastConnectedAt: { $gte: last30d } },
          { lastConnectedAt: null, created_at: { $gte: last30d } },
        ];
        break;
      case 'old_active':
        query.banned = { $ne: true };
        query.created_at = { $lt: last30d };
        query.lastConnectedAt = { $gte: last30d };
        break;
      case 'old_inactive':
        query.banned = { $ne: true };
        query.created_at = { $lt: last30d };
        query.$or = [
          { lastConnectedAt: { $lt: last30d } },
          { lastConnectedAt: null },
        ];
        break;
      case 'subscribed':
        query.$or = [
          {
            hasAllContactsUnlocked: true,
            $or: [
              { subscriptionExpiresAt: null },
              { subscriptionExpiresAt: { $gt: now } },
            ],
          },
          { subscriptionExpiresAt: { $gt: now } },
          { assistanceExpiresAt: { $gt: now } },
        ];
        break;
      case 'banned':
        query.banned = true;
        break;
      case 'admins':
        query.role = { $in: ['admin', 'superadmin'] };
        break;
      default:
        break;
    }

    const search = (params.search || '').trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const searchCond = {
        $or: [
          { username: regex },
          { phone: regex },
          { email: regex },
          { location: regex },
          { subscriptionPlanLabel: regex },
        ],
      };
      if (query.$or) {
        query.$and = [{ $or: query.$or }, searchCond];
        delete query.$or;
      } else {
        Object.assign(query, searchCond);
      }
    }

    let users: any[] = [];
    let total = 0;

    if (sort === 'most_spent' || sort === 'most_listings') {
      // Load matching candidate IDs then sort by aggregated metric
      const matchingUsers = await this.userModel
        .find(query)
        .select('-password -backUpCode')
        .lean()
        .exec();
      total = matchingUsers.length;
      const allIds = matchingUsers.map((u) => u._id);

      const metricMap = new Map<string, number>();
      if (allIds.length > 0) {
        if (sort === 'most_spent') {
          const payAgg = await this.paymentModel
            .aggregate([
              {
                $match: {
                  user: { $in: allIds },
                  status: 'confirmed',
                  ...this.getNonJpPaymentFilter(),
                },
              },
              { $group: { _id: '$user', value: { $sum: '$amount' } } },
            ])
            .exec();
          for (const r of payAgg) metricMap.set(String(r._id), Number(r.value || 0));
        } else {
          const propAgg = await this.propertyModel
            .aggregate([
              { $match: { owner: { $in: allIds } } },
              { $group: { _id: '$owner', value: { $sum: 1 } } },
            ])
            .exec();
          for (const r of propAgg) metricMap.set(String(r._id), Number(r.value || 0));
        }
      }

      matchingUsers.sort((a, b) => {
        const diff =
          (metricMap.get(String(b._id)) || 0) -
          (metricMap.get(String(a._id)) || 0);
        if (diff !== 0) return diff;
        return (
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime()
        );
      });
      users = matchingUsers.slice(skip, skip + limit);
    } else {
      const sortObj: Record<string, 1 | -1> =
        sort === 'oldest'
          ? { created_at: 1 }
          : sort === 'last_active'
            ? { lastConnectedAt: -1, created_at: -1 }
            : { created_at: -1 };

      [users, total] = await Promise.all([
        this.userModel
          .find(query)
          .select('-password -backUpCode')
          .sort(sortObj)
          .skip(skip)
          .limit(limit)
          .lean()
          .exec(),
        this.userModel.countDocuments(query).exec(),
      ]);
    }

    const userIds = users.map((u) => new Types.ObjectId(String(u._id)));

    const [propCounts, favCounts, commentCounts, paymentStats] =
      userIds.length > 0
        ? await Promise.all([
            this.propertyModel
              .aggregate([
                { $match: { owner: { $in: userIds } } },
                { $group: { _id: '$owner', count: { $sum: 1 } } },
              ])
              .exec(),
            this.favoriteModel
              .aggregate([
                { $match: { user: { $in: userIds } } },
                { $group: { _id: '$user', count: { $sum: 1 } } },
              ])
              .exec(),
            this.commentModel
              .aggregate([
                { $match: { user: { $in: userIds } } },
                { $group: { _id: '$user', count: { $sum: 1 } } },
              ])
              .exec(),
            this.paymentModel
              .aggregate([
                {
                  $match: {
                    user: { $in: userIds },
                    ...this.getNonJpPaymentFilter(),
                  },
                },
                {
                  $group: {
                    _id: '$user',
                    totalPayments: { $sum: 1 },
                    confirmedPayments: {
                      $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] },
                    },
                    totalSpentMga: {
                      $sum: {
                        $cond: [{ $eq: ['$status', 'confirmed'] }, '$amount', 0],
                      },
                    },
                    lastPaymentAt: { $max: '$created_at' },
                  },
                },
              ])
              .exec(),
          ])
        : [[], [], [], []];

    const propMap = new Map(propCounts.map((r) => [String(r._id), r.count]));
    const favMap = new Map(favCounts.map((r) => [String(r._id), r.count]));
    const commentMap = new Map(
      commentCounts.map((r) => [String(r._id), r.count]),
    );
    const payMap = new Map(paymentStats.map((r) => [String(r._id), r]));

    const items = users.map((u) => {
      const id = String(u._id);
      const pay = payMap.get(id);
      const legacyFavCount = Array.isArray(u.favorites) ? u.favorites.length : 0;
      const favCount = Math.max(favMap.get(id) || 0, legacyFavCount);

      return {
        _id: id,
        username: u.username || 'Utilisateur',
        phone: u.phone || null,
        email: u.email || null,
        avatar: u.avatar || null,
        location: u.location || null,
        role: u.role || 'user',
        origin: u.origin || 'organic',
        isShadowAccount: Boolean(u.isShadowAccount),
        banned: Boolean(u.banned),
        banReason: u.banReason || null,
        created_at: u.created_at || null,
        lastConnectedAt: u.lastConnectedAt || null,
        lifecycleTag: this.computeLifecycleTag(u, now),
        hasPushTokens: Array.isArray(u.fcmTokens) && u.fcmTokens.length > 0,
        fcmTokenCount: Array.isArray(u.fcmTokens) ? u.fcmTokens.length : 0,
        hasAllContactsUnlocked: Boolean(u.hasAllContactsUnlocked),
        subscriptionStatus: this.computeSubscriptionStatus(u, now),
        subscriptionPlanLabel: u.subscriptionPlanLabel || null,
        subscriptionExpiresAt: u.subscriptionExpiresAt || null,
        assistanceStatus: this.computeAssistanceStatus(u, now),
        assistancePlanLabel: u.assistancePlanLabel || null,
        assistanceExpiresAt: u.assistanceExpiresAt || null,
        activity: {
          propertiesCount: propMap.get(id) || 0,
          favoritesCount: favCount,
          commentsCount: commentMap.get(id) || 0,
          totalPaymentsCount: pay?.totalPayments || 0,
          confirmedPaymentsCount: pay?.confirmedPayments || 0,
          totalSpentMga: pay?.totalSpentMga || 0,
          lastPaymentAt: pay?.lastPaymentAt || null,
        },
      };
    });

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async getUserDetail(userId: string) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Identifiant utilisateur invalide.');
    }

    const now = new Date();
    const userObjectId = new Types.ObjectId(userId);

    const user: any = await this.userModel
      .findById(userObjectId)
      .select('-password -backUpCode')
      .lean()
      .exec();

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const [
      properties,
      payments,
      comments,
      favorites,
      totalNotifications,
      unreadNotifications,
    ] = await Promise.all([
      this.propertyModel
        .find({ owner: userObjectId })
        .populate('city', 'commune district fokontany')
        .select('title type price rent city images thumbnails created_at topProperty')
        .sort({ created_at: -1 })
        .limit(15)
        .lean()
        .exec(),
      this.paymentModel
        .find({ user: userObjectId, ...this.getNonJpPaymentFilter() })
        .sort({ created_at: -1 })
        .limit(25)
        .lean()
        .exec(),
      this.commentModel
        .find({ user: userObjectId })
        .populate('property', 'title type')
        .sort({ created_at: -1 })
        .limit(15)
        .lean()
        .exec(),
      this.favoriteModel
        .find({ user: userObjectId })
        .populate('property', 'title type price rent')
        .sort({ created_at: -1 })
        .limit(15)
        .lean()
        .exec(),
      this.notificationModel.countDocuments({ user: userObjectId }).exec(),
      this.notificationModel
        .countDocuments({ user: userObjectId, read: false })
        .exec(),
    ]);

    const [totalPropertiesCount, totalFavoritesCount, totalCommentsCount] =
      await Promise.all([
        this.propertyModel.countDocuments({ owner: userObjectId }).exec(),
        this.favoriteModel.countDocuments({ user: userObjectId }).exec(),
        this.commentModel.countDocuments({ user: userObjectId }).exec(),
      ]);

    const confirmedPayments = payments.filter((p) => p.status === 'confirmed');
    const totalSpentMga = confirmedPayments.reduce(
      (acc, p) => acc + Number(p.amount || 0),
      0,
    );

    const legacyFavCount = Array.isArray(user.favorites)
      ? user.favorites.length
      : 0;

    return {
      user: {
        _id: String(user._id),
        username: user.username || 'Utilisateur',
        bio: user.bio || null,
        avatar: user.avatar || null,
        coverImage: user.coverImage || null,
        location: user.location || null,
        email: user.email || null,
        phone: user.phone || null,
        role: user.role || 'user',
        origin: user.origin || 'organic',
        isShadowAccount: Boolean(user.isShadowAccount),
        fbUserId: user.fbUserId || null,
        fbProfileUrl: user.fbProfileUrl || null,
        banned: Boolean(user.banned),
        banReason: user.banReason || null,
        coords: user.coords || null,
        fcmTokenCount: Array.isArray(user.fcmTokens) ? user.fcmTokens.length : 0,
        created_at: user.created_at || null,
        updated_at: user.updated_at || null,
        lastConnectedAt: user.lastConnectedAt || null,
        lifecycleTag: this.computeLifecycleTag(user, now),
        hasAllContactsUnlocked: Boolean(user.hasAllContactsUnlocked),
        subscriptionStatus: this.computeSubscriptionStatus(user, now),
        subscriptionPlanLabel: user.subscriptionPlanLabel || null,
        subscriptionExpiresAt: user.subscriptionExpiresAt || null,
        assistanceStatus: this.computeAssistanceStatus(user, now),
        assistancePlanLabel: user.assistancePlanLabel || null,
        assistanceExpiresAt: user.assistanceExpiresAt || null,
      },
      summary: {
        totalPropertiesCount,
        totalFavoritesCount: Math.max(totalFavoritesCount, legacyFavCount),
        totalCommentsCount,
        totalPaymentsCount: payments.length,
        confirmedPaymentsCount: confirmedPayments.length,
        totalSpentMga,
        totalNotifications,
        unreadNotifications,
      },
      recentProperties: properties.map((p: any) => ({
        _id: String(p._id),
        title: p.title,
        type: p.type,
        price: p.price ?? null,
        rent: p.rent ?? null,
        topProperty: Boolean(p.topProperty),
        city: p.city
          ? [p.city.fokontany, p.city.commune, p.city.district]
              .filter(Boolean)
              .join(', ')
          : null,
        thumbnail:
          (typeof p.thumbnails?.[0] === 'string'
            ? p.thumbnails[0]
            : p.thumbnails?.[0]?.src) ||
          (typeof p.images?.[0] === 'string'
            ? p.images[0]
            : p.images?.[0]?.src) ||
          null,
        created_at: p.created_at || null,
      })),
      recentPayments: payments.map((p: any) => ({
        _id: String(p._id),
        ref: p.ref,
        amount: p.amount,
        status: p.status,
        category: p.category || 'time_subscription',
        operator: p.operator,
        papiPaymentMethod: p.papiPaymentMethod || null,
        reason: p.reason,
        subscriptionPlanId: p.subscriptionPlanId || null,
        assistancePlanId: p.assistancePlanId || null,
        adminActivationStatus: p.adminActivationStatus || null,
        created_at: p.created_at || null,
      })),
      recentComments: comments.map((c: any) => ({
        _id: String(c._id),
        content: c.content,
        likes: c.likes || 0,
        propertyId: c.property?._id ? String(c.property._id) : null,
        propertyTitle: c.property?.title || 'Annonce supprimée',
        created_at: c.created_at || null,
      })),
      recentFavorites: favorites.map((f: any) => ({
        _id: String(f._id),
        propertyId: f.property?._id ? String(f.property._id) : null,
        propertyTitle: f.property?.title || 'Annonce supprimée',
        propertyType: f.property?.type || null,
        price: f.property?.price ?? null,
        rent: f.property?.rent ?? null,
        created_at: f.created_at || null,
      })),
    };
  }

  async updateUserBanStatus(
    userId: string,
    adminUserId: string,
    payload: { banned: boolean; reason?: string },
  ) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Identifiant utilisateur invalide.');
    }
    if (String(userId) === String(adminUserId)) {
      throw new ForbiddenException(
        'Vous ne pouvez pas suspendre votre propre compte administrateur.',
      );
    }

    const target = await this.userModel.findById(userId).exec();
    if (!target) {
      throw new NotFoundException('Utilisateur introuvable.');
    }
    if (target.role === 'superadmin') {
      throw new ForbiddenException(
        'Impossible de modifier le statut d’un compte superadmin.',
      );
    }

    target.banned = Boolean(payload.banned);
    target.banReason = payload.banned
      ? (payload.reason || '').trim() || 'Suspendu par un administrateur'
      : '';
    await target.save();

    return {
      _id: String(target._id),
      username: target.username,
      banned: target.banned,
      banReason: target.banReason || null,
    };
  }
}
