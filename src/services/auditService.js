/**
 * Audit Trail Service for Enterprise Expense Tracker
 *
 * Provides immutable audit logging for all claim actions.
 * Appends entries to the localStorage audit log array with timestamps.
 * Supports filtering by claim ID, actor, action, date range, and status.
 */

import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import isBetween from 'dayjs/plugin/isBetween.js';
import { getAuditLog, setAuditLog, getUsers } from './storageService.js';

dayjs.extend(isBetween);

/**
 * Adds an immutable audit log entry to localStorage.
 *
 * @param {Object} params - The audit log entry parameters.
 * @param {string} params.actor - The user ID of the person performing the action.
 * @param {string} params.action - The action performed (e.g. 'created', 'submitted', 'manager_approved').
 * @param {string} params.target - The expense/claim ID the action was performed on.
 * @param {string} [params.details=''] - Human-readable description of the action.
 * @param {string|null} [params.previousStatus=null] - The status before the action.
 * @param {string|null} [params.newStatus=null] - The status after the action.
 * @returns {Object} The newly created audit log entry.
 */
export const addLog = ({
  actor,
  action,
  target,
  details = '',
  previousStatus = null,
  newStatus = null,
}) => {
  if (!actor) {
    console.error('[auditService] addLog: actor is required.');
    throw new Error('actor is required for audit log entry.');
  }
  if (!action) {
    console.error('[auditService] addLog: action is required.');
    throw new Error('action is required for audit log entry.');
  }
  if (!target) {
    console.error('[auditService] addLog: target (expenseId) is required.');
    throw new Error('target is required for audit log entry.');
  }

  const entry = {
    id: `audit-${uuidv4()}`,
    expenseId: target,
    action,
    performedBy: actor,
    performedAt: new Date().toISOString(),
    details,
    previousStatus,
    newStatus,
  };

  try {
    const logs = getAuditLog();
    logs.push(entry);
    const success = setAuditLog(logs);
    if (!success) {
      console.error('[auditService] Failed to persist audit log entry.');
    }
  } catch (error) {
    console.error('[auditService] Error adding audit log entry:', error);
  }

  return entry;
};

/**
 * Retrieves audit log entries, optionally filtered.
 *
 * @param {Object} [filters={}] - Optional filters to apply.
 * @param {string} [filters.claimId] - Filter by expense/claim ID.
 * @param {string} [filters.expenseId] - Alias for claimId filter.
 * @param {string} [filters.actor] - Filter by the user ID who performed the action.
 * @param {string} [filters.action] - Filter by action type.
 * @param {string[]} [filters.actions] - Filter by multiple action types.
 * @param {string} [filters.previousStatus] - Filter by previous status.
 * @param {string} [filters.newStatus] - Filter by new status.
 * @param {string[]} [filters.dateRange] - Array of two ISO date strings [start, end].
 * @param {string} [filters.startDate] - Start date (ISO string) for date range filter.
 * @param {string} [filters.endDate] - End date (ISO string) for date range filter.
 * @param {string} [filters.sortOrder='desc'] - Sort order by performedAt: 'asc' or 'desc'.
 * @returns {Array<Object>} Filtered and sorted audit log entries.
 */
