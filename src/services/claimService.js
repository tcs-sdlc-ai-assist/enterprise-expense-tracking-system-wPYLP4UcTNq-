/**
 * Claim Management Service (ClaimManager) for Enterprise Expense Tracker
 *
 * Provides CRUD operations for expense claims:
 * - createClaim, editClaim, deleteClaim, submitClaim
 * - getClaims, getClaimById, getClaimsByUser, getClaimsByStatus
 * - updateClaimStatus
 *
 * Generates unique IDs via uuid, enforces field validation,
 * manages draft/submitted lifecycle, and triggers audit logging
 * on all status changes.
 */

import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import {
  getExpenses,
  setExpenses,
  getCurrentUser,
  getUsers,
  getNotifications,
  setNotifications,
} from './storageService.js';
import { hasPermission } from './accessControlService.js';
import { addLog } from './auditService.js';
import {
  EXPENSE_STATUS,
  DEFAULT_CURRENCY,
  CATEGORY_NAMES,
  NOTIFICATION_TYPES,
} from '../constants.js';

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

/**
 * Validates required fields for claim creation.
 *
 * @param {Object} claimData - The claim data to validate.
 * @returns {{ valid: boolean, errors: string[] }} Validation result.
 */
const validateClaimData = (claimData) => {
  const errors = [];

  if (!claimData) {
    errors.push('Claim data is required.');
    return { valid: false, errors };
  }

  if (!claimData.title || claimData.title.trim().length === 0) {
    errors.push('Title is required.');
  } else if (claimData.title.trim().length > 200) {
    errors.push('Title must be 200 characters or fewer.');
  }

  if (claimData.amount === undefined || claimData.amount === null) {
    errors.push('Amount is required.');
  } else if (typeof claimData.amount !== 'number' || isNaN(claimData.amount)) {
    errors.push('Amount must be a valid number.');
  } else if (claimData.amount <= 0) {
    errors.push('Amount must be greater than zero.');
  }

  if (!claimData.category || claimData.category.trim().length === 0) {
    errors.push('Category is required.');
  }

  if (!claimData.expenseDate) {
    errors.push('Expense date is required.');
  } else {
    const parsed = dayjs(claimData.expenseDate);
    if (!parsed.isValid()) {
      errors.push('Expense date must be a valid date.');
    }
  }

  if (claimData.description !== undefined && claimData.description !== null) {
    if (typeof claimData.description !== 'string') {
      errors.push('Description must be a string.');
    } else if (claimData.description.length > 2000) {
      errors.push('Description must be 2000 characters or fewer.');
    }
  }

  return { valid: errors.length === 0, errors };
};

/**
 * Validates fields for claim editing (partial update).
 *
 * @param {Object} updates - The fields to update.
 * @returns {{ valid: boolean, errors: string[] }} Validation result.
 */
const validateClaimUpdates = (updates) => {
  const errors = [];

  if (!updates || typeof updates !== 'object') {
    errors.push('Updates object is required.');
    return { valid: false, errors };
  }

  if (updates.title !== undefined) {
    if (typeof updates.title !== 'string' || updates.title.trim().length === 0) {
      errors.push('Title cannot be empty.');
    } else if (updates.title.trim().length > 200) {
      errors.push('Title must be 200 characters or fewer.');
    }
  }

  if (updates.amount !== undefined) {
    if (typeof updates.amount !== 'number' || isNaN(updates.amount)) {
      errors.push('Amount must be a valid number.');
    } else if (updates.amount <= 0) {
      errors.push('Amount must be greater than zero.');
    }
  }

  if (updates.category !== undefined) {
    if (typeof updates.category !== 'string' || updates.category.trim().length === 0) {
      errors.push('Category cannot be empty.');
    }
  }

  if (updates.expenseDate !== undefined) {
    const parsed = dayjs(updates.expenseDate);
    if (!parsed.isValid()) {
      errors.push('Expense date must be a valid date.');
    }
  }

  if (updates.description !== undefined && updates.description !== null) {
    if (typeof updates.description !== 'string') {
      errors.push('Description must be a string.');
    } else if (updates.description.length > 2000) {
      errors.push('Description must be 2000 characters or fewer.');
    }
  }

  return { valid: errors.length === 0, errors };
};

// ---------------------------------------------------------------------------
// CRUD Operations
// ---------------------------------------------------------------------------

