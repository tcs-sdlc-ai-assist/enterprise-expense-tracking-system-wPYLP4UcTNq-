/**
 * Notification Service (NotificationManager) for Enterprise Expense Tracker
 *
 * Manages in-app notifications for workflow events:
 * - createNotification: creates a new notification for a user
 * - getNotifications: retrieves notifications for a user with optional filters
 * - markAsRead: marks a single notification as read
 * - markAllAsRead: marks all notifications for a user as read
 * - getUnreadCount: returns the count of unread notifications for a user
 * - deleteNotification: removes a notification
 * - clearNotifications: removes all notifications for a user
 *
 * Generates notifications for claim routing, approval, rejection, return,
 * clarification, reimbursement, escalation, and comment events.
 * All data is persisted in localStorage.
 */

import { v4 as uuidv4 } from 'uuid';
import {
  getNotifications as storageGetNotifications,
  setNotifications as storageSetNotifications,
  getCurrentUser,
  getUsers,
} from './storageService.js';
import { NOTIFICATION_TYPES } from '../constants.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Loads all notifications from localStorage.
 *
 * @returns {Array<Object>} Array of notification objects.
 */
const loadNotifications = () => {
  try {
    return storageGetNotifications();
  } catch (error) {
    console.error('[notificationService] Error loading notifications:', error);
    return [];
  }
};

/**
 * Persists notifications to localStorage.
 *
 * @param {Array<Object>} notifications - Array of notification objects.
 * @returns {boolean} true if persistence succeeded.
 */
const saveNotifications = (notifications) => {
  try {
    return storageSetNotifications(notifications);
  } catch (error) {
    console.error('[notificationService] Error saving notifications:', error);
    return false;
  }
};

/**
 * Resolves a user's display name from their ID.
 *
 * @param {string} userId - The user ID to resolve.
 * @returns {string} The user's full name, or the userId if not found.
 */
const resolveUserName = (userId) => {
  if (!userId) {
    return 'Unknown';
  }

  try {
    const users = getUsers();
    const user = users.find((u) => u.id === userId);
    if (user) {
      return `${user.firstName} ${user.lastName}`;
    }
    return userId;
  } catch (error) {
    console.error('[notificationService] Error resolving user name:', error);
    return userId;
  }
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Creates a new in-app notification for a user.
 *
 * @param {string} userId - The ID of the user to notify.
 * @param {string} type - The notification type (from NOTIFICATION_TYPES).
 * @param {string} message - The notification message.
 * @param {string} [claimId=null] - Optional associated claim/expense ID.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.title=''] - Notification title. Auto-generated if not provided.
 * @returns {Object} The newly created notification.
 * @throws {Error} If userId or type is missing.
 */
export const createNotification = (userId, type, message, claimId = null, options = {}) => {
  if (!userId) {
    throw new Error('Validation error: userId is required for notification.');
  }

  if (!type) {
    throw new Error('Validation error: notification type is required.');
  }

  if (!message) {
    throw new Error('Validation error: notification message is required.');
  }

  // Determine title from type if not provided
  let title = options.title || '';
  if (!title) {
    switch (type) {
      case NOTIFICATION_TYPES.EXPENSE_SUBMITTED:
        title = 'New Expense for Review';
        break;
      case NOTIFICATION_TYPES.EXPENSE_APPROVED:
        title = 'Expense Approved';
        break;
      case NOTIFICATION_TYPES.EXPENSE_REJECTED:
        title = 'Expense Rejected';
        break;
      case NOTIFICATION_TYPES.EXPENSE_RETURNED:
        title = 'Expense Returned for Correction';
        break;
      case NOTIFICATION_TYPES.CLARIFICATION_REQUESTED:
        title = 'Clarification Required';
        break;
      case NOTIFICATION_TYPES.REIMBURSEMENT_COMPLETE:
        title = 'Reimbursement Processed';
        break;
      case NOTIFICATION_TYPES.COMMENT_ADDED:
        title = 'New Comment';
        break;
      case NOTIFICATION_TYPES.BUDGET_WARNING:
        title = 'Budget Warning';
        break;
      case NOTIFICATION_TYPES.BUDGET_EXCEEDED:
        title = 'Budget Exceeded';
        break;
      case NOTIFICATION_TYPES.SUCCESS:
        title = 'Success';
        break;
      case NOTIFICATION_TYPES.ERROR:
        title = 'Error';
        break;
      case NOTIFICATION_TYPES.WARNING:
        title = 'Warning';
        break;
      case NOTIFICATION_TYPES.INFO:
        title = 'Information';
        break;
      default:
        title = 'Notification';
        break;
    }
  }

  const now = new Date().toISOString();
  const notification = {
    id: `notif-${uuidv4()}`,
    userId,
    type,
    title,
    message,
    expenseId: claimId,
    read: false,
    createdAt: now,
  };

  const notifications = loadNotifications();
  notifications.push(notification);

  const success = saveNotifications(notifications);
  if (!success) {
    throw new Error('Storage error: failed to persist notification.');
  }

  return notification;
};

