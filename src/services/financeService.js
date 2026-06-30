/**
 * Finance Review Service (FinanceQueueManager) for Enterprise Expense Tracker
 *
 * Manages the finance review queue for expense claims:
 * - getPendingClaims: retrieves claims in 'Pending Finance Review' status with filtering
 * - approveClaim: sets claim status to 'Finance Approved'
 * - returnForCorrection: sets claim status to 'Returned for Correction'
 * - getFinanceStats: returns aggregate statistics for the finance queue
 * - getClaimsByDateRange: retrieves finance-relevant claims within a date range
 *
 * All actions trigger audit logging and notifications.
 * All data is persisted in localStorage.
 */

import dayjs from 'dayjs';
import {
  getExpenses,
  setExpenses,
  getCurrentUser,
  getUsers,
} from './storageService.js';
import { hasPermission } from './accessControlService.js';
import { addLog } from './auditService.js';
import {
  getClaims,
  getClaimById,
  updateClaimStatus,
} from './claimService.js';
import {
  createNotification,
  notifyClaimApproved,
  notifyClaimReturned,
} from './notificationService.js';
import { EXPENSE_STATUS, NOTIFICATION_TYPES } from '../constants.js';

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Retrieves claims pending finance review with optional filtering.
 *
 * @param {Object} [filters={}] - Optional filters.
 * @param {string} [filters.department] - Filter by department.
 * @param {string} [filters.category] - Filter by expense category.
 * @param {number} [filters.minAmount] - Minimum amount filter.
 * @param {number} [filters.maxAmount] - Maximum amount filter.
 * @param {boolean} [filters.exceptionFlag] - Filter by exception flag (claims with policy exceptions).
 * @param {string} [filters.search] - Search in title and description.
 * @param {string} [filters.costCentre] - Filter by cost centre.
 * @param {string} [filters.currency] - Filter by currency.
 * @param {string} [filters.sortBy='createdAt'] - Field to sort by.
 * @param {string} [filters.sortOrder='desc'] - Sort order: 'asc' or 'desc'.
 * @returns {Array<Object>} Filtered and sorted claims pending finance review.
 */
export const getPendingClaims = (filters = {}) => {
  try {
    const baseFilters = {
      status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
      sortBy: filters.sortBy || 'createdAt',
      sortOrder: filters.sortOrder || 'desc',
    };

    if (filters.department) {
      baseFilters.department = filters.department;
    }

    if (filters.category) {
      baseFilters.category = filters.category;
    }

    if (filters.minAmount !== undefined && filters.minAmount !== null) {
      baseFilters.minAmount = filters.minAmount;
    }

    if (filters.maxAmount !== undefined && filters.maxAmount !== null) {
      baseFilters.maxAmount = filters.maxAmount;
    }

    if (filters.search) {
      baseFilters.search = filters.search;
    }

    if (filters.costCentre) {
      baseFilters.costCentre = filters.costCentre;
    }

    if (filters.currency) {
      baseFilters.currency = filters.currency;
    }

    let claims = getClaims(baseFilters);

    // Filter by exception flag if specified
    if (filters.exceptionFlag !== undefined && filters.exceptionFlag !== null) {
      claims = claims.filter((claim) => {
        const hasException = !!(claim.exception_flag || claim.exceptionFlag);
        return filters.exceptionFlag ? hasException : !hasException;
      });
    }

    return claims;
  } catch (error) {
    console.error('[financeService] Error getting pending claims:', error);
    return [];
  }
};