/**
 * Creates a new expense claim in Draft status.
 *
 * @param {Object} claimData - The claim data.
 * @param {string} claimData.title - Claim title (required).
 * @param {string} [claimData.description=''] - Claim description.
 * @param {number} claimData.amount - Expense amount (required, positive).
 * @param {string} [claimData.currency='USD'] - Currency code.
 * @param {string} claimData.category - Expense category (required).
 * @param {string} claimData.expenseDate - Date of expense (required, YYYY-MM-DD).
 * @param {string} [claimData.receiptUrl=null] - Receipt file reference.
 * @param {string} [claimData.notes=''] - Additional notes.
 * @param {string} [claimData.costCentre] - Cost centre override.
 * @param {string} [claimData.department] - Department override.
 * @param {number} [claimData.mileage] - Mileage (for mileage claims).
 * @param {number} [claimData.mileageRate] - Mileage rate per mile.
 * @returns {Object} The newly created claim.
 * @throws {Error} If validation fails or user lacks permission.
 */
export const createClaim = (claimData) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'create')) {
    throw new Error('Unauthorized: insufficient permissions to create expenses.');
  }

  const validation = validateClaimData(claimData);
  if (!validation.valid) {
    throw new Error(`Validation error: ${validation.errors.join(' ')}`);
  }

  const now = new Date().toISOString();
  const id = `exp-${uuidv4()}`;

  const newClaim = {
    id,
    title: claimData.title.trim(),
    description: claimData.description ? claimData.description.trim() : '',
    amount: claimData.amount,
    currency: claimData.currency || DEFAULT_CURRENCY,
    category: claimData.category.trim(),
    status: EXPENSE_STATUS.DRAFT,
    submittedBy: currentUser.id,
    submittedAt: null,
    expenseDate: claimData.expenseDate,
    receiptUrl: claimData.receiptUrl || null,
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: claimData.department || currentUser.department || '',
    costCentre: claimData.costCentre || currentUser.costCentre || '',
    notes: claimData.notes || '',
    createdAt: now,
    updatedAt: now,
  };

  // Optional mileage fields
  if (claimData.mileage !== undefined) {
    newClaim.mileage = claimData.mileage;
  }
  if (claimData.mileageRate !== undefined) {
    newClaim.mileageRate = claimData.mileageRate;
  }

  const expenses = getExpenses();
  expenses.push(newClaim);

  const success = setExpenses(expenses);
  if (!success) {
    throw new Error('Storage error: failed to persist new claim.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'created',
      target: id,
      details: `Expense created: ${newClaim.title}.`,
      previousStatus: null,
      newStatus: EXPENSE_STATUS.DRAFT,
    });
  } catch (logError) {
    console.error('[claimService] Failed to write audit log for createClaim:', logError);
  }

  return newClaim;
};

/**
 * Edits an existing expense claim. Only claims in Draft, Returned for Correction,
 * or Clarification Required status can be edited.
 *
 * @param {string} claimId - The ID of the claim to edit.
 * @param {Object} updates - Fields to update.
 * @returns {Object} The updated claim.
 * @throws {Error} If not found, validation fails, status disallows editing, or user lacks permission.
 */
export const editClaim = (claimId, updates) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'edit')) {
    throw new Error('Unauthorized: insufficient permissions to edit expenses.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const validation = validateClaimUpdates(updates);
  if (!validation.valid) {
    throw new Error(`Validation error: ${validation.errors.join(' ')}`);
  }

  const expenses = getExpenses();
  const index = expenses.findIndex((exp) => exp.id === claimId);
  if (index === -1) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  const claim = expenses[index];

  // Only the submitter (or admin) can edit
  if (claim.submittedBy !== currentUser.id && currentUser.role !== 'Admin') {
    throw new Error('Unauthorized: you can only edit your own claims.');
  }

  // Only editable statuses
  const editableStatuses = [
    EXPENSE_STATUS.DRAFT,
    EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
    EXPENSE_STATUS.CLARIFICATION_REQUIRED,
  ];

  if (!editableStatuses.includes(claim.status)) {
    throw new Error(`Cannot edit claim in "${claim.status}" status. Only Draft, Returned for Correction, or Clarification Required claims can be edited.`);
  }

  // Prevent changing protected fields
  const protectedFields = ['id', 'submittedBy', 'createdAt', 'status'];
  const sanitizedUpdates = {};
  Object.keys(updates).forEach((key) => {
    if (!protectedFields.includes(key)) {
      sanitizedUpdates[key] = updates[key];
    }
  });

  // Trim string fields
  if (sanitizedUpdates.title !== undefined) {
    sanitizedUpdates.title = sanitizedUpdates.title.trim();
  }
  if (sanitizedUpdates.description !== undefined && sanitizedUpdates.description !== null) {
    sanitizedUpdates.description = sanitizedUpdates.description.trim();
  }
  if (sanitizedUpdates.category !== undefined) {
    sanitizedUpdates.category = sanitizedUpdates.category.trim();
  }
  if (sanitizedUpdates.notes !== undefined && sanitizedUpdates.notes !== null) {
    sanitizedUpdates.notes = typeof sanitizedUpdates.notes === 'string' ? sanitizedUpdates.notes.trim() : sanitizedUpdates.notes;
  }

  expenses[index] = {
    ...claim,
    ...sanitizedUpdates,
    updatedAt: new Date().toISOString(),
  };

  const success = setExpenses(expenses);
  if (!success) {
    throw new Error('Storage error: failed to persist claim update.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'edited',
      target: claimId,
      details: `Expense edited: "${expenses[index].title}". Fields changed: ${Object.keys(sanitizedUpdates).join(', ')}.`,
      previousStatus: claim.status,
      newStatus: expenses[index].status,
    });
  } catch (logError) {
    console.error('[claimService] Failed to write audit log for editClaim:', logError);
  }

  return expenses[index];
};

