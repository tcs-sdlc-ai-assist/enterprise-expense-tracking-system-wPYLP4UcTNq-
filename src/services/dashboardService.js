/**
 * Dashboard Aggregation Service (DashboardAggregator) for Enterprise Expense Tracker
 *
 * Computes dashboard metrics from localStorage claims data:
 * - getMetrics(filters): total claims, total amount, pending approvals,
 *   overdue claims, policy exceptions, finance queue volume,
 *   claims by category, claims by status, claims by department
 * - refreshCache(): recomputes metrics from current localStorage data
 *
 * Supports filtering by date range, department, cost centre, and category.
 * Caches metrics in-memory for up to 15 minutes.
 */

import dayjs from 'dayjs';
import { getClaims } from './claimService.js';
import { getLogs } from './auditService.js';
import { getUsers, getBudgets } from './storageService.js';
import { getPendingApprovals } from './approvalService.js';
import { getPendingClaims as getFinancePendingClaims } from './financeService.js';
import { EXPENSE_STATUS, REFERENCE_DATE } from '../constants.js';

/**
 * Cache duration in milliseconds (15 minutes)
 * @type {number}
 */
const CACHE_DURATION_MS = 15 * 60 * 1000;

/**
 * In-memory metrics cache
 * @type {{ metrics: Object|null, filters: Object|null, timestamp: number|null }}
 */
let metricsCache = {
  metrics: null,
  filters: null,
  timestamp: null,
};

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Checks whether the cache is still valid for the given filters.
 *
 * @param {Object} filters - The filters to check against the cache.
 * @returns {boolean} true if the cache is valid.
 */
const isCacheValid = (filters) => {
  if (!metricsCache.metrics || !metricsCache.timestamp) {
    return false;
  }

  const now = Date.now();
  if (now - metricsCache.timestamp > CACHE_DURATION_MS) {
    return false;
  }

  // Compare filters
  const cachedKey = JSON.stringify(metricsCache.filters || {});
  const currentKey = JSON.stringify(filters || {});
  return cachedKey === currentKey;
};

/**
 * Determines whether a claim is overdue based on how long it has been
 * pending approval. Claims pending > 5 days are considered overdue.
 *
 * @param {Object} claim - The claim to check.
 * @param {Object} referenceDate - The dayjs reference date.
 * @param {number} [overdueDays=5] - Number of days after which a claim is overdue.
 * @returns {boolean} true if the claim is overdue.
 */
const isClaimOverdue = (claim, referenceDate, overdueDays = 5) => {
  const pendingStatuses = [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  ];

  if (!pendingStatuses.includes(claim.status)) {
    return false;
  }

  const pendingSince = claim.submittedAt || claim.updatedAt || claim.createdAt;
  if (!pendingSince) {
    return false;
  }

  const pendingDate = dayjs(pendingSince);
  const daysPending = referenceDate.diff(pendingDate, 'day');
  return daysPending >= overdueDays;
};

/**
 * Checks whether a claim has a policy exception flag.
 *
 * @param {Object} claim - The claim to check.
 * @returns {boolean} true if the claim has a policy exception.
 */
const hasPolicyException = (claim) => {
  return !!(claim.exception_flag || claim.exceptionFlag || claim.policyException);
};

/**
 * Builds query filters for getClaims from dashboard filters.
 *
 * @param {Object} filters - Dashboard filters.
 * @returns {Object} Filters compatible with getClaims.
 */