/**
 * Approves a claim from the finance review queue.
 * Transitions the claim to 'Finance Approved' status, then to
 * 'Ready for Reimbursement'. Triggers audit logging and notifications.
 *
 * @param {string} claimId - The ID of the claim to approve.
 * @param {string} [reviewerName=''] - The name of the finance reviewer (for display purposes).
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.comments=''] - Approval comments.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const approveClaim = (claimId, reviewerName = '', options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'approve')) {
    throw new Error('Unauthorized: insufficient permissions to approve expenses.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  if (claim.status !== EXPENSE_STATUS.PENDING_FINANCE_REVIEW) {
    throw new Error(`Cannot approve claim in "${claim.status}" status. Claim must be in "Pending Finance Review" status.`);
  }

  const comments = options.comments || '';
  const displayName = reviewerName || `${currentUser.firstName} ${currentUser.lastName}`;

  // Transition to Finance Approved
  const updatedClaim = updateClaimStatus(claimId, EXPENSE_STATUS.FINANCE_APPROVED, {
    comments: comments || `Finance approved by ${displayName}.`,
  });

  // Transition to Ready for Reimbursement
  let finalClaim;
  try {
    finalClaim = updateClaimStatus(claimId, EXPENSE_STATUS.READY_FOR_REIMBURSEMENT, {
      comments: `Finance approved. Ready for reimbursement. Reviewed by ${displayName}.`,
    });
  } catch (transitionError) {
    console.error('[financeService] Error transitioning to ready for reimbursement:', transitionError);
    // Return the finance-approved claim even if the next transition fails
    finalClaim = updatedClaim;
  }

  // Send approval notification to the submitter
  try {
    notifyClaimApproved(finalClaim || updatedClaim, currentUser.id);
  } catch (notifError) {
    console.error('[financeService] Error sending approval notification:', notifError);
  }

  return finalClaim || updatedClaim;
};

/**
 * Returns a claim for correction from the finance review queue.
 * Transitions the claim to 'Returned for Correction' status.
 * Triggers audit logging and notifications.
 *
 * @param {string} claimId - The ID of the claim to return.
 * @param {string} [reason=''] - The reason for returning the claim.
 * @param {string} [reviewerName=''] - The name of the finance reviewer (for display purposes).
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.comments=''] - Additional comments.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const returnForCorrection = (claimId, reason = '', reviewerName = '', options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'approve')) {
    throw new Error('Unauthorized: insufficient permissions to return claims for correction.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  if (claim.status !== EXPENSE_STATUS.PENDING_FINANCE_REVIEW) {
    throw new Error(`Cannot return claim in "${claim.status}" status. Claim must be in "Pending Finance Review" status.`);
  }

  const displayName = reviewerName || `${currentUser.firstName} ${currentUser.lastName}`;
  const returnReason = reason || options.comments || '';

  const updatedClaim = updateClaimStatus(claimId, EXPENSE_STATUS.RETURNED_FOR_CORRECTION, {
    reason: returnReason,
    comments: returnReason || `Returned for correction by ${displayName}.`,
  });

  // Send return notification to the submitter
  try {
    notifyClaimReturned(updatedClaim, currentUser.id, returnReason);
  } catch (notifError) {
    console.error('[financeService] Error sending return notification:', notifError);
  }

  return updatedClaim;
};

/**
 * Rejects a claim from the finance review queue.
 * Transitions the claim to 'Rejected' status.
 * Triggers audit logging and notifications.
 *
 * @param {string} claimId - The ID of the claim to reject.
 * @param {string} [reason=''] - The reason for rejection.
 * @param {string} [reviewerName=''] - The name of the finance reviewer.
 * @param {Object} [options={}] - Additional options.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const rejectClaim = (claimId, reason = '', reviewerName = '', options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'reject')) {
    throw new Error('Unauthorized: insufficient permissions to reject expenses.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  if (claim.status !== EXPENSE_STATUS.PENDING_FINANCE_REVIEW) {
    throw new Error(`Cannot reject claim in "${claim.status}" status. Claim must be in "Pending Finance Review" status.`);
  }

  const displayName = reviewerName || `${currentUser.firstName} ${currentUser.lastName}`;
  const rejectionReason = reason || options.comments || '';

  const updatedClaim = updateClaimStatus(claimId, EXPENSE_STATUS.REJECTED, {
    reason: rejectionReason,
    comments: rejectionReason || `Rejected by finance reviewer ${displayName}.`,
  });

  // Send rejection notification to the submitter
  try {
    const users = getUsers();
    const submitterName = claim.submittedBy;
    let message = `Your expense "${claim.title}" has been rejected by finance reviewer ${displayName}.`;
    if (rejectionReason) {
      message += ` Reason: ${rejectionReason}`;
    }

    createNotification(
      claim.submittedBy,
      NOTIFICATION_TYPES.EXPENSE_REJECTED,
      message,
      claim.id,
      { title: 'Expense Rejected by Finance' },
    );
  } catch (notifError) {
    console.error('[financeService] Error sending rejection notification:', notifError);
  }

  return updatedClaim;
};

/**
 * Returns aggregate statistics for the finance review queue.
 *
 * @returns {Object} Statistics object with counts and totals.
 */
