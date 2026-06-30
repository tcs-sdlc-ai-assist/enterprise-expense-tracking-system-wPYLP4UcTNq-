import React, { useState, useCallback } from 'react';
import IconButton from '@mui/material/IconButton';
import Badge from '@mui/material/Badge';
import Popover from '@mui/material/Popover';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import Divider from '@mui/material/Divider';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import NotificationsIcon from '@mui/icons-material/Notifications';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import SendIcon from '@mui/icons-material/Send';
import ThumbUpAltOutlinedIcon from '@mui/icons-material/ThumbUpAltOutlined';
import ThumbDownAltOutlinedIcon from '@mui/icons-material/ThumbDownAltOutlined';
import ReplayIcon from '@mui/icons-material/Replay';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import PaymentIcon from '@mui/icons-material/Payment';
import CommentOutlinedIcon from '@mui/icons-material/CommentOutlined';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime.js';
import { useNotifications } from '../../contexts/NotificationContext.jsx';
import { NOTIFICATION_TYPES } from '../../constants.js';

dayjs.extend(relativeTime);

/**
 * Maximum number of notifications to display in the dropdown.
 * @type {number}
 */
const MAX_VISIBLE_NOTIFICATIONS = 10;

/**
 * Returns the appropriate icon component for a notification type.
 *
 * @param {string} type - The notification type.
 * @returns {React.ReactElement} The icon element.
 */
const getNotificationIcon = (type) => {
  switch (type) {
    case NOTIFICATION_TYPES.SUCCESS:
      return <CheckCircleOutlineIcon fontSize="small" color="success" />;
    case NOTIFICATION_TYPES.ERROR:
      return <ErrorOutlineIcon fontSize="small" color="error" />;
    case NOTIFICATION_TYPES.WARNING:
      return <WarningAmberIcon fontSize="small" color="warning" />;
    case NOTIFICATION_TYPES.INFO:
      return <InfoOutlinedIcon fontSize="small" color="info" />;
    case NOTIFICATION_TYPES.EXPENSE_SUBMITTED:
      return <SendIcon fontSize="small" color="primary" />;
    case NOTIFICATION_TYPES.EXPENSE_APPROVED:
      return <ThumbUpAltOutlinedIcon fontSize="small" color="success" />;
    case NOTIFICATION_TYPES.EXPENSE_REJECTED:
      return <ThumbDownAltOutlinedIcon fontSize="small" color="error" />;
    case NOTIFICATION_TYPES.EXPENSE_RETURNED:
      return <ReplayIcon fontSize="small" color="warning" />;
    case NOTIFICATION_TYPES.CLARIFICATION_REQUESTED:
      return <HelpOutlineIcon fontSize="small" color="warning" />;
    case NOTIFICATION_TYPES.REIMBURSEMENT_COMPLETE:
      return <PaymentIcon fontSize="small" color="success" />;
    case NOTIFICATION_TYPES.COMMENT_ADDED:
      return <CommentOutlinedIcon fontSize="small" color="info" />;
    case NOTIFICATION_TYPES.BUDGET_WARNING:
      return <AccountBalanceWalletIcon fontSize="small" color="warning" />;
    case NOTIFICATION_TYPES.BUDGET_EXCEEDED:
      return <AccountBalanceWalletIcon fontSize="small" color="error" />;
    default:
      return <NotificationsIcon fontSize="small" color="action" />;
  }
};

/**
 * Formats a timestamp into a human-readable relative time string.
 *
 * @param {string} timestamp - ISO date string.
 * @returns {string} Relative time string (e.g. "2 hours ago").
 */
const formatTimestamp = (timestamp) => {
  if (!timestamp) {
    return '';
  }
  return dayjs(timestamp).fromNow();
};

/**
 * NotificationBell component that renders a notification bell icon with a badge
 * showing the unread notification count. Clicking the bell opens a popover
 * dropdown listing recent notifications with type-specific icons, messages,
 * timestamps, and a mark-as-read action.
 *
 * @returns {React.ReactElement}
 */