const buildClaimFilters = (filters) => {
  const claimFilters = {};

  if (filters.department) {
    claimFilters.department = filters.department;
  }

  if (filters.costCentre) {
    claimFilters.costCentre = filters.costCentre;
  }

  if (filters.category) {
    claimFilters.category = filters.category;
  }

  if (filters.currency) {
    claimFilters.currency = filters.currency;
  }

  if (filters.dateRange && Array.isArray(filters.dateRange) && filters.dateRange.length === 2) {
    claimFilters.startDate = filters.dateRange[0];
    claimFilters.endDate = filters.dateRange[1];
  }

  if (filters.startDate) {
    claimFilters.startDate = filters.startDate;
  }

  if (filters.endDate) {
    claimFilters.endDate = filters.endDate;
  }

  if (filters.submittedBy) {
    claimFilters.submittedBy = filters.submittedBy;
  }

  return claimFilters;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Computes dashboard metrics from localStorage claims data with optional filtering.
 *
 * @param {Object} [filters={}] - Optional filters.
 * @param {string[]} [filters.dateRange] - Array of two date strings [start, end] (YYYY-MM-DD or ISO).
 * @param {string} [filters.startDate] - Start date (YYYY-MM-DD or ISO).
 * @param {string} [filters.endDate] - End date (YYYY-MM-DD or ISO).
 * @param {string} [filters.department] - Filter by department.
 * @param {string} [filters.costCentre] - Filter by cost centre.
 * @param {string} [filters.category] - Filter by category.
 * @param {string} [filters.currency] - Filter by currency.
 * @param {string} [filters.submittedBy] - Filter by submitter user ID.
 * @param {boolean} [filters.skipCache=false] - If true, bypass the cache.
 * @returns {Object} Dashboard metrics object.
 */
export const getMetrics = (filters = {}) => {
  try {
    // Check cache unless explicitly skipped
    if (!filters.skipCache && isCacheValid(filters)) {
      return metricsCache.metrics;
    }

    const referenceDate = dayjs(REFERENCE_DATE);
    const claimFilters = buildClaimFilters(filters);
    const claims = getClaims(claimFilters);

    // Total claims and amount
    const totalClaims = claims.length;
    const totalAmount = claims.reduce((sum, claim) => sum + (claim.amount || 0), 0);

    // Pending approvals (manager + finance)
    const pendingManagerApproval = claims.filter(
      (claim) =>
        claim.status === EXPENSE_STATUS.SUBMITTED ||
        claim.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    ).length;

    const pendingFinanceReview = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    ).length;

    const pendingApprovals = pendingManagerApproval + pendingFinanceReview;

    // Overdue claims (pending > 5 days)
    const overdueClaims = claims.filter((claim) => isClaimOverdue(claim, referenceDate)).length;

    // Policy exceptions
    const policyExceptions = claims.filter((claim) => hasPolicyException(claim)).length;

    // Finance queue volume
    const financeQueueVolume = pendingFinanceReview;

    // Claims by category
    const byCategory = {};
    claims.forEach((claim) => {
      const cat = claim.category || 'Unknown';
      if (!byCategory[cat]) {
        byCategory[cat] = { count: 0, amount: 0 };
      }
      byCategory[cat].count += 1;
      byCategory[cat].amount += claim.amount || 0;
    });

    // Claims by status
    const byStatus = {};
    claims.forEach((claim) => {
      const status = claim.status || 'Unknown';
      if (!byStatus[status]) {
        byStatus[status] = { count: 0, amount: 0 };
      }
      byStatus[status].count += 1;
      byStatus[status].amount += claim.amount || 0;
    });

    // Claims by department
    const byDepartment = {};
    claims.forEach((claim) => {
      const dept = claim.department || 'Unknown';
      if (!byDepartment[dept]) {
        byDepartment[dept] = { count: 0, amount: 0 };
      }
      byDepartment[dept].count += 1;
      byDepartment[dept].amount += claim.amount || 0;
    });

    // Claims by cost centre
    const byCostCentre = {};
    claims.forEach((claim) => {
      const cc = claim.costCentre || 'Unknown';
      if (!byCostCentre[cc]) {
        byCostCentre[cc] = { count: 0, amount: 0 };
      }
      byCostCentre[cc].count += 1;
      byCostCentre[cc].amount += claim.amount || 0;
    });

    // Reimbursed totals
    const reimbursedClaims = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.REIMBURSED,
    );
    const totalReimbursed = reimbursedClaims.reduce(
      (sum, claim) => sum + (claim.amount || 0),
      0,
    );
    const reimbursedCount = reimbursedClaims.length;

    // Rejected count
    const rejectedCount = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.REJECTED,
    ).length;

    // Draft count
    const draftCount = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.DRAFT,
    ).length;

    // Approved (manager + finance)
    const approvedCount = claims.filter(
      (claim) =>
        claim.status === EXPENSE_STATUS.APPROVED_BY_MANAGER ||
        claim.status === EXPENSE_STATUS.FINANCE_APPROVED ||
        claim.status === EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
    ).length;

    // Clarification required
    const clarificationCount = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.CLARIFICATION_REQUIRED,
    ).length;

    // Returned for correction
    const returnedCount = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
    ).length;

    // Cancelled count
    const cancelledCount = claims.filter(
      (claim) => claim.status === EXPENSE_STATUS.CANCELLED,
    ).length;

    // Average claim amount
    const averageAmount = totalClaims > 0 ? totalAmount / totalClaims : 0;

    // Recent claims (last 7 days from reference date)
    const sevenDaysAgo = referenceDate.subtract(7, 'day');
    const recentClaims = claims.filter((claim) => {
      const createdAt = dayjs(claim.createdAt);
      return createdAt.isAfter(sevenDaysAgo) || createdAt.isSame(sevenDaysAgo, 'day');
    }).length;

    const metrics = {
      totalClaims,
      totalAmount,
      pendingApprovals,
      pendingManagerApproval,
      pendingFinanceReview,
      overdueClaims,
      policyExceptions,
      financeQueueVolume,
      byCategory,
      byStatus,
      byDepartment,
      byCostCentre,
      totalReimbursed,
      reimbursedCount,
      rejectedCount,
      draftCount,
      approvedCount,
      clarificationCount,
      returnedCount,
      cancelledCount,
      averageAmount,
      recentClaims,
      lastRefresh: new Date().toISOString(),
    };

    // Update cache
    metricsCache = {
      metrics,
      filters: { ...filters, skipCache: undefined },
      timestamp: Date.now(),
    };

    return metrics;
  } catch (error) {
    console.error('[dashboardService] Error computing metrics:', error);

    // Return last cached metrics if available
    if (metricsCache.metrics) {
      return metricsCache.metrics;
    }

    // Return empty metrics
    return {
      totalClaims: 0,
      totalAmount: 0,
      pendingApprovals: 0,
      pendingManagerApproval: 0,
      pendingFinanceReview: 0,
      overdueClaims: 0,
      policyExceptions: 0,
      financeQueueVolume: 0,
      byCategory: {},
      byStatus: {},
      byDepartment: {},
      byCostCentre: {},
      totalReimbursed: 0,
      reimbursedCount: 0,
      rejectedCount: 0,
      draftCount: 0,
      approvedCount: 0,
      clarificationCount: 0,
      returnedCount: 0,
      cancelledCount: 0,
      averageAmount: 0,
      recentClaims: 0,
      lastRefresh: new Date().toISOString(),
    };
  }
};