export const getFinanceStats = () => {
  try {
    const pendingClaims = getPendingClaims();

    const totalPending = pendingClaims.length;
    const totalAmount = pendingClaims.reduce((sum, claim) => sum + (claim.amount || 0), 0);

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

    // Count claims with exceptions
    const exceptionsCount = pendingClaims.filter(
      (claim) => !!(claim.exception_flag || claim.exceptionFlag),
    ).length;

    // Get recently approved/rejected claims
    const financeApproved = getClaims({ status: EXPENSE_STATUS.FINANCE_APPROVED });
    const readyForReimbursement = getClaims({ status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT });
    const reimbursed = getClaims({ status: EXPENSE_STATUS.REIMBURSED });

    return {
      totalPending,
      totalAmount,
      byDepartment,
      byCategory,
      exceptionsCount,
      financeApprovedCount: financeApproved.length,
      readyForReimbursementCount: readyForReimbursement.length,
      reimbursedCount: reimbursed.length,
    };
  } catch (error) {
    console.error('[financeService] Error getting finance stats:', error);
    return {
      totalPending: 0,
      totalAmount: 0,
      byDepartment: {},
      byCategory: {},
      exceptionsCount: 0,
      financeApprovedCount: 0,
      readyForReimbursementCount: 0,
      reimbursedCount: 0,
    };
  }
};

/**
 * Retrieves finance-relevant claims within a date range.
 * Includes claims in finance review, finance approved, ready for reimbursement,
 * and reimbursed statuses.
 *
 * @param {string} startDate - Start date (YYYY-MM-DD or ISO string).
 * @param {string} endDate - End date (YYYY-MM-DD or ISO string).
 * @param {Object} [filters={}] - Additional filters.
 * @param {string} [filters.department] - Filter by department.
 * @param {string} [filters.category] - Filter by category.
 * @param {string} [filters.status] - Filter by specific status.
 * @returns {Array<Object>} Claims matching the criteria.
 */
export const getClaimsByDateRange = (startDate, endDate, filters = {}) => {
  if (!startDate || !endDate) {
    console.error('[financeService] getClaimsByDateRange: startDate and endDate are required.');
    return [];
  }

  try {
    const financeStatuses = [
      EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
      EXPENSE_STATUS.FINANCE_APPROVED,
      EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
      EXPENSE_STATUS.REIMBURSED,
    ];

    const queryFilters = {
      startDate,
      endDate,
      sortBy: 'expenseDate',
      sortOrder: 'desc',
    };

    if (filters.status) {
      queryFilters.status = filters.status;
    } else {
      queryFilters.statuses = financeStatuses;
    }

    if (filters.department) {
      queryFilters.department = filters.department;
    }

    if (filters.category) {
      queryFilters.category = filters.category;
    }

    return getClaims(queryFilters);
  } catch (error) {
    console.error('[financeService] Error getting claims by date range:', error);
    return [];
  }
};

/**
 * Returns the count of claims pending finance review.
 *
 * @returns {number} Count of pending finance review claims.
 */
export const getPendingCount = () => {
  try {
    return getPendingClaims().length;
  } catch (error) {
    console.error('[financeService] Error getting pending count:', error);
    return 0;
  }
};

/**
 * Returns the total amount of claims pending finance review.
 *
 * @returns {number} Total amount of pending claims.
 */
export const getPendingTotalAmount = () => {
  try {
    const claims = getPendingClaims();
    return claims.reduce((sum, claim) => sum + (claim.amount || 0), 0);
  } catch (error) {
    console.error('[financeService] Error getting pending total amount:', error);
    return 0;
  }
};

/**
 * Checks whether the current user can perform finance review actions.
 *
 * @returns {boolean} true if the current user has finance review permissions.
 */
export const canPerformFinanceReview = () => {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      return false;
    }

    return hasPermission(currentUser.role, 'expenses', 'approve') &&
      (currentUser.role === 'Finance' || currentUser.role === 'Admin');
  } catch (error) {
    console.error('[financeService] Error checking finance review permission:', error);
    return false;
  }
};

/**
 * Returns distinct departments found in the pending finance review queue.
 *
 * @returns {string[]} Array of unique department names.
 */
export const getPendingDepartments = () => {
  try {
    const claims = getPendingClaims();
    const departments = new Set(
      claims.map((claim) => claim.department).filter(Boolean),
    );
    return Array.from(departments).sort();
  } catch (error) {
    console.error('[financeService] Error getting pending departments:', error);
    return [];
  }
};

/**
 * Returns distinct categories found in the pending finance review queue.
 *
 * @returns {string[]} Array of unique category names.
 */
export const getPendingCategories = () => {
  try {
    const claims = getPendingClaims();
    const categories = new Set(
      claims.map((claim) => claim.category).filter(Boolean),
    );
    return Array.from(categories).sort();
  } catch (error) {
    console.error('[financeService] Error getting pending categories:', error);
    return [];
  }
};