/**
 * Deletes (removes) an expense claim. Only claims in Draft or Cancelled status
 * can be deleted. Only Admin role can delete.
 *
 * @param {string} claimId - The ID of the claim to delete.
 * @returns {boolean} true if deletion succeeded.
 * @throws {Error} If not found, status disallows deletion, or user lacks permission.
 */
export const deleteClaim = (claimId) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'delete')) {
    throw new Error('Unauthorized: insufficient permissions to delete expenses.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const expenses = getExpenses();
  const index = expenses.findIndex((exp) => exp.id === claimId);
  if (index === -1) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  const claim = expenses[index];

  const deletableStatuses = [
    EXPENSE_STATUS.DRAFT,
    EXPENSE_STATUS.CANCELLED,
  ];

  if (!deletableStatuses.includes(claim.status)) {
    throw new Error(`Cannot delete claim in "${claim.status}" status. Only Draft or Cancelled claims can be deleted.`);
  }

  expenses.splice(index, 1);

  const success = setExpenses(expenses);
  if (!success) {
    throw new Error('Storage error: failed to persist claim deletion.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'deleted',
      target: claimId,
      details: `Expense deleted: "${claim.title}".`,
      previousStatus: claim.status,
      newStatus: null,
    });
  } catch (logError) {
    console.error('[claimService] Failed to write audit log for deleteClaim:', logError);
  }

  return true;
};

/**
 * Submits a Draft claim for approval. Transitions status from Draft to Submitted.
 *
 * @param {string} claimId - The ID of the claim to submit.
 * @returns {Object} The submitted claim.
 * @throws {Error} If not found, status disallows submission, or user lacks permission.
 */