/**
 * Forces a recomputation of dashboard metrics, bypassing the cache.
 * Uses the same filters as the last cached computation, or empty filters
 * if no previous computation exists.
 *
 * @param {Object} [filters] - Optional filters. If not provided, uses the last cached filters.
 * @returns {Object} Freshly computed dashboard metrics.
 */
export const refreshCache = (filters) => {
  const effectiveFilters = filters || metricsCache.filters || {};
  return getMetrics({ ...effectiveFilters, skipCache: true });
};

/**
 * Invalidates the metrics cache, forcing the next getMetrics call to recompute.
 *
 * @returns {void}
 */
export const invalidateCache = () => {
  metricsCache = {
    metrics: null,
    filters: null,
    timestamp: null,
  };
};

/**
 * Returns metrics for a specific user (their own claims).
 *
 * @param {string} userId - The user ID to get metrics for.
 * @param {Object} [filters={}] - Additional filters.
 * @returns {Object} Dashboard metrics for the user's claims.
 */
export const getUserMetrics = (userId, filters = {}) => {
  if (!userId) {
    console.error('[dashboardService] getUserMetrics: userId is required.');
    return getMetrics({ ...filters, skipCache: true });
  }

  return getMetrics({ ...filters, submittedBy: userId, skipCache: true });
};

/**
 * Returns metrics for a specific department.
 *
 * @param {string} department - The department name.
 * @param {Object} [filters={}] - Additional filters.
 * @returns {Object} Dashboard metrics for the department.
 */
