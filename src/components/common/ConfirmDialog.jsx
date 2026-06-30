import React from 'react';
import PropTypes from 'prop-types';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Box from '@mui/material/Box';
import CloseIcon from '@mui/icons-material/Close';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';

/**
 * Maps dialog variant to icon and color configuration.
 * @type {Object<string, {icon: React.ReactElement, color: string}>}
 */
const VARIANT_CONFIG = {
  warning: {
    icon: <WarningAmberIcon sx={{ fontSize: 48 }} />,
    color: 'warning.main',
    buttonColor: 'warning',
  },
  danger: {
    icon: <DeleteOutlineIcon sx={{ fontSize: 48 }} />,
    color: 'error.main',
    buttonColor: 'error',
  },
  success: {
    icon: <CheckCircleOutlineIcon sx={{ fontSize: 48 }} />,
    color: 'success.main',
    buttonColor: 'success',
  },
  info: {
    icon: <InfoOutlinedIcon sx={{ fontSize: 48 }} />,
    color: 'info.main',
    buttonColor: 'primary',
  },
};

/**
 * ConfirmDialog component that renders a reusable Material UI confirmation dialog.
 *
 * Supports multiple visual variants (warning, danger, success, info) with
 * appropriate icons and button colors. Used for delete, submit, and approval
 * confirmations throughout the application.
 *
 * @param {Object} props
 * @param {boolean} props.open - Whether the dialog is open.
 * @param {string} [props.title='Confirm Action'] - The dialog title.
 * @param {string} [props.message='Are you sure you want to proceed?'] - The dialog message/body text.
 * @param {string} [props.confirmLabel='Confirm'] - Label for the confirm button.
 * @param {string} [props.cancelLabel='Cancel'] - Label for the cancel button.
 * @param {function} props.onConfirm - Callback invoked when the confirm button is clicked.
 * @param {function} props.onCancel - Callback invoked when the cancel button is clicked or the dialog is dismissed.
 * @param {string} [props.variant='warning'] - Visual variant: 'warning', 'danger', 'success', or 'info'.
 * @param {boolean} [props.loading=false] - Whether the confirm action is in progress (disables buttons).
 * @param {boolean} [props.showIcon=true] - Whether to display the variant icon.
 * @param {string} [props.maxWidth='xs'] - Maximum width of the dialog.
 * @param {React.ReactNode} [props.children] - Optional additional content to render in the dialog body.
 * @returns {React.ReactElement}
 */
const ConfirmDialog = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  variant,
  loading,
  showIcon,
  maxWidth,
  children,
}) => {
  const config = VARIANT_CONFIG[variant] || VARIANT_CONFIG.warning;

  /**
   * Handles the dialog close event. Only closes if not loading.
   *
   * @param {Object} _event - The event object.
   * @param {string} reason - The reason for closing ('backdropClick', 'escapeKeyDown').
   */
  const handleClose = (_event, reason) => {
    if (loading) {
      return;
    }
    // Prevent closing on backdrop click when loading
    if (reason === 'backdropClick' && loading) {
      return;
    }
    onCancel();
  };

  /**
   * Handles the confirm button click.
   */
  const handleConfirm = () => {
    if (loading) {
      return;
    }
    onConfirm();
  };

  /**
   * Handles the cancel button click.
   */
  const handleCancel = () => {
    if (loading) {
      return;
    }
    onCancel();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={maxWidth}
      fullWidth
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
    >
      <DialogTitle
        id="confirm-dialog-title"
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pr: 1,
        }}
      >
        {title}
        <IconButton
          aria-label="close"
          onClick={handleCancel}
          disabled={loading}
          size="small"
          sx={{ color: 'text.secondary' }}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent>
        {showIcon && (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              mb: 2,
              color: config.color,
            }}
          >
            {config.icon}
          </Box>
        )}

        {message && (
          <DialogContentText
            id="confirm-dialog-description"
            sx={{
              textAlign: showIcon ? 'center' : 'left',
              color: 'text.secondary',
            }}
          >
            {message}
          </DialogContentText>
        )}

        {children}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button
          onClick={handleCancel}
          disabled={loading}
          color="inherit"
          variant="outlined"
          aria-label={cancelLabel}
          sx={{
            color: 'text.secondary',
            borderColor: 'divider',
            '&:hover': {
              borderColor: 'text.secondary',
              backgroundColor: 'action.hover',
            },
          }}
        >
          {cancelLabel}
        </Button>
        <Button
          onClick={handleConfirm}
          disabled={loading}
          color={config.buttonColor}
          variant="contained"
          autoFocus
          aria-label={confirmLabel}
        >
          {loading ? 'Processing...' : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

ConfirmDialog.propTypes = {
  /** Whether the dialog is open. */
  open: PropTypes.bool.isRequired,
  /** The dialog title. */
  title: PropTypes.string,
  /** The dialog message/body text. */
  message: PropTypes.string,
  /** Label for the confirm button. */
  confirmLabel: PropTypes.string,
  /** Label for the cancel button. */
  cancelLabel: PropTypes.string,
  /** Callback invoked when the confirm button is clicked. */
  onConfirm: PropTypes.func.isRequired,
  /** Callback invoked when the cancel button is clicked or the dialog is dismissed. */
  onCancel: PropTypes.func.isRequired,
  /** Visual variant: 'warning', 'danger', 'success', or 'info'. */
  variant: PropTypes.oneOf(['warning', 'danger', 'success', 'info']),
  /** Whether the confirm action is in progress (disables buttons). */
  loading: PropTypes.bool,
  /** Whether to display the variant icon. */
  showIcon: PropTypes.bool,
  /** Maximum width of the dialog. */
  maxWidth: PropTypes.oneOf(['xs', 'sm', 'md', 'lg', 'xl']),
  /** Optional additional content to render in the dialog body. */
  children: PropTypes.node,
};

ConfirmDialog.defaultProps = {
  title: 'Confirm Action',
  message: 'Are you sure you want to proceed?',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  variant: 'warning',
  loading: false,
  showIcon: true,
  maxWidth: 'xs',
  children: undefined,
};

export default ConfirmDialog;