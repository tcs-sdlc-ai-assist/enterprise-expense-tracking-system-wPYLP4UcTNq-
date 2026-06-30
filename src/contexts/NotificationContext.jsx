import React, { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount,
  deleteNotification,
  clearNotifications,
  createNotification,
} from '../services/notificationService.js';
import { useAuth } from './AuthContext.jsx';

/**
 * @typedef {Object} NotificationContextValue
 * @property {Array<Object>} notifications - The list of notifications for the current user.
 * @property {number} unreadCount - The number of unread notifications.
 * @property {boolean} loading - Whether notifications are being loaded.
 * @property {function} refreshNotifications - Manually refreshes the notification list.
 * @property {function} addNotification - Creates a new notification.
 * @property {function} dismissNotification - Deletes a notification by ID.
 * @property {function} markNotificationAsRead - Marks a single notification as read.
 * @property {function} markAllNotificationsAsRead - Marks all notifications as read.
 * @property {function} clearAllNotifications - Removes all notifications for the current user.
 */

const NotificationContext = createContext(null);

/**
 * Polling interval in milliseconds (30 seconds)
 * @type {number}
 */
const POLL_INTERVAL_MS = 30 * 1000;

/**
 * Custom hook to access the NotificationContext value.
 *
 * @returns {NotificationContextValue} The notification context value.
 * @throws {Error} If used outside of a NotificationProvider.
 */
export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider.');
  }
  return context;
};

/**
 * NotificationProvider component that wraps the application and provides
 * notification state and functions to all child components.
 *
 * Polls localStorage for notification updates on a configurable interval.
 * Automatically refreshes when the authenticated user changes.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children - Child components.
 * @returns {React.ReactElement}
 */
export const NotificationProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const intervalRef = useRef(null);

  /**
   * Loads notifications from localStorage for the current user.
   * Updates both the notifications list and unread count.
   *
   * @returns {void}
   */
  const refreshNotifications = useCallback(() => {
    if (!user || !user.id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      setLoading(true);
      const userNotifications = getNotifications(user.id, { sortOrder: 'desc' });
      setNotifications(userNotifications);

      const count = getUnreadCount(user.id);
      setUnreadCount(count);
    } catch (error) {
      console.error('[NotificationContext] Error refreshing notifications:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // Load notifications when user changes
  useEffect(() => {
    if (isAuthenticated && user && user.id) {
      refreshNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [isAuthenticated, user, refreshNotifications]);

  // Set up polling interval
  useEffect(() => {
    if (isAuthenticated && user && user.id) {
      intervalRef.current = setInterval(() => {
        refreshNotifications();
      }, POLL_INTERVAL_MS);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isAuthenticated, user, refreshNotifications]);

  /**
   * Creates a new notification for a specified user.
   *
   * @param {string} userId - The ID of the user to notify.
   * @param {string} type - The notification type (from NOTIFICATION_TYPES).
   * @param {string} message - The notification message.
   * @param {string} [claimId=null] - Optional associated claim/expense ID.
   * @param {Object} [options={}] - Additional options (e.g. title).
   * @returns {{ success: boolean, notification: Object|null, message: string }}
   */
  const addNotification = useCallback((userId, type, message, claimId = null, options = {}) => {
    try {
      const notification = createNotification(userId, type, message, claimId, options);
      // Refresh if the notification is for the current user
      if (user && userId === user.id) {
        refreshNotifications();
      }
      return {
        success: true,
        notification,
        message: 'Notification created successfully.',
      };
    } catch (error) {
      console.error('[NotificationContext] Error creating notification:', error);
      return {
        success: false,
        notification: null,
        message: `Failed to create notification: ${error.message}`,
      };
    }
  }, [user, refreshNotifications]);

  /**
   * Deletes a notification by its ID.
   *
   * @param {string} notificationId - The ID of the notification to dismiss.
   * @returns {{ success: boolean, message: string }}
   */
  const dismissNotification = useCallback((notificationId) => {
    if (!notificationId) {
      return { success: false, message: 'Notification ID is required.' };
    }

    try {
      const result = deleteNotification(notificationId);
      if (result) {
        refreshNotifications();
        return { success: true, message: 'Notification dismissed.' };
      }
      return { success: false, message: 'Notification not found.' };
    } catch (error) {
      console.error('[NotificationContext] Error dismissing notification:', error);
      return { success: false, message: `Failed to dismiss notification: ${error.message}` };
    }
  }, [refreshNotifications]);

  /**
   * Marks a single notification as read.
   *
   * @param {string} notificationId - The ID of the notification to mark as read.
   * @returns {{ success: boolean, notification: Object|null, message: string }}
   */
  const markNotificationAsRead = useCallback((notificationId) => {
    if (!notificationId) {
      return { success: false, notification: null, message: 'Notification ID is required.' };
    }

    try {
      const updated = markAsRead(notificationId);
      if (updated) {
        refreshNotifications();
        return {
          success: true,
          notification: updated,
          message: 'Notification marked as read.',
        };
      }
      return { success: false, notification: null, message: 'Notification not found.' };
    } catch (error) {
      console.error('[NotificationContext] Error marking notification as read:', error);
      return {
        success: false,
        notification: null,
        message: `Failed to mark notification as read: ${error.message}`,
      };
    }
  }, [refreshNotifications]);

  /**
   * Marks all notifications for the current user as read.
   *
   * @returns {{ success: boolean, count: number, message: string }}
   */
  const markAllNotificationsAsRead = useCallback(() => {
    if (!user || !user.id) {
      return { success: false, count: 0, message: 'No user is currently logged in.' };
    }

    try {
      const count = markAllAsRead(user.id);
      refreshNotifications();
      return {
        success: true,
        count,
        message: `${count} notification${count !== 1 ? 's' : ''} marked as read.`,
      };
    } catch (error) {
      console.error('[NotificationContext] Error marking all notifications as read:', error);
      return {
        success: false,
        count: 0,
        message: `Failed to mark all notifications as read: ${error.message}`,
      };
    }
  }, [user, refreshNotifications]);

  /**
   * Removes all notifications for the current user.
   *
   * @returns {{ success: boolean, count: number, message: string }}
   */
  const clearAllNotifications = useCallback(() => {
    if (!user || !user.id) {
      return { success: false, count: 0, message: 'No user is currently logged in.' };
    }

    try {
      const count = clearNotifications(user.id);
      refreshNotifications();
      return {
        success: true,
        count,
        message: `${count} notification${count !== 1 ? 's' : ''} cleared.`,
      };
    } catch (error) {
      console.error('[NotificationContext] Error clearing notifications:', error);
      return {
        success: false,
        count: 0,
        message: `Failed to clear notifications: ${error.message}`,
      };
    }
  }, [user, refreshNotifications]);

  const contextValue = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      refreshNotifications,
      addNotification,
      dismissNotification,
      markNotificationAsRead,
      markAllNotificationsAsRead,
      clearAllNotifications,
    }),
    [
      notifications,
      unreadCount,
      loading,
      refreshNotifications,
      addNotification,
      dismissNotification,
      markNotificationAsRead,
      markAllNotificationsAsRead,
      clearAllNotifications,
    ],
  );

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
    </NotificationContext.Provider>
  );
};

NotificationProvider.propTypes = {
  children: PropTypes.node.isRequired,
};

export default NotificationContext;