export const getDepartmentMetrics = (department, filters = {}) => {
  if (!department) {
    console.error('[dashboardService] getDepartmentMetrics: department is required.');
    return getMetrics({ ...filters, skipCache: true });
  }

  return getMetrics({ ...filters, department, skipCache: true });
};

/**
 * Returns a summary of pending approvals for a specific approver.
 *
 * @param {string} [approverId] - The approver's user ID. Defaults to current user.
 * @returns {Object} Summary of pending approvals.
 */
export const getApprovalSummary = (approverId) => {
  try {
    const pending = getPendingApprovals(approverId);

    const totalPending = pending.length;
    const totalAmount = pending.reduce((sum, claim) => sum + (claim.amount || 0), 0);

    const referenceDate = dayjs(REFERENCE_DATE);
    const overdue = pending.filter((claim) => isClaimOverdue(claim, referenceDate)).length;

    // Group by department
    const byDepartment = {};
    pending.forEach((claim) => {
      const dept = claim.department || 'Unknown';
      if (!byDepartment[dept]) {
        byDepartment[dept] = { count: 0, amount: 0 };
      }
      byDepartment[dept].count += 1;
      byDepartment[dept].amount += claim.amount || 0;
    });

    // Group by category
    const byCategory = {};
    pending.forEach((claim) => {
      const cat = claim.category || 'Unknown';
      if (!byCategory[cat]) {
        byCategory[cat] = { count: 0, amount: 0 };
      }
      byCategory[cat].count += 1;
      byCategory[cat].amount += claim.amount || 0;
    });

    return {
      totalPending,
      totalAmount,
      overdue,
      byDepartment,
      byCategory,
    };
  } catch (error) {
    console.error('[dashboardService] Error getting approval summary:', error);
    return {
      totalPending: 0,
      totalAmount: 0,
      overdue: 0,
      byDepartment: {},
      byCategory: {},
    };
  }
};

/**
 * Returns finance queue metrics.
 *
 * @param {Object} [filters={}] - Optional filters for the finance queue.
 * @returns {Object} Finance queue metrics.
 */
export const getFinanceQueueMetrics = (filters = {}) => {
  try {
    const pendingClaims = getFinancePendingClaims(filters);

    const totalPending = pendingClaims.length;
    const totalAmount = pendingClaims.reduce((sum, claim) => sum + (claim.amount || 0), 0);

    const referenceDate = dayjs(REFERENCE_DATE);
    const overdue = pendingClaims.filter((claim) => isClaimOverdue(claim, referenceDate)).length;

    // Group by department
    const byDepartment = {};
    pendingClaims.forEach((claim) => {
      const dept = claim.department || 'Unknown';
      if (!byDepartment[dept]) {
        byDepartment[dept] = { count: 0, amount: 0 };
      }
      byDepartment[dept].count += 1;
      byDepartment[dept].amount += claim.amount || 0;
    });

    // Group by category
    const byCategory = {};
    pendingClaims.forEach((claim) => {
      const cat = claim.category || 'Unknown';
      if (!byCategory[cat]) {
        byCategory[cat] = { count: 0, amount: 0 };
      }
      byCategory[cat].count += 1;
      byCategory[cat].amount += claim.amount || 0;
    });

    // Exceptions
    const exceptionsCount = pendingClaims.filter((claim) => hasPolicyException(claim)).length;

    return {
      totalPending,
      totalAmount,
      overdue,
      byDepartment,
      byCategory,
      exceptionsCount,
    };
  } catch (error) {
    console.error('[dashboardService] Error getting finance queue metrics:', error);
    return {
      totalPending: 0,
      totalAmount: 0,
      overdue: 0,
      byDepartment: {},
      byCategory: {},
      exceptionsCount: 0,
    };
  }
};

/**
 * Returns budget utilization metrics for all departments.
 *
 * @returns {Array<Object>} Array of budget utilization objects per department.
 */