const NotificationBell = () => {
  const {
    notifications,
    unreadCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearAllNotifications,
  } = useNotifications();

  const [anchorEl, setAnchorEl] = useState(null);
  const open = Boolean(anchorEl);

  /**
   * Opens the notification popover.
   *
   * @param {React.MouseEvent<HTMLElement>} event - The click event.
   */
  const handleOpen = useCallback((event) => {
    setAnchorEl(event.currentTarget);
  }, []);

  /**
   * Closes the notification popover.
   */
  const handleClose = useCallback(() => {
    setAnchorEl(null);
  }, []);

  /**
   * Marks a single notification as read.
   *
   * @param {string} notificationId - The ID of the notification to mark as read.
   */
  const handleMarkAsRead = useCallback((notificationId) => {
    markNotificationAsRead(notificationId);
  }, [markNotificationAsRead]);

  /**
   * Marks all notifications as read.
   */
  const handleMarkAllAsRead = useCallback(() => {
    markAllNotificationsAsRead();
  }, [markAllNotificationsAsRead]);

  /**
   * Clears all notifications.
   */
  const handleClearAll = useCallback(() => {
    clearAllNotifications();
    handleClose();
  }, [clearAllNotifications, handleClose]);

  const visibleNotifications = notifications.slice(0, MAX_VISIBLE_NOTIFICATIONS);
  const hasNotifications = notifications.length > 0;

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          color="inherit"
          onClick={handleOpen}
          aria-label={`${unreadCount} unread notifications`}
          aria-controls={open ? 'notification-popover' : undefined}
          aria-haspopup="true"
          aria-expanded={open ? 'true' : undefined}
          sx={{ mr: 1 }}
        >
          <Badge badgeContent={unreadCount} color="error" max={99}>
            <NotificationsIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Popover
        id="notification-popover"
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        slotProps={{
          paper: {
            elevation: 3,
            sx: {
              width: 380,
              maxHeight: 480,
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              mt: 1,
            },
          },
        }}
      >
        {/* Header */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 2,
            py: 1.5,
            borderBottom: 1,
            borderColor: 'divider',
          }}
        >
          <Typography variant="h6" sx={{ fontSize: '1rem', fontWeight: 600 }}>
            Notifications
          </Typography>
          {unreadCount > 0 && (
            <Button
              size="small"
              startIcon={<DoneAllIcon />}
              onClick={handleMarkAllAsRead}
              sx={{ textTransform: 'none', fontSize: '0.75rem' }}
            >
              Mark all read
            </Button>
          )}
        </Box>

        {/* Notification list */}
        <Box sx={{ flex: 1, overflow: 'auto' }}>
          {!hasNotifications ? (
            <Box
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                py: 4,
                px: 2,
              }}
            >
              <NotificationsIcon
                sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }}
              />
              <Typography variant="body2" color="text.secondary">
                No notifications
              </Typography>
            </Box>
          ) : (
            <List disablePadding>
              {visibleNotifications.map((notification, index) => (
                <React.Fragment key={notification.id}>
                  <ListItem
                    alignItems="flex-start"
                    sx={{
                      px: 2,
                      py: 1.25,
                      backgroundColor: notification.read
                        ? 'transparent'
                        : 'action.hover',
                      '&:hover': {
                        backgroundColor: notification.read
                          ? 'action.hover'
                          : 'action.selected',
                      },
                      cursor: 'default',
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 36, mt: 0.5 }}>
                      {getNotificationIcon(notification.type)}
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: notification.read ? 400 : 600,
                            lineHeight: 1.4,
                            pr: 4,
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {notification.message}
                        </Typography>
                      }
                      secondary={
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          component="span"
                        >
                          {formatTimestamp(notification.createdAt)}
                        </Typography>
                      }
                      sx={{ my: 0 }}
                    />
                    {!notification.read && (
                      <ListItemSecondaryAction>
                        <Tooltip title="Mark as read">
                          <IconButton
                            edge="end"
                            size="small"
                            onClick={() => handleMarkAsRead(notification.id)}
                            aria-label={`Mark notification as read: ${notification.title || 'notification'}`}
                          >
                            <MarkEmailReadOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </ListItemSecondaryAction>
                    )}
                  </ListItem>
                  {index < visibleNotifications.length - 1 && (
                    <Divider component="li" variant="inset" />
                  )}
                </React.Fragment>
              ))}
              {notifications.length > MAX_VISIBLE_NOTIFICATIONS && (
                <Box sx={{ textAlign: 'center', py: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    Showing {MAX_VISIBLE_NOTIFICATIONS} of {notifications.length} notifications
                  </Typography>
                </Box>
              )}
            </List>
          )}
        </Box>

        {/* Footer */}
        {hasNotifications && (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              borderTop: 1,
              borderColor: 'divider',
              px: 2,
              py: 1,
            }}
          >
            <Button
              size="small"
              color="error"
              startIcon={<DeleteSweepIcon />}
              onClick={handleClearAll}
              sx={{ textTransform: 'none', fontSize: '0.75rem' }}
            >
              Clear all
            </Button>
          </Box>
        )}
      </Popover>
    </>
  );
};

export default NotificationBell;