/**
 * Retrieves notifications for a specific user with optional filtering and sorting.
 *
 * @param {string} userId - The user ID to retrieve notifications for.
 * @param {Object} [filters={}] - Optional filters.
 * @param {boolean} [filters.unreadOnly=false] - If true, return only unread notifications.
 * @param {string} [filters.type] - Filter by notification type.
 * @param {string} [filters.expenseId] - Filter by associated expense/claim ID.
 * @param {string} [filters.sortOrder='desc'] - Sort order by createdAt: 'asc' or 'desc'.
 * @param {number} [filters.limit] - Maximum number of notifications to return.
 * @returns {Array<Object>} Filtered and sorted notifications.
 */
export const getNotifications = (userId, filters = {}) => {
  if (!userId) {
    console.error('[notificationService] getNotifications: userId is required.');
    return [];
  }

  try {
    let notifications = loadNotifications();

    // Filter by userId
    notifications = notifications.filter((n) => n.userId === userId);

    // Filter by unread only
    if (filters.unreadOnly) {
      notifications = notifications.filter((n) => !n.read);
    }

    // Filter by type
    if (filters.type) {
      notifications = notifications.filter((n) => n.type === filters.type);
    }

    // Filter by expenseId
    if (filters.expenseId) {
      notifications = notifications.filter((n) => n.expenseId === filters.expenseId);
    }

    // Sort by createdAt
    const sortOrder = filters.sortOrder || 'desc';
    notifications.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
    });

    // Apply limit
    if (filters.limit && typeof filters.limit === 'number' && filters.limit > 0) {
      notifications = notifications.slice(0, filters.limit);
    }

    return notifications;
  } catch (error) {
    console.error('[notificationService] Error retrieving notifications:', error);
    return [];
  }
};

/**
 * Marks a single notification as read.
 *
 * @param {string} notificationId - The ID of the notification to mark as read.
 * @returns {Object|null} The updated notification, or null if not found.
 * @throws {Error} If notificationId is missing.
 */
export const markAsRead = (notificationId) => {
  if (!notificationId) {
    throw new Error('Validation error: notificationId is required.');
  }

  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === notificationId);

  if (index === -1) {
    console.warn(`[notificationService] Notification "${notificationId}" not found.`);
    return null;
  }

  notifications[index] = {
    ...notifications[index],
    read: true,
    readAt: new Date().toISOString(),
  };

  const success = saveNotifications(notifications);
  if (!success) {
    throw new Error('Storage error: failed to persist notification read status.');
  }

  return notifications[index];
};

/**
 * Marks all notifications for a user as read.
 *
 * @param {string} userId - The user ID whose notifications should be marked as read.
 * @returns {number} The number of notifications marked as read.
 * @throws {Error} If userId is missing.
 */
export const markAllAsRead = (userId) => {
  if (!userId) {
    throw new Error('Validation error: userId is required.');
  }

  const notifications = loadNotifications();
  const now = new Date().toISOString();
  let count = 0;

  notifications.forEach((n, index) => {
    if (n.userId === userId && !n.read) {
      notifications[index] = {
        ...n,
        read: true,
        readAt: now,
      };
      count++;
    }
  });

  if (count > 0) {
    const success = saveNotifications(notifications);
    if (!success) {
      throw new Error('Storage error: failed to persist notification read status.');
    }
  }

  return count;
};

/**
 * Returns the count of unread notifications for a user.
 *
 * @param {string} userId - The user ID to check.
 * @returns {number} The number of unread notifications.
 */
export const getUnreadCount = (userId) => {
  if (!userId) {
    return 0;
  }

  try {
    const notifications = loadNotifications();
    return notifications.filter((n) => n.userId === userId && !n.read).length;
  } catch (error) {
    console.error('[notificationService] Error getting unread count:', error);
    return 0;
  }
};