export const submitClaim = (claimId) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'expenses', 'submit')) {
    throw new Error('Unauthorized: insufficient permissions to submit expenses.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  const expenses = getExpenses();
  const index = expenses.findIndex((exp) => exp.id === claimId);
  if (index === -1) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  const claim = expenses[index];

  // Only the submitter (or admin) can submit
  if (claim.submittedBy !== currentUser.id && currentUser.role !== 'Admin') {
    throw new Error('Unauthorized: you can only submit your own claims.');
  }

  const submittableStatuses = [
    EXPENSE_STATUS.DRAFT,
    EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
    EXPENSE_STATUS.CLARIFICATION_REQUIRED,
  ];

  if (!submittableStatuses.includes(claim.status)) {
    throw new Error(`Cannot submit claim in "${claim.status}" status. Only Draft, Returned for Correction, or Clarification Required claims can be submitted.`);
  }

  // Basic validation before submission
  if (!claim.title || claim.title.trim().length === 0) {
    throw new Error('Validation error: claim title is required before submission.');
  }
  if (!claim.amount || claim.amount <= 0) {
    throw new Error('Validation error: claim amount must be greater than zero before submission.');
  }
  if (!claim.category) {
    throw new Error('Validation error: claim category is required before submission.');
  }
  if (!claim.expenseDate) {
    throw new Error('Validation error: expense date is required before submission.');
  }

  const now = new Date().toISOString();
  const previousStatus = claim.status;

  expenses[index] = {
    ...claim,
    status: EXPENSE_STATUS.SUBMITTED,
    submittedAt: now,
    updatedAt: now,
  };

  const success = setExpenses(expenses);
  if (!success) {
    throw new Error('Storage error: failed to persist claim submission.');
  }

  try {
    addLog({
      actor: currentUser.id,
      action: 'submitted',
      target: claimId,
      details: `Expense submitted for approval: "${claim.title}" ($${claim.amount.toFixed(2)}).`,
      previousStatus,
      newStatus: EXPENSE_STATUS.SUBMITTED,
    });
  } catch (logError) {
    console.error('[claimService] Failed to write audit log for submitClaim:', logError);
  }

  // Create notification for the submitter's manager
  try {
    const users = getUsers();
    const submitter = users.find((u) => u.id === claim.submittedBy);
    if (submitter && submitter.managerId) {
      const notifications = getNotifications();
      notifications.push({
        id: `notif-${uuidv4()}`,
        userId: submitter.managerId,
        type: NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
        title: 'New Expense for Review',
        message: `${submitter.firstName} ${submitter.lastName} submitted "${claim.title}" ($${claim.amount.toFixed(2)}) for your approval.`,
        expenseId: claimId,
        read: false,
        createdAt: now,
      });
      setNotifications(notifications);
    }
  } catch (notifError) {
    console.error('[claimService] Failed to create submission notification:', notifError);
  }

  return expenses[index];
};

// ---------------------------------------------------------------------------
// Query Operations
// ---------------------------------------------------------------------------

/**
 * Retrieves expense claims with optional filtering, sorting, and pagination.
 *
 * @param {Object} [filters={}] - Optional filters.
 * @param {string} [filters.status] - Filter by status.
 * @param {string[]} [filters.statuses] - Filter by multiple statuses.
 * @param {string} [filters.category] - Filter by category.
 * @param {string} [filters.department] - Filter by department.
 * @param {string} [filters.costCentre] - Filter by cost centre.
 * @param {string} [filters.submittedBy] - Filter by submitter user ID.
 * @param {string} [filters.search] - Search in title and description.
 * @param {string} [filters.startDate] - Filter expenses on or after this date (YYYY-MM-DD).
 * @param {string} [filters.endDate] - Filter expenses on or before this date (YYYY-MM-DD).
 * @param {number} [filters.minAmount] - Minimum amount filter.
 * @param {number} [filters.maxAmount] - Maximum amount filter.
 * @param {string} [filters.currency] - Filter by currency.
 * @param {string} [filters.sortBy='createdAt'] - Field to sort by.
 * @param {string} [filters.sortOrder='desc'] - Sort order: 'asc' or 'desc'.
 * @returns {Array<Object>} Filtered and sorted claims.
 */
export const getClaims = (filters = {}) => {
  try {
    let expenses = getExpenses();

    // Filter by status
    if (filters.status) {
      expenses = expenses.filter((exp) => exp.status === filters.status);
    }

    // Filter by multiple statuses
    if (filters.statuses && Array.isArray(filters.statuses) && filters.statuses.length > 0) {
      expenses = expenses.filter((exp) => filters.statuses.includes(exp.status));
    }

    // Filter by category
    if (filters.category) {
      expenses = expenses.filter((exp) => exp.category === filters.category);
    }

    // Filter by department
    if (filters.department) {
      expenses = expenses.filter((exp) => exp.department === filters.department);
    }

    // Filter by cost centre
    if (filters.costCentre) {
      expenses = expenses.filter((exp) => exp.costCentre === filters.costCentre);
    }

    // Filter by submitter
    if (filters.submittedBy) {
      expenses = expenses.filter((exp) => exp.submittedBy === filters.submittedBy);
    }

    // Filter by currency
    if (filters.currency) {
      expenses = expenses.filter((exp) => exp.currency === filters.currency);
    }

    // Filter by date range
    if (filters.startDate) {
      const start = dayjs(filters.startDate).startOf('day');
      expenses = expenses.filter((exp) => {
        const expDate = dayjs(exp.expenseDate);
        return expDate.isAfter(start) || expDate.isSame(start, 'day');
      });
    }

    if (filters.endDate) {
      const end = dayjs(filters.endDate).endOf('day');
      expenses = expenses.filter((exp) => {
        const expDate = dayjs(exp.expenseDate);
        return expDate.isBefore(end) || expDate.isSame(end, 'day');
      });
    }

    // Filter by amount range
    if (filters.minAmount !== undefined && filters.minAmount !== null) {
      expenses = expenses.filter((exp) => exp.amount >= filters.minAmount);
    }

    if (filters.maxAmount !== undefined && filters.maxAmount !== null) {
      expenses = expenses.filter((exp) => exp.amount <= filters.maxAmount);
    }

    // Search in title and description
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      expenses = expenses.filter((exp) => {
        const titleMatch = exp.title && exp.title.toLowerCase().includes(searchLower);
        const descMatch = exp.description && exp.description.toLowerCase().includes(searchLower);
        return titleMatch || descMatch;
      });
    }

    // Sort
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder || 'desc';

    expenses.sort((a, b) => {
      let valA = a[sortBy];
      let valB = b[sortBy];

      // Handle date strings
      if (typeof valA === 'string' && (sortBy.includes('At') || sortBy.includes('Date') || sortBy === 'expenseDate')) {
        valA = dayjs(valA).valueOf();
        valB = dayjs(valB).valueOf();
      }

      // Handle numbers
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }

      // Handle strings
      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortOrder === 'asc'
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }

      // Handle nulls
      if (valA === null || valA === undefined) return sortOrder === 'asc' ? -1 : 1;
      if (valB === null || valB === undefined) return sortOrder === 'asc' ? 1 : -1;

      return 0;
    });

    return expenses;
  } catch (error) {
    console.error('[claimService] Error retrieving claims:', error);
    return [];
  }
};