export const getBudgetUtilization = () => {
  try {
    const budgets = getBudgets();

    return budgets.map((budget) => {
      const percentUsed = budget.totalBudget > 0
        ? (budget.spent / budget.totalBudget) * 100
        : 0;

      const remaining = budget.totalBudget - budget.spent;

      const categoryUtilization = {};
      if (budget.categories) {
        Object.keys(budget.categories).forEach((catName) => {
          const catBudget = budget.categories[catName];
          categoryUtilization[catName] = {
            budget: catBudget.budget || 0,
            spent: catBudget.spent || 0,
            remaining: (catBudget.budget || 0) - (catBudget.spent || 0),
            percentUsed: catBudget.budget > 0
              ? (catBudget.spent / catBudget.budget) * 100
              : 0,
          };
        });
      }

      return {
        department: budget.department,
        costCentre: budget.costCentre,
        period: budget.period,
        totalBudget: budget.totalBudget,
        spent: budget.spent,
        remaining,
        percentUsed,
        currency: budget.currency,
        categoryUtilization,
      };
    });
  } catch (error) {
    console.error('[dashboardService] Error getting budget utilization:', error);
    return [];
  }
};

/**
 * Returns trend data for claims over a date range, grouped by day or month.
 *
 * @param {Object} [options={}] - Options for trend computation.
 * @param {string} [options.startDate] - Start date (YYYY-MM-DD).
 * @param {string} [options.endDate] - End date (YYYY-MM-DD).
 * @param {string} [options.groupBy='day'] - Group by 'day' or 'month'.
 * @param {string} [options.department] - Filter by department.
 * @returns {Array<Object>} Array of trend data points.
 */
export const getClaimTrends = (options = {}) => {
  try {
    const startDate = options.startDate || dayjs(REFERENCE_DATE).subtract(30, 'day').format('YYYY-MM-DD');
    const endDate = options.endDate || REFERENCE_DATE;
    const groupBy = options.groupBy || 'day';

    const claimFilters = {
      startDate,
      endDate,
    };

    if (options.department) {
      claimFilters.department = options.department;
    }

    const claims = getClaims(claimFilters);

    const groups = {};
    const dateFormat = groupBy === 'month' ? 'YYYY-MM' : 'YYYY-MM-DD';

    claims.forEach((claim) => {
      const dateKey = dayjs(claim.expenseDate).format(dateFormat);
      if (!groups[dateKey]) {
        groups[dateKey] = { date: dateKey, count: 0, amount: 0 };
      }
      groups[dateKey].count += 1;
      groups[dateKey].amount += claim.amount || 0;
    });

    // Sort by date
    const trendData = Object.values(groups).sort((a, b) => {
      return a.date.localeCompare(b.date);
    });

    return trendData;
  } catch (error) {
    console.error('[dashboardService] Error getting claim trends:', error);
    return [];
  }
};

/**
 * Returns distinct departments found in claims data.
 *
 * @returns {string[]} Array of unique department names.
 */
export const getDistinctDepartments = () => {
  try {
    const claims = getClaims();
    const departments = new Set(
      claims.map((claim) => claim.department).filter(Boolean),
    );
    return Array.from(departments).sort();
  } catch (error) {
    console.error('[dashboardService] Error getting distinct departments:', error);
    return [];
  }
};

/**
 * Returns distinct cost centres found in claims data.
 *
 * @returns {string[]} Array of unique cost centre values.
 */
export const getDistinctCostCentres = () => {
  try {
    const claims = getClaims();
    const costCentres = new Set(
      claims.map((claim) => claim.costCentre).filter(Boolean),
    );
    return Array.from(costCentres).sort();
  } catch (error) {
    console.error('[dashboardService] Error getting distinct cost centres:', error);
    return [];
  }
};

/**
 * Returns distinct categories found in claims data.
 *
 * @returns {string[]} Array of unique category names.
 */
export const getDistinctCategories = () => {
  try {
    const claims = getClaims();
    const categories = new Set(
      claims.map((claim) => claim.category).filter(Boolean),
    );
    return Array.from(categories).sort();
  } catch (error) {
    console.error('[dashboardService] Error getting distinct categories:', error);
    return [];
  }
};

/**
 * Returns the timestamp of the last cache refresh.
 *
 * @returns {string|null} ISO timestamp of last refresh, or null if no cache.
 */
export const getLastRefreshTime = () => {
  if (metricsCache.metrics && metricsCache.metrics.lastRefresh) {
    return metricsCache.metrics.lastRefresh;
  }
  return null;
};