/**
 * Deletes a single notification by ID.
 *
 * @param {string} notificationId - The ID of the notification to delete.
 * @returns {boolean} true if the notification was deleted.
 * @throws {Error} If notificationId is missing.
 */
export const deleteNotification = (notificationId) => {
  if (!notificationId) {
    throw new Error('Validation error: notificationId is required.');
  }

  const notifications = loadNotifications();
  const index = notifications.findIndex((n) => n.id === notificationId);

  if (index === -1) {
    console.warn(`[notificationService] Notification "${notificationId}" not found.`);
    return false;
  }

  notifications.splice(index, 1);

  const success = saveNotifications(notifications);
  if (!success) {
    throw new Error('Storage error: failed to persist notification deletion.');
  }

  return true;
};

/**
 * Removes all notifications for a specific user.
 *
 * @param {string} userId - The user ID whose notifications should be cleared.
 * @returns {number} The number of notifications removed.
 * @throws {Error} If userId is missing.
 */
export const clearNotifications = (userId) => {
  if (!userId) {
    throw new Error('Validation error: userId is required.');
  }

  const notifications = loadNotifications();
  const before = notifications.length;
  const remaining = notifications.filter((n) => n.userId !== userId);
  const removed = before - remaining.length;

  if (removed > 0) {
    const success = saveNotifications(remaining);
    if (!success) {
      throw new Error('Storage error: failed to persist notification clearing.');
    }
  }

  return removed;
};

// ---------------------------------------------------------------------------
// Workflow event notification generators
// ---------------------------------------------------------------------------

/**
 * Generates a notification when a claim is routed for approval.
 *
 * @param {Object} claim - The claim that was routed.
 * @param {Object} approver - The approver user object.
 * @param {Object} [submitter] - The submitter user object (optional, resolved if not provided).
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyClaimRouted = (claim, approver) => {
  if (!claim || !approver) {
    console.error('[notificationService] notifyClaimRouted: claim and approver are required.');
    return null;
  }

  try {
    const submitterName = resolveUserName(claim.submittedBy);
    const message = `${submitterName} submitted "${claim.title}" ($${claim.amount.toFixed(2)}) for your approval.`;

    return createNotification(
      approver.id,
      NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
      message,
      claim.id,
      { title: 'New Expense for Review' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating claim routed notification:', error);
    return null;
  }
};

/**
 * Generates a notification when a claim is approved.
 *
 * @param {Object} claim - The approved claim.
 * @param {string} approverId - The ID of the user who approved.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyClaimApproved = (claim, approverId) => {
  if (!claim || !approverId) {
    console.error('[notificationService] notifyClaimApproved: claim and approverId are required.');
    return null;
  }

  try {
    const approverName = resolveUserName(approverId);
    const message = `Your expense "${claim.title}" has been approved by ${approverName}.`;

    return createNotification(
      claim.submittedBy,
      NOTIFICATION_TYPES.EXPENSE_APPROVED,
      message,
      claim.id,
      { title: 'Expense Approved' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating claim approved notification:', error);
    return null;
  }
};

/**
 * Generates a notification when a claim is rejected.
 *
 * @param {Object} claim - The rejected claim.
 * @param {string} rejectorId - The ID of the user who rejected.
 * @param {string} [reason=''] - The rejection reason.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyClaimRejected = (claim, rejectorId, reason = '') => {
  if (!claim || !rejectorId) {
    console.error('[notificationService] notifyClaimRejected: claim and rejectorId are required.');
    return null;
  }

  try {
    const rejectorName = resolveUserName(rejectorId);
    let message = `Your expense "${claim.title}" has been rejected by ${rejectorName}.`;
    if (reason) {
      message += ` Reason: ${reason}`;
    }

    return createNotification(
      claim.submittedBy,
      NOTIFICATION_TYPES.EXPENSE_REJECTED,
      message,
      claim.id,
      { title: 'Expense Rejected' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating claim rejected notification:', error);
    return null;
  }
};

/**
 * Generates a notification when a claim is returned for correction.
 *
 * @param {Object} claim - The returned claim.
 * @param {string} returnerId - The ID of the user who returned the claim.
 * @param {string} [reason=''] - The return reason.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyClaimReturned = (claim, returnerId, reason = '') => {
  if (!claim || !returnerId) {
    console.error('[notificationService] notifyClaimReturned: claim and returnerId are required.');
    return null;
  }

  try {
    const returnerName = resolveUserName(returnerId);
    let message = `Your expense "${claim.title}" has been returned by ${returnerName}.`;
    if (reason) {
      message += ` Reason: ${reason}`;
    }

    return createNotification(
      claim.submittedBy,
      NOTIFICATION_TYPES.EXPENSE_RETURNED,
      message,
      claim.id,
      { title: 'Expense Returned for Correction' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating claim returned notification:', error);
    return null;
  }
};

/**
 * Generates a notification when clarification is requested on a claim.
 *
 * @param {Object} claim - The claim requiring clarification.
 * @param {string} requesterId - The ID of the user requesting clarification.
 * @param {string} [reason=''] - The clarification details.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyClarificationRequested = (claim, requesterId, reason = '') => {
  if (!claim || !requesterId) {
    console.error('[notificationService] notifyClarificationRequested: claim and requesterId are required.');
    return null;
  }

  try {
    const requesterName = resolveUserName(requesterId);
    let message = `${requesterName} requested clarification on your expense "${claim.title}".`;
    if (reason) {
      message += ` Details: ${reason}`;
    }

    return createNotification(
      claim.submittedBy,
      NOTIFICATION_TYPES.CLARIFICATION_REQUESTED,
      message,
      claim.id,
      { title: 'Clarification Required' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating clarification notification:', error);
    return null;
  }
};

/**
 * Generates a notification when a claim is reimbursed.
 *
 * @param {Object} claim - The reimbursed claim.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyReimbursementComplete = (claim) => {
  if (!claim) {
    console.error('[notificationService] notifyReimbursementComplete: claim is required.');
    return null;
  }

  try {
    const message = `Your expense "${claim.title}" ($${claim.amount.toFixed(2)}) has been reimbursed.`;

    return createNotification(
      claim.submittedBy,
      NOTIFICATION_TYPES.REIMBURSEMENT_COMPLETE,
      message,
      claim.id,
      { title: 'Reimbursement Processed' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating reimbursement notification:', error);
    return null;
  }
};

/**
 * Generates notifications for claims that need escalation.
 * Notifies both the assigned approver (reminder) and admins (escalation).
 *
 * @param {Array<Object>} escalationItems - Array of claims needing escalation,
 *   each with escalationType ('reminder' or 'escalation'), daysPending, and message.
 * @returns {Array<Object>} Array of created notifications.
 */