/**
 * Retrieves a single claim by its ID.
 *
 * @param {string} claimId - The claim ID to look up.
 * @returns {Object|null} The claim object, or null if not found.
 */
export const getClaimById = (claimId) => {
  if (!claimId) {
    console.error('[claimService] getClaimById: claimId is required.');
    return null;
  }

  try {
    const expenses = getExpenses();
    const claim = expenses.find((exp) => exp.id === claimId);
    return claim || null;
  } catch (error) {
    console.error('[claimService] Error retrieving claim by ID:', error);
    return null;
  }
};

/**
 * Retrieves all claims submitted by a specific user.
 *
 * @param {string} userId - The user ID.
 * @param {Object} [filters={}] - Additional filters (same as getClaims).
 * @returns {Array<Object>} Claims submitted by the user.
 */
export const getClaimsByUser = (userId, filters = {}) => {
  if (!userId) {
    console.error('[claimService] getClaimsByUser: userId is required.');
    return [];
  }

  return getClaims({ ...filters, submittedBy: userId });
};

/**
 * Retrieves all claims with a specific status.
 *
 * @param {string} status - The status to filter by.
 * @param {Object} [filters={}] - Additional filters (same as getClaims).
 * @returns {Array<Object>} Claims with the specified status.
 */
export const getClaimsByStatus = (status, filters = {}) => {
  if (!status) {
    console.error('[claimService] getClaimsByStatus: status is required.');
    return [];
  }

  return getClaims({ ...filters, status });
};

// ---------------------------------------------------------------------------
// Status Management
// ---------------------------------------------------------------------------

/**
 * Valid status transitions map. Each key is a current status, and the value
 * is an array of statuses it can transition to.
 *
 * @type {Object<string, string[]>}
 */
const STATUS_TRANSITIONS = {
  [EXPENSE_STATUS.DRAFT]: [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.SUBMITTED]: [
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.PENDING_MANAGER_APPROVAL]: [
    EXPENSE_STATUS.APPROVED_BY_MANAGER,
    EXPENSE_STATUS.REJECTED,
    EXPENSE_STATUS.CLARIFICATION_REQUIRED,
    EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.CLARIFICATION_REQUIRED]: [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.RETURNED_FOR_CORRECTION]: [
    EXPENSE_STATUS.SUBMITTED,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.APPROVED_BY_MANAGER]: [
    EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.PENDING_FINANCE_REVIEW]: [
    EXPENSE_STATUS.FINANCE_APPROVED,
    EXPENSE_STATUS.REJECTED,
    EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.FINANCE_APPROVED]: [
    EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.READY_FOR_REIMBURSEMENT]: [
    EXPENSE_STATUS.REIMBURSED,
    EXPENSE_STATUS.CANCELLED,
  ],
  [EXPENSE_STATUS.REJECTED]: [],
  [EXPENSE_STATUS.REIMBURSED]: [],
  [EXPENSE_STATUS.CANCELLED]: [],
};

/**
 * Updates the status of an expense claim with full validation,
 * audit logging, and notification generation.
 *
 * @param {string} claimId - The ID of the claim to update.
 * @param {string} newStatus - The new status to transition to.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.comments=''] - Comments for the status change.
 * @param {string} [options.reason=''] - Reason (for rejection, return, clarification).
 * @returns {Object} The updated claim.
 * @throws {Error} If not found, transition is invalid, or user lacks permission.
 */
