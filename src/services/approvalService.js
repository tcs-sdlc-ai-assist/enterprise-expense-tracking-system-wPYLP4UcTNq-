/**
 * Approval Workflow Service (ApprovalRouter) for Enterprise Expense Tracker
 *
 * Routes claims to correct approver(s) based on routing rules (manager,
 * cost centre, amount, department). Supports multi-level approval sequencing.
 * Handles routing exceptions when no valid approver is found.
 * Provides escalation checks for stale claims.
 * Exposes approveClaim, rejectClaim, requestClarification with reason
 * logging and audit trail integration.
 */

import dayjs from 'dayjs';
import {
  getExpenses,
  setExpenses,
  getCurrentUser,
  getUsers,
  getItem,
} from './storageService.js';
import { hasPermission } from './accessControlService.js';
import { addLog } from './auditService.js';
import {
  updateClaimStatus,
  getClaimById,
  getClaims,
} from './claimService.js';
import { addRoutingException } from './configService.js';
import { EXPENSE_STATUS } from '../constants.js';

/**
 * localStorage key for approval routing rules (matches configService)
 * @type {string}
 */
const APPROVAL_ROUTING_KEY = 'eet_approval_routing';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Loads approval routing rules from localStorage.
 *
 * @param {boolean} [activeOnly=true] - If true, return only active rules.
 * @returns {Array<Object>} Array of approval routing rule objects.
 */
const loadRoutingRules = (activeOnly = true) => {
  try {
    const routes = getItem(APPROVAL_ROUTING_KEY, []);
    if (activeOnly) {
      return routes.filter((route) => route.isActive !== false);
    }
    return routes;
  } catch (error) {
    console.error('[approvalService] Error loading routing rules:', error);
    return [];
  }
};

/**
 * Finds the matching routing rule for a given claim based on conditions
 * (category, amount range). Returns the most specific match.
 *
 * @param {Object} claim - The claim to match.
 * @param {Array<Object>} rules - Array of routing rules.
 * @returns {Object|null} The best matching routing rule, or null.
 */
const findMatchingRoute = (claim, rules) => {
  if (!claim || !rules || rules.length === 0) {
    return null;
  }

  // Score each rule for specificity; higher score = more specific
  let bestMatch = null;
  let bestScore = -1;

  rules.forEach((rule) => {
    const conditions = rule.conditions || {};
    let matches = true;
    let score = 0;

    // Category condition
    if (conditions.category) {
      const claimCategoryId = claim.category
        ? claim.category.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
        : '';
      if (claimCategoryId !== conditions.category && claim.category !== conditions.category) {
        matches = false;
      } else {
        score += 10; // Category match is highly specific
      }
    }

    // Amount range condition
    if (conditions.minAmount !== undefined && conditions.minAmount !== null) {
      if (claim.amount < conditions.minAmount) {
        matches = false;
      } else {
        score += 1;
      }
    }

    if (conditions.maxAmount !== undefined && conditions.maxAmount !== null) {
      if (claim.amount > conditions.maxAmount) {
        matches = false;
      } else {
        score += 1;
      }
    }

    // Department condition
    if (conditions.department) {
      if (claim.department !== conditions.department) {
        matches = false;
      } else {
        score += 5;
      }
    }

    // Cost centre condition
    if (conditions.costCentre) {
      if (claim.costCentre !== conditions.costCentre) {
        matches = false;
      } else {
        score += 5;
      }
    }

    if (matches && score > bestScore) {
      bestScore = score;
      bestMatch = rule;
    }
  });

  return bestMatch;
};

/**
 * Resolves the approver user for a given claim based on the submitter's
 * manager assignment and department.
 *
 * @param {Object} claim - The claim to find an approver for.
 * @param {string} approverRole - The role of the approver to find (e.g. 'Manager', 'Finance').
 * @returns {Object|null} The approver user object, or null if not found.
 */