export const notifyEscalation = (escalationItems) => {
  if (!escalationItems || !Array.isArray(escalationItems) || escalationItems.length === 0) {
    return [];
  }

  const createdNotifications = [];

  try {
    const users = getUsers();
    const adminUsers = users.filter((u) => u.role === 'Admin');

    escalationItems.forEach((item) => {
      const type = item.escalationType === 'escalation'
        ? NOTIFICATION_TYPES.WARNING
        : NOTIFICATION_TYPES.INFO;

      const title = item.escalationType === 'escalation'
        ? 'Expense Escalation'
        : 'Expense Approval Reminder';

      // Notify admins for escalations
      if (item.escalationType === 'escalation') {
        adminUsers.forEach((admin) => {
          try {
            const notification = createNotification(
              admin.id,
              type,
              item.message || `Claim "${item.title}" has been pending for ${item.daysPending} days and requires escalation.`,
              item.id,
              { title },
            );
            if (notification) {
              createdNotifications.push(notification);
            }
          } catch (error) {
            console.error('[notificationService] Error creating escalation notification for admin:', error);
          }
        });
      }

      // Notify the submitter about the pending status
      if (item.submittedBy) {
        try {
          const submitterMessage = item.escalationType === 'escalation'
            ? `Your expense "${item.title}" has been pending for ${item.daysPending} days. It has been escalated for review.`
            : `Your expense "${item.title}" has been pending for ${item.daysPending} days. A reminder has been sent to the approver.`;

          const notification = createNotification(
            item.submittedBy,
            NOTIFICATION_TYPES.INFO,
            submitterMessage,
            item.id,
            { title: 'Expense Status Update' },
          );
          if (notification) {
            createdNotifications.push(notification);
          }
        } catch (error) {
          console.error('[notificationService] Error creating escalation notification for submitter:', error);
        }
      }
    });
  } catch (error) {
    console.error('[notificationService] Error processing escalation notifications:', error);
  }

  return createdNotifications;
};