export const updateClaimStatus = (claimId, newStatus, options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!claimId) {
    throw new Error('Validation error: claimId is required.');
  }

  if (!newStatus) {
    throw new Error('Validation error: newStatus is required.');
  }

  // Validate newStatus is a known status
  const allStatuses = Object.values(EXPENSE_STATUS);
  if (!allStatuses.includes(newStatus)) {
    throw new Error(`Validation error: "${newStatus}" is not a valid status.`);
  }

  const expenses = getExpenses();
  const index = expenses.findIndex((exp) => exp.id === claimId);
  if (index === -1) {
    throw new Error(`Not found: claim with id "${claimId}" does not exist.`);
  }

  const claim = expenses[index];
  const previousStatus = claim.status;

  // Validate status transition
  const allowedTransitions = STATUS_TRANSITIONS[previousStatus];
  if (!allowedTransitions || !allowedTransitions.includes(newStatus)) {
    throw new Error(`Invalid status transition from "${previousStatus}" to "${newStatus}".`);
  }

  // Permission checks based on action type
  const isApprovalAction = [
    EXPENSE_STATUS.APPROVED_BY_MANAGER,
    EXPENSE_STATUS.FINANCE_APPROVED,
    EXPENSE_STATUS.CLARIFICATION_REQUIRED,
  ].includes(newStatus);

  const isRejectionAction = newStatus === EXPENSE_STATUS.REJECTED;
  const isReimbursementAction = newStatus === EXPENSE_STATUS.REIMBURSED;
  const isCancelAction = newStatus === EXPENSE_STATUS.CANCELLED;
  const isReturnAction = newStatus === EXPENSE_STATUS.RETURNED_FOR_CORRECTION;

  if (isApprovalAction && !hasPermission(currentUser.role, 'expenses', 'approve')) {
    throw new Error('Unauthorized: insufficient permissions to approve expenses.');
  }

  if (isRejectionAction && !hasPermission(currentUser.role, 'expenses', 'reject')) {
    throw new Error('Unauthorized: insufficient permissions to reject expenses.');
  }

  if (isReimbursementAction && !hasPermission(currentUser.role, 'expenses', 'reimburse')) {
    throw new Error('Unauthorized: insufficient permissions to process reimbursements.');
  }

  if (isCancelAction && !hasPermission(currentUser.role, 'expenses', 'cancel')) {
    // For cancel, the submitter should also be able to cancel their own
    if (claim.submittedBy !== currentUser.id) {
      throw new Error('Unauthorized: insufficient permissions to cancel this expense.');
    }
  }

  const now = new Date().toISOString();
  const updatedClaim = {
    ...claim,
    status: newStatus,
    updatedAt: now,
  };

  // Set role-specific fields based on the new status
  if (newStatus === EXPENSE_STATUS.APPROVED_BY_MANAGER) {
    updatedClaim.approvedBy = currentUser.id;
    updatedClaim.approvedAt = now;
  }

  if (newStatus === EXPENSE_STATUS.FINANCE_APPROVED) {
    updatedClaim.financeReviewedBy = currentUser.id;
    updatedClaim.financeReviewedAt = now;
  }

  if (newStatus === EXPENSE_STATUS.REIMBURSED) {
    updatedClaim.reimbursedAt = now;
  }

  if (newStatus === EXPENSE_STATUS.REJECTED) {
    updatedClaim.rejectedBy = currentUser.id;
    updatedClaim.rejectedAt = now;
    if (options.reason) {
      updatedClaim.rejectionReason = options.reason;
    }
  }

  if (newStatus === EXPENSE_STATUS.RETURNED_FOR_CORRECTION) {
    updatedClaim.returnedBy = currentUser.id;
    updatedClaim.returnedAt = now;
    if (options.reason) {
      updatedClaim.returnReason = options.reason;
    }
  }

  if (newStatus === EXPENSE_STATUS.CANCELLED) {
    updatedClaim.cancelledBy = currentUser.id;
    updatedClaim.cancelledAt = now;
    if (options.reason) {
      updatedClaim.cancellationReason = options.reason;
    }
  }

  if (newStatus === EXPENSE_STATUS.SUBMITTED && !updatedClaim.submittedAt) {
    updatedClaim.submittedAt = now;
  }

  expenses[index] = updatedClaim;

  const success = setExpenses(expenses);
  if (!success) {
    throw new Error('Storage error: failed to persist claim status update.');
  }

  // Determine audit action name
  let auditAction = 'status_changed';
  if (newStatus === EXPENSE_STATUS.SUBMITTED) auditAction = 'submitted';
  else if (newStatus === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL) auditAction = 'routed_to_manager';
  else if (newStatus === EXPENSE_STATUS.APPROVED_BY_MANAGER) auditAction = 'manager_approved';
  else if (newStatus === EXPENSE_STATUS.REJECTED) auditAction = 'rejected';
  else if (newStatus === EXPENSE_STATUS.CLARIFICATION_REQUIRED) auditAction = 'clarification_requested';
  else if (newStatus === EXPENSE_STATUS.RETURNED_FOR_CORRECTION) auditAction = 'returned';
  else if (newStatus === EXPENSE_STATUS.PENDING_FINANCE_REVIEW) auditAction = 'routed_to_finance';
  else if (newStatus === EXPENSE_STATUS.FINANCE_APPROVED) auditAction = 'finance_approved';
  else if (newStatus === EXPENSE_STATUS.READY_FOR_REIMBURSEMENT) auditAction = 'ready_for_reimbursement';
  else if (newStatus === EXPENSE_STATUS.REIMBURSED) auditAction = 'reimbursed';
  else if (newStatus === EXPENSE_STATUS.CANCELLED) auditAction = 'cancelled';

  const comments = options.comments || options.reason || '';

  try {
    addLog({
      actor: currentUser.id,
      action: auditAction,
      target: claimId,
      details: `Status changed from "${previousStatus}" to "${newStatus}" for "${claim.title}".${comments ? ` Comments: ${comments}` : ''}`,
      previousStatus,
      newStatus,
    });
  } catch (logError) {
    console.error('[claimService] Failed to write audit log for updateClaimStatus:', logError);
  }

  // Generate notifications
  try {
    _generateStatusChangeNotification(updatedClaim, previousStatus, newStatus, currentUser, comments);
  } catch (notifError) {
    console.error('[claimService] Failed to create status change notification:', notifError);
  }

  return updatedClaim;
};