export const getLogs = (filters = {}) => {
  try {
    let logs = getAuditLog();

    // Filter by claimId / expenseId
    const claimId = filters.claimId || filters.expenseId;
    if (claimId) {
      logs = logs.filter((entry) => entry.expenseId === claimId);
    }

    // Filter by actor (performedBy)
    if (filters.actor) {
      logs = logs.filter((entry) => entry.performedBy === filters.actor);
    }

    // Filter by single action
    if (filters.action) {
      logs = logs.filter((entry) => entry.action === filters.action);
    }

    // Filter by multiple actions
    if (filters.actions && Array.isArray(filters.actions) && filters.actions.length > 0) {
      logs = logs.filter((entry) => filters.actions.includes(entry.action));
    }

    // Filter by previousStatus
    if (filters.previousStatus) {
      logs = logs.filter((entry) => entry.previousStatus === filters.previousStatus);
    }

    // Filter by newStatus
    if (filters.newStatus) {
      logs = logs.filter((entry) => entry.newStatus === filters.newStatus);
    }

    // Filter by date range
    let startDate = filters.startDate || null;
    let endDate = filters.endDate || null;

    if (filters.dateRange && Array.isArray(filters.dateRange) && filters.dateRange.length === 2) {
      startDate = startDate || filters.dateRange[0];
      endDate = endDate || filters.dateRange[1];
    }

    if (startDate && endDate) {
      const start = dayjs(startDate).startOf('day');
      const end = dayjs(endDate).endOf('day');
      logs = logs.filter((entry) => {
        const entryDate = dayjs(entry.performedAt);
        return entryDate.isBetween(start, end, null, '[]');
      });
    } else if (startDate) {
      const start = dayjs(startDate).startOf('day');
      logs = logs.filter((entry) => dayjs(entry.performedAt).isAfter(start) || dayjs(entry.performedAt).isSame(start));
    } else if (endDate) {
      const end = dayjs(endDate).endOf('day');
      logs = logs.filter((entry) => dayjs(entry.performedAt).isBefore(end) || dayjs(entry.performedAt).isSame(end));
    }

    // Sort by performedAt
    const sortOrder = filters.sortOrder || 'desc';
    logs.sort((a, b) => {
      const dateA = dayjs(a.performedAt);
      const dateB = dayjs(b.performedAt);
      if (sortOrder === 'asc') {
        return dateA.valueOf() - dateB.valueOf();
      }
      return dateB.valueOf() - dateA.valueOf();
    });

    return logs;
  } catch (error) {
    console.error('[auditService] Error retrieving audit logs:', error);
    return [];
  }
};

/**
 * Retrieves all audit log entries for a specific claim/expense ID,
 * sorted by timestamp ascending (chronological order).
 *
 * @param {string} claimId - The expense/claim ID to look up.
 * @returns {Array<Object>} Audit log entries for the given claim.
 */
export const getLogsByClaimId = (claimId) => {
  if (!claimId) {
    console.error('[auditService] getLogsByClaimId: claimId is required.');
    return [];
  }

  return getLogs({ claimId, sortOrder: 'asc' });
};

/**
 * Retrieves all audit log entries performed by a specific user.
 *
 * @param {string} userId - The user ID of the actor.
 * @returns {Array<Object>} Audit log entries performed by the user.
 */
export const getLogsByActor = (userId) => {
  if (!userId) {
    console.error('[auditService] getLogsByActor: userId is required.');
    return [];
  }

  return getLogs({ actor: userId, sortOrder: 'desc' });
};

/**
 * Enriches audit log entries with user display names.
 * Resolves performedBy user IDs to full names.
 *
 * @param {Array<Object>} logs - Array of audit log entries.
 * @returns {Array<Object>} Enriched audit log entries with actorName field.
 */
export const enrichLogsWithUserNames = (logs) => {
  try {
    const users = getUsers();
    const userMap = {};
    users.forEach((user) => {
      userMap[user.id] = `${user.firstName} ${user.lastName}`;
    });

    return logs.map((entry) => ({
      ...entry,
      actorName: userMap[entry.performedBy] || entry.performedBy,
    }));
  } catch (error) {
    console.error('[auditService] Error enriching logs with user names:', error);
    return logs;
  }
};

/**
 * Returns the total count of audit log entries, optionally filtered.
 *
 * @param {Object} [filters={}] - Optional filters (same as getLogs).
 * @returns {number} Count of matching audit log entries.
 */
export const getLogCount = (filters = {}) => {
  return getLogs(filters).length;
};

/**
 * Returns distinct actions found in the audit log.
 *
 * @returns {string[]} Array of unique action strings.
 */
export const getDistinctActions = () => {
  try {
    const logs = getAuditLog();
    const actions = new Set(logs.map((entry) => entry.action));
    return Array.from(actions).sort();
  } catch (error) {
    console.error('[auditService] Error getting distinct actions:', error);
    return [];
  }
};

/**
 * Returns distinct actors (user IDs) found in the audit log.
 *
 * @returns {string[]} Array of unique user ID strings.
 */
export const getDistinctActors = () => {
  try {
    const logs = getAuditLog();
    const actors = new Set(logs.map((entry) => entry.performedBy));
    return Array.from(actors);
  } catch (error) {
    console.error('[auditService] Error getting distinct actors:', error);
    return [];
  }
};