/**
 * Generates a notification when a claim is routed to finance for review.
 *
 * @param {Object} claim - The claim routed to finance.
 * @returns {Array<Object>} Array of created notifications (one per finance user).
 */
export const notifyFinanceReview = (claim) => {
  if (!claim) {
    console.error('[notificationService] notifyFinanceReview: claim is required.');
    return [];
  }

  const createdNotifications = [];

  try {
    const users = getUsers();
    const financeUsers = users.filter((u) => u.role === 'Finance');

    financeUsers.forEach((finUser) => {
      try {
        const message = `Expense "${claim.title}" ($${claim.amount.toFixed(2)}) is pending your finance review.`;
        const notification = createNotification(
          finUser.id,
          NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
          message,
          claim.id,
          { title: 'Expense Pending Finance Review' },
        );
        if (notification) {
          createdNotifications.push(notification);
        }
      } catch (error) {
        console.error('[notificationService] Error creating finance review notification:', error);
      }
    });
  } catch (error) {
    console.error('[notificationService] Error processing finance review notifications:', error);
  }

  return createdNotifications;
};

/**
 * Generates a notification when a comment is added to a claim.
 *
 * @param {Object} claim - The claim the comment was added to.
 * @param {string} commenterId - The ID of the user who added the comment.
 * @param {string} [targetUserId] - The user to notify. Defaults to the claim submitter.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyCommentAdded = (claim, commenterId, targetUserId) => {
  if (!claim || !commenterId) {
    console.error('[notificationService] notifyCommentAdded: claim and commenterId are required.');
    return null;
  }

  const notifyUserId = targetUserId || claim.submittedBy;

  // Don't notify the commenter about their own comment
  if (notifyUserId === commenterId) {
    return null;
  }

  try {
    const commenterName = resolveUserName(commenterId);
    const message = `${commenterName} commented on your expense "${claim.title}".`;

    return createNotification(
      notifyUserId,
      NOTIFICATION_TYPES.COMMENT_ADDED,
      message,
      claim.id,
      { title: 'New Comment' },
    );
  } catch (error) {
    console.error('[notificationService] Error creating comment notification:', error);
    return null;
  }
};

/**
 * Generates a budget warning notification for a user.
 *
 * @param {string} userId - The user to notify.
 * @param {string} department - The department name.
 * @param {number} percentUsed - The percentage of budget used.
 * @returns {Object|null} The created notification, or null on failure.
 */
export const notifyBudgetWarning = (userId, department, percentUsed) => {
  if (!userId || !department) {
    console.error('[notificationService] notifyBudgetWarning: userId and department are required.');
    return null;
  }

  try {
    const exceeded = percentUsed >= 100;
    const type = exceeded ? NOTIFICATION_TYPES.BUDGET_EXCEEDED : NOTIFICATION_TYPES.BUDGET_WARNING;
    const title = exceeded ? 'Budget Exceeded' : 'Budget Warning';
    const message = exceeded
      ? `The ${department} department budget has been exceeded (${percentUsed.toFixed(1)}% used).`
      : `The ${department} department budget is at ${percentUsed.toFixed(1)}% usage. Please review spending.`;

    return createNotification(userId, type, message, null, { title });
  } catch (error) {
    console.error('[notificationService] Error creating budget warning notification:', error);
    return null;
  }
};

/**
 * Returns a notification by its ID.
 *
 * @param {string} notificationId - The notification ID to look up.
 * @returns {Object|null} The notification object, or null if not found.
 */
export const getNotificationById = (notificationId) => {
  if (!notificationId) {
    console.error('[notificationService] getNotificationById: notificationId is required.');
    return null;
  }

  try {
    const notifications = loadNotifications();
    const notification = notifications.find((n) => n.id === notificationId);
    return notification || null;
  } catch (error) {
    console.error('[notificationService] Error retrieving notification by ID:', error);
    return null;
  }
};

/**
 * Returns distinct notification types found for a user.
 *
 * @param {string} userId - The user ID.
 * @returns {string[]} Array of unique notification type strings.
 */
export const getDistinctTypes = (userId) => {
  if (!userId) {
    return [];
  }

  try {
    const notifications = loadNotifications();
    const userNotifications = notifications.filter((n) => n.userId === userId);
    const types = new Set(userNotifications.map((n) => n.type));
    return Array.from(types).sort();
  } catch (error) {
    console.error('[notificationService] Error getting distinct types:', error);
    return [];
  }
};