// ---------------------------------------------------------------------------
// Notification helpers
// ---------------------------------------------------------------------------

/**
 * Generates appropriate notifications for status changes.
 *
 * @param {Object} claim - The updated claim.
 * @param {string} previousStatus - The previous status.
 * @param {string} newStatus - The new status.
 * @param {Object} currentUser - The user performing the action.
 * @param {string} comments - Comments for the status change.
 * @private
 */
const _generateStatusChangeNotification = (claim, previousStatus, newStatus, currentUser, comments) => {
  const notifications = getNotifications();
  const now = new Date().toISOString();
  const users = getUsers();
  const submitter = users.find((u) => u.id === claim.submittedBy);
  const actorName = `${currentUser.firstName} ${currentUser.lastName}`;

  let notification = null;

  if (newStatus === EXPENSE_STATUS.APPROVED_BY_MANAGER) {
    notification = {
      id: `notif-${uuidv4()}`,
      userId: claim.submittedBy,
      type: NOTIFICATION_TYPES.EXPENSE_APPROVED,
      title: 'Expense Approved',
      message: `Your expense "${claim.title}" has been approved by ${actorName}.`,
      expenseId: claim.id,
      read: false,
      createdAt: now,
    };
  } else if (newStatus === EXPENSE_STATUS.REJECTED) {
    notification = {
      id: `notif-${uuidv4()}`,
      userId: claim.submittedBy,
      type: NOTIFICATION_TYPES.EXPENSE_REJECTED,
      title: 'Expense Rejected',
      message: `Your expense "${claim.title}" has been rejected by ${actorName}.${comments ? ` Reason: ${comments}` : ''}`,
      expenseId: claim.id,
      read: false,
      createdAt: now,
    };
  } else if (newStatus === EXPENSE_STATUS.CLARIFICATION_REQUIRED) {
    notification = {
      id: `notif-${uuidv4()}`,
      userId: claim.submittedBy,
      type: NOTIFICATION_TYPES.CLARIFICATION_REQUESTED,
      title: 'Clarification Required',
      message: `${actorName} requested clarification on your expense "${claim.title}".${comments ? ` Details: ${comments}` : ''}`,
      expenseId: claim.id,
      read: false,
      createdAt: now,
    };
  } else if (newStatus === EXPENSE_STATUS.RETURNED_FOR_CORRECTION) {
    notification = {
      id: `notif-${uuidv4()}`,
      userId: claim.submittedBy,
      type: NOTIFICATION_TYPES.EXPENSE_RETURNED,
      title: 'Expense Returned for Correction',
      message: `Your expense "${claim.title}" has been returned by ${actorName}.${comments ? ` Reason: ${comments}` : ''}`,
      expenseId: claim.id,
      read: false,
      createdAt: now,
    };
  } else if (newStatus === EXPENSE_STATUS.REIMBURSED) {
    notification = {
      id: `notif-${uuidv4()}`,
      userId: claim.submittedBy,
      type: NOTIFICATION_TYPES.REIMBURSEMENT_COMPLETE,
      title: 'Reimbursement Processed',
      message: `Your expense "${claim.title}" ($${claim.amount.toFixed(2)}) has been reimbursed.`,
      expenseId: claim.id,
      read: false,
      createdAt: now,
    };
  } else if (newStatus === EXPENSE_STATUS.FINANCE_APPROVED) {
    notification = {
      id: `notif-${uuidv4()}`,
      userId: claim.submittedBy,
      type: NOTIFICATION_TYPES.EXPENSE_APPROVED,
      title: 'Finance Approved',
      message: `Your expense "${claim.title}" has been approved by finance.`,
      expenseId: claim.id,
      read: false,
      createdAt: now,
    };
  } else if (newStatus === EXPENSE_STATUS.PENDING_FINANCE_REVIEW) {
    // Notify finance users
    const financeUsers = users.filter((u) => u.role === 'Finance');
    financeUsers.forEach((finUser) => {
      notifications.push({
        id: `notif-${uuidv4()}`,
        userId: finUser.id,
        type: NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
        title: 'Expense Pending Finance Review',
        message: `Expense "${claim.title}" ($${claim.amount.toFixed(2)}) is pending your finance review.`,
        expenseId: claim.id,
        read: false,
        createdAt: now,
      });
    });
  }

  if (notification) {
    notifications.push(notification);
  }

  setNotifications(notifications);
};