const resolveApprover = (claim, approverRole) => {
  try {
    const users = getUsers();

    if (approverRole === 'Manager') {
      // First try the submitter's assigned manager
      const submitter = users.find((u) => u.id === claim.submittedBy);
      if (submitter && submitter.managerId) {
        const manager = users.find((u) => u.id === submitter.managerId);
        if (manager && manager.role === 'Manager') {
          return manager;
        }
      }

      // Fallback: find a manager in the same department
      const departmentManager = users.find(
        (u) => u.role === 'Manager' && u.department === claim.department,
      );
      if (departmentManager) {
        return departmentManager;
      }

      // Fallback: find any manager
      const anyManager = users.find((u) => u.role === 'Manager');
      return anyManager || null;
    }

    if (approverRole === 'Finance') {
      // Find a finance user
      const financeUser = users.find((u) => u.role === 'Finance');
      return financeUser || null;
    }

    if (approverRole === 'Admin') {
      const adminUser = users.find((u) => u.role === 'Admin');
      return adminUser || null;
    }

    return null;
  } catch (error) {
    console.error('[approvalService] Error resolving approver:', error);
    return null;
  }
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Routes a claim for approval based on configured routing rules.
 * Determines the correct approver(s) and transitions the claim status
 * to the appropriate pending approval state.
 *
 * If auto-approve conditions are met, the claim is automatically approved.
 * If no valid approver is found, a routing exception is created.
 *
 * @param {string} claimId - The ID of the claim to route.
 * @returns {Object} Result object with { success: boolean, route: Object|null, approver: Object|null, message: string }.
 * @throws {Error} If claim not found or user not authenticated.
 */
export const routeForApproval = (claimId) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  // Only route claims that are in Submitted status
  if (claim.status !== EXPENSE_STATUS.SUBMITTED) {
    throw new Error(`Cannot route claim in "${claim.status}" status. Only Submitted claims can be routed.`);
  }

  const rules = loadRoutingRules(true);
  const matchedRoute = findMatchingRoute(claim, rules);

  // Check for auto-approve
  if (matchedRoute && matchedRoute.autoApprove) {
    try {
      // Auto-approve: transition directly through the approval chain
      updateClaimStatus(claimId, EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);

      // For auto-approve, we simulate immediate approval
      const expenses = getExpenses();
      const index = expenses.findIndex((exp) => exp.id === claimId);
      if (index !== -1) {
        const now = new Date().toISOString();
        expenses[index] = {
          ...expenses[index],
          status: EXPENSE_STATUS.APPROVED_BY_MANAGER,
          approvedBy: 'system',
          approvedAt: now,
          updatedAt: now,
        };
        setExpenses(expenses);

        addLog({
          actor: currentUser.id,
          action: 'auto_approved',
          target: claimId,
          details: `Claim "${claim.title}" auto-approved per routing rule "${matchedRoute.name}" (amount: $${claim.amount.toFixed(2)}).`,
          previousStatus: EXPENSE_STATUS.SUBMITTED,
          newStatus: EXPENSE_STATUS.APPROVED_BY_MANAGER,
        });
      }

      return {
        success: true,
        route: matchedRoute,
        approver: null,
        autoApproved: true,
        message: `Claim auto-approved per routing rule "${matchedRoute.name}".`,
      };
    } catch (error) {
      console.error('[approvalService] Error during auto-approval:', error);
      throw error;
    }
  }

  // Determine the approval steps
  const steps = matchedRoute ? matchedRoute.steps : [
    { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews and approves' },
  ];

  if (!steps || steps.length === 0) {
    // No steps defined and not auto-approve; default to manager approval
    const defaultApprover = resolveApprover(claim, 'Manager');
    if (!defaultApprover) {
      // Routing exception: no valid approver found
      try {
        addRoutingException({
          claimId,
          reason: 'No valid manager approver found for claim.',
          details: `Claim "${claim.title}" (department: ${claim.department}, amount: $${claim.amount.toFixed(2)}) could not be routed. No manager found.`,
        });
      } catch (excError) {
        console.error('[approvalService] Failed to create routing exception:', excError);
      }

      try {
        addLog({
          actor: currentUser.id,
          action: 'routing_exception',
          target: claimId,
          details: `Routing exception: no valid approver found for claim "${claim.title}".`,
          previousStatus: claim.status,
          newStatus: claim.status,
        });
      } catch (logError) {
        console.error('[approvalService] Failed to write audit log for routing exception:', logError);
      }

      return {
        success: false,
        route: null,
        approver: null,
        autoApproved: false,
        message: 'Routing exception: no valid approver found. An admin has been notified.',
      };
    }

    // Route to manager
    try {
      updateClaimStatus(claimId, EXPENSE_STATUS.PENDING_MANAGER_APPROVAL);
    } catch (statusError) {
      console.error('[approvalService] Error updating claim status:', statusError);
      throw statusError;
    }

    return {
      success: true,
      route: null,
      approver: defaultApprover,
      autoApproved: false,
      message: `Claim routed to ${defaultApprover.firstName} ${defaultApprover.lastName} for manager approval.`,
    };
  }

  // Process the first step in the approval sequence
  const firstStep = steps.sort((a, b) => a.order - b.order)[0];
  const approver = resolveApprover(claim, firstStep.approverRole);

  if (!approver) {
    // Routing exception: no valid approver found for the first step
    try {
      addRoutingException({
        claimId,
        reason: `No valid ${firstStep.approverRole} approver found for claim.`,
        details: `Claim "${claim.title}" (department: ${claim.department}, amount: $${claim.amount.toFixed(2)}) could not be routed. No ${firstStep.approverRole} found.`,
      });
    } catch (excError) {
      console.error('[approvalService] Failed to create routing exception:', excError);
    }

    try {
      addLog({
        actor: currentUser.id,
        action: 'routing_exception',
        target: claimId,
        details: `Routing exception: no valid ${firstStep.approverRole} approver found for claim "${claim.title}".`,
        previousStatus: claim.status,
        newStatus: claim.status,
      });
    } catch (logError) {
      console.error('[approvalService] Failed to write audit log for routing exception:', logError);
    }

    return {
      success: false,
      route: matchedRoute,
      approver: null,
      autoApproved: false,
      message: `Routing exception: no valid ${firstStep.approverRole} approver found. An admin has been notified.`,
    };
  }

  // Determine the target status based on the approver role
  let targetStatus = EXPENSE_STATUS.PENDING_MANAGER_APPROVAL;
  if (firstStep.approverRole === 'Finance') {
    targetStatus = EXPENSE_STATUS.PENDING_FINANCE_REVIEW;
  }

  try {
    updateClaimStatus(claimId, targetStatus);
  } catch (statusError) {
    console.error('[approvalService] Error updating claim status:', statusError);
    throw statusError;
  }

  return {
    success: true,
    route: matchedRoute,
    approver,
    autoApproved: false,
    steps,
    message: `Claim routed to ${approver.firstName} ${approver.lastName} (${firstStep.approverRole}) for approval.`,
  };
};

/**
 * Gets the approval sequence (steps) for a given claim based on routing rules.
 *
 * @param {Object} claim - The claim to get the approval sequence for.
 * @returns {Array<Object>} Array of approval step objects, sorted by order.
 */
export const getApprovalSequence = (claim) => {
  if (!claim) {
    return [];
  }

  const rules = loadRoutingRules(true);
  const matchedRoute = findMatchingRoute(claim, rules);

  if (!matchedRoute) {
    // Default: single manager approval step
    return [
      { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews and approves' },
    ];
  }

  if (matchedRoute.autoApprove) {
    return [];
  }

  const steps = matchedRoute.steps || [];
  return [...steps].sort((a, b) => a.order - b.order);
};

/**
 * Determines the next approval step for a claim based on its current status
 * and the routing rules.
 *
 * @param {string} claimId - The claim ID.
 * @returns {Object|null} The next approval step, or null if no more steps.
 */
export const getNextApprovalStep = (claimId) => {
  if (!claimId) {
    return null;
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    return null;
  }

  const sequence = getApprovalSequence(claim);
  if (sequence.length === 0) {
    return null;
  }

  // Determine which step we're on based on current status
  if (claim.status === EXPENSE_STATUS.SUBMITTED || claim.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL) {
    // First step (Manager)
    return sequence.find((step) => step.approverRole === 'Manager') || sequence[0];
  }

  if (claim.status === EXPENSE_STATUS.APPROVED_BY_MANAGER || claim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW) {
    // Second step (Finance) if exists
    const financeStep = sequence.find((step) => step.approverRole === 'Finance');
    if (financeStep) {
      return financeStep;
    }
    return null;
  }

  return null;
};

/**
 * Approves a claim. Transitions the claim to the appropriate approved status
 * based on the current user's role and the approval sequence.
 *
 * @param {string} claimId - The ID of the claim to approve.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.comments=''] - Approval comments.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const approveClaim = (claimId, options = {}) => {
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

  const comments = options.comments || '';

  // Determine the target status based on current user role and claim status
  let newStatus;

  if (currentUser.role === 'Manager' || currentUser.role === 'Admin') {
    if (
      claim.status === EXPENSE_STATUS.SUBMITTED ||
      claim.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL
    ) {
      newStatus = EXPENSE_STATUS.APPROVED_BY_MANAGER;
    } else if (claim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW && currentUser.role === 'Admin') {
      newStatus = EXPENSE_STATUS.FINANCE_APPROVED;
    } else {
      throw new Error(`Cannot approve claim in "${claim.status}" status with role "${currentUser.role}".`);
    }
  } else if (currentUser.role === 'Finance') {
    if (claim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW) {
      newStatus = EXPENSE_STATUS.FINANCE_APPROVED;
    } else {
      throw new Error(`Cannot approve claim in "${claim.status}" status with Finance role.`);
    }
  } else {
    throw new Error('Unauthorized: your role cannot approve expenses.');
  }

  const updatedClaim = updateClaimStatus(claimId, newStatus, { comments });

  // After manager approval, check if finance review is needed
  if (newStatus === EXPENSE_STATUS.APPROVED_BY_MANAGER) {
    const sequence = getApprovalSequence(claim);
    const hasFinanceStep = sequence.some((step) => step.approverRole === 'Finance');

    if (hasFinanceStep) {
      // Route to finance review
      try {
        updateClaimStatus(claimId, EXPENSE_STATUS.PENDING_FINANCE_REVIEW, {
          comments: 'Routed to finance for review after manager approval.',
        });
        return getClaimById(claimId);
      } catch (routeError) {
        console.error('[approvalService] Error routing to finance after manager approval:', routeError);
        // Return the manager-approved claim even if finance routing fails
        return updatedClaim;
      }
    }
  }

  // After finance approval, mark as ready for reimbursement
  if (newStatus === EXPENSE_STATUS.FINANCE_APPROVED) {
    try {
      updateClaimStatus(claimId, EXPENSE_STATUS.READY_FOR_REIMBURSEMENT, {
        comments: 'Finance approved. Ready for reimbursement.',
      });
      return getClaimById(claimId);
    } catch (routeError) {
      console.error('[approvalService] Error transitioning to ready for reimbursement:', routeError);
      return updatedClaim;
    }
  }

  return updatedClaim;
};

/**
 * Rejects a claim with a reason. Transitions the claim to Rejected status.
 *
 * @param {string} claimId - The ID of the claim to reject.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.reason=''] - Rejection reason (required).
 * @param {string} [options.comments=''] - Additional comments.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const rejectClaim = (claimId, options = {}) => {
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

  const reason = options.reason || options.comments || '';

  // Validate that the claim is in a rejectable status
  const rejectableStatuses = [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  ];

  if (!rejectableStatuses.includes(claim.status)) {
    throw new Error(`Cannot reject claim in "${claim.status}" status.`);
  }

  return updateClaimStatus(claimId, EXPENSE_STATUS.REJECTED, { reason, comments: reason });
};

/**
 * Requests clarification on a claim. Transitions the claim to
 * Clarification Required status.
 *
 * @param {string} claimId - The ID of the claim to request clarification on.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.reason=''] - Clarification reason (required).
 * @param {string} [options.comments=''] - Additional comments.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const requestClarification = (claimId, options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'approve')) {
    throw new Error('Unauthorized: insufficient permissions to request clarification.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  const reason = options.reason || options.comments || '';

  // Validate that the claim is in a status that allows clarification requests
  const clarifiableStatuses = [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  ];

  if (!clarifiableStatuses.includes(claim.status)) {
    throw new Error(`Cannot request clarification for claim in "${claim.status}" status.`);
  }

  return updateClaimStatus(claimId, EXPENSE_STATUS.CLARIFICATION_REQUIRED, { reason, comments: reason });
};

/**
 * Returns a claim for correction. Transitions the claim to
 * Returned for Correction status.
 *
 * @param {string} claimId - The ID of the claim to return.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.reason=''] - Return reason (required).
 * @param {string} [options.comments=''] - Additional comments.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const returnForCorrection = (claimId, options = {}) => {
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

  const reason = options.reason || options.comments || '';

  // Validate that the claim is in a status that allows returning
  const returnableStatuses = [
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  ];

  if (!returnableStatuses.includes(claim.status)) {
    throw new Error(`Cannot return claim in "${claim.status}" status for correction.`);
  }

  return updateClaimStatus(claimId, EXPENSE_STATUS.RETURNED_FOR_CORRECTION, { reason, comments: reason });
};

/**
 * Checks for claims that need escalation based on how long they have been
 * pending approval. Claims pending >2 days get a reminder flag, and claims
 * pending >5 days get an escalation flag.
 *
 * @param {Object} [options={}] - Optional configuration.
 * @param {number} [options.reminderDays=2] - Days after which a reminder is flagged.
 * @param {number} [options.escalationDays=5] - Days after which escalation is flagged.
 * @param {string} [options.referenceDate] - Reference date for calculations (ISO string). Defaults to now.
 * @returns {{ reminders: Array<Object>, escalations: Array<Object> }}
 *   Object containing arrays of claims needing reminders and escalations.
 */
export const checkEscalation = (options = {}) => {
  const reminderDays = options.reminderDays !== undefined ? options.reminderDays : 2;
  const escalationDays = options.escalationDays !== undefined ? options.escalationDays : 5;
  const referenceDate = options.referenceDate ? dayjs(options.referenceDate) : dayjs();

  const reminders = [];
  const escalations = [];

  try {
    // Get all claims in pending approval statuses
    const pendingStatuses = [
      EXPENSE_STATUS.SUBMITTED,
      EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
      EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    ];

    const pendingClaims = getClaims({ statuses: pendingStatuses });

    pendingClaims.forEach((claim) => {
      // Determine when the claim entered the pending state
      const pendingSince = claim.submittedAt || claim.updatedAt || claim.createdAt;
      if (!pendingSince) {
        return;
      }

      const pendingDate = dayjs(pendingSince);
      const daysPending = referenceDate.diff(pendingDate, 'day');

      if (daysPending >= escalationDays) {
        escalations.push({
          ...claim,
          daysPending,
          escalationType: 'escalation',
          message: `Claim "${claim.title}" has been pending for ${daysPending} days and requires escalation.`,
        });
      } else if (daysPending >= reminderDays) {
        reminders.push({
          ...claim,
          daysPending,
          escalationType: 'reminder',
          message: `Claim "${claim.title}" has been pending for ${daysPending} days. A reminder should be sent.`,
        });
      }
    });
  } catch (error) {
    console.error('[approvalService] Error checking escalation:', error);
  }

  return { reminders, escalations };
};

/**
 * Gets all claims pending approval for a specific approver based on their
 * role and department.
 *
 * @param {string} [approverId] - The approver's user ID. Defaults to current user.
 * @returns {Array<Object>} Array of claims pending the approver's action.
 */
export const getPendingApprovals = (approverId) => {
  try {
    const users = getUsers();
    const userId = approverId || (getCurrentUser() ? getCurrentUser().id : null);

    if (!userId) {
      return [];
    }

    const user = users.find((u) => u.id === userId);
    if (!user) {
      return [];
    }

    if (user.role === 'Manager') {
      return getClaims({
        department: user.department,
        statuses: [
          EXPENSE_STATUS.SUBMITTED,
          EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        ],
      });
    }

    if (user.role === 'Finance') {
      return getClaims({
        status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
      });
    }

    if (user.role === 'Admin') {
      return getClaims({
        statuses: [
          EXPENSE_STATUS.SUBMITTED,
          EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
          EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
        ],
      });
    }

    return [];
  } catch (error) {
    console.error('[approvalService] Error getting pending approvals:', error);
    return [];
  }
};

/**
 * Gets the count of claims pending approval for a specific approver.
 *
 * @param {string} [approverId] - The approver's user ID. Defaults to current user.
 * @returns {number} Count of pending approvals.
 */
export const getPendingApprovalCount = (approverId) => {
  return getPendingApprovals(approverId).length;
};

/**
 * Processes a reimbursement for a claim. Transitions the claim to
 * Reimbursed status.
 *
 * @param {string} claimId - The ID of the claim to reimburse.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.comments=''] - Reimbursement comments.
 * @param {string} [options.paymentReference=''] - Payment reference number.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const processReimbursement = (claimId, options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'reimburse')) {
    throw new Error('Unauthorized: insufficient permissions to process reimbursements.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  if (claim.status !== EXPENSE_STATUS.READY_FOR_REIMBURSEMENT) {
    throw new Error(`Cannot reimburse claim in "${claim.status}" status. Claim must be in "Ready for Reimbursement" status.`);
  }

  const comments = options.comments || '';

  const updatedClaim = updateClaimStatus(claimId, EXPENSE_STATUS.REIMBURSED, { comments });

  // If a payment reference was provided, update the claim
  if (options.paymentReference) {
    try {
      const expenses = getExpenses();
      const index = expenses.findIndex((exp) => exp.id === claimId);
      if (index !== -1) {
        expenses[index] = {
          ...expenses[index],
          paymentReference: options.paymentReference,
          updatedAt: new Date().toISOString(),
        };
        setExpenses(expenses);
      }
    } catch (error) {
      console.error('[approvalService] Error updating payment reference:', error);
    }
  }

  return updatedClaim;
};

/**
 * Cancels a claim. Transitions the claim to Cancelled status.
 *
 * @param {string} claimId - The ID of the claim to cancel.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.reason=''] - Cancellation reason.
 * @returns {Object} The updated claim.
 * @throws {Error} If claim not found, user lacks permission, or invalid status.
 */
export const cancelClaim = (claimId, options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const claim = getClaimById(claimId);
  if (!claim) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  // Only the submitter or admin can cancel
  if (claim.submittedBy !== currentUser.id && currentUser.role !== 'Admin') {
    if (!hasPermission(currentUser.role, 'expenses', 'cancel')) {
      throw new Error('Unauthorized: insufficient permissions to cancel this expense.');
    }
  }

  const reason = options.reason || '';

  // Terminal statuses cannot be cancelled
  const terminalStatuses = [
    EXPENSE_STATUS.REIMBURSED,
    EXPENSE_STATUS.REJECTED,
    EXPENSE_STATUS.CANCELLED,
  ];

  if (terminalStatuses.includes(claim.status)) {
    throw new Error(`Cannot cancel claim in "${claim.status}" status.`);
  }

  return updateClaimStatus(claimId, EXPENSE_STATUS.CANCELLED, { reason, comments: reason });
};

/**
 * Gets the approval history for a claim, including all approval-related
 * audit log entries.
 *
 * @param {string} claimId - The claim ID to get approval history for.
 * @returns {Array<Object>} Array of approval-related audit log entries.
 */
export const getApprovalHistory = (claimId) => {
  if (!claimId) {
    return [];
  }

  try {
    const { getLogs } = require('./auditService.js');
    const approvalActions = [
      'submitted',
      'routed_to_manager',
      'manager_approved',
      'rejected',
      'clarification_requested',
      'returned',
      'routed_to_finance',
      'finance_approved',
      'ready_for_reimbursement',
      'reimbursed',
      'cancelled',
      'auto_approved',
      'routing_exception',
    ];

    return getLogs({
      claimId,
      actions: approvalActions,
      sortOrder: 'asc',
    });
  } catch (error) {
    console.error('[approvalService] Error getting approval history:', error);
    return [];
  }
};

/**
 * Checks whether a user can approve a specific claim based on their role,
 * department, and the claim's current status.
 *
 * @param {string} userId - The user ID to check.
 * @param {string} claimId - The claim ID to check.
 * @returns {boolean} true if the user can approve the claim.
 */
export const canUserApproveClaim = (userId, claimId) => {
  if (!userId || !claimId) {
    return false;
  }

  try {
    const users = getUsers();
    const user = users.find((u) => u.id === userId);
    if (!user) {
      return false;
    }

    const claim = getClaimById(claimId);
    if (!claim) {
      return false;
    }

    // Cannot approve own claims
    if (claim.submittedBy === userId) {
      return false;
    }

    // Check role-based permissions
    if (!hasPermission(user.role, 'expenses', 'approve')) {
      return false;
    }

    // Manager can approve claims in their department that are pending manager approval
    if (user.role === 'Manager') {
      return (
        claim.department === user.department &&
        (claim.status === EXPENSE_STATUS.SUBMITTED ||
          claim.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL)
      );
    }

    // Finance can approve claims pending finance review
    if (user.role === 'Finance') {
      return claim.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW;
    }

    // Admin can approve any pending claim
    if (user.role === 'Admin') {
      return [
        EXPENSE_STATUS.SUBMITTED,
        EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
        EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
      ].includes(claim.status);
    }

    return false;
  } catch (error) {
    console.error('[approvalService] Error checking user approval permission:', error);
    return false;
  }
};