// ---------------------------------------------------------------------------
// Convenience / aggregate helpers
// ---------------------------------------------------------------------------

/**
 * Returns the count of claims matching the given filters.
 *
 * @param {Object} [filters={}] - Same filters as getClaims.
 * @returns {number} Count of matching claims.
 */
export const getClaimCount = (filters = {}) => {
  return getClaims(filters).length;
};

/**
 * Returns the total amount of claims matching the given filters.
 *
 * @param {Object} [filters={}] - Same filters as getClaims.
 * @returns {number} Total amount.
 */
export const getClaimTotalAmount = (filters = {}) => {
  const claims = getClaims(filters);
  return claims.reduce((sum, claim) => sum + (claim.amount || 0), 0);
};

/**
 * Returns claims pending approval for a specific manager.
 *
 * @param {string} managerId - The manager's user ID.
 * @returns {Array<Object>} Claims pending the manager's approval.
 */
export const getClaimsPendingManagerApproval = (managerId) => {
  if (!managerId) {
    console.error('[claimService] getClaimsPendingManagerApproval: managerId is required.');
    return [];
  }

  try {
    const users = getUsers();
    const manager = users.find((u) => u.id === managerId);
    if (!manager || manager.role !== 'Manager') {
      return [];
    }

    return getClaims({
      department: manager.department,
      statuses: [
        EXPENSE_STATUS.SUBMITTED,
        EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
      ],
    });
  } catch (error) {
    console.error('[claimService] Error getting claims pending manager approval:', error);
    return [];
  }
};

/**
 * Returns claims pending finance review.
 *
 * @returns {Array<Object>} Claims pending finance review.
 */
export const getClaimsPendingFinanceReview = () => {
  return getClaims({
    status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  });
};

/**
 * Checks whether a given status transition is valid.
 *
 * @param {string} fromStatus - The current status.
 * @param {string} toStatus - The desired new status.
 * @returns {boolean} true if the transition is valid.
 */
export const isValidStatusTransition = (fromStatus, toStatus) => {
  if (!fromStatus || !toStatus) {
    return false;
  }

  const allowed = STATUS_TRANSITIONS[fromStatus];
  if (!allowed) {
    return false;
  }

  return allowed.includes(toStatus);
};

/**
 * Returns the list of valid next statuses for a given current status.
 *
 * @param {string} currentStatus - The current claim status.
 * @returns {string[]} Array of valid next statuses.
 */
export const getValidNextStatuses = (currentStatus) => {
  if (!currentStatus) {
    return [];
  }

  return STATUS_TRANSITIONS[currentStatus] || [];
};