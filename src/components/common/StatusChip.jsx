import React from 'react';
import PropTypes from 'prop-types';
import Chip from '@mui/material/Chip';
import { EXPENSE_STATUS, STATUS_COLORS } from '../../constants.js';

/**
 * Maps expense statuses to short display labels for compact rendering.
 * @type {Object<string, string>}
 */
const STATUS_LABELS = {
  [EXPENSE_STATUS.DRAFT]: 'Draft',
  [EXPENSE_STATUS.SUBMITTED]: 'Submitted',
  [EXPENSE_STATUS.PENDING_MANAGER_APPROVAL]: 'Pending Manager',
  [EXPENSE_STATUS.CLARIFICATION_REQUIRED]: 'Clarification',
  [EXPENSE_STATUS.REJECTED]: 'Rejected',
  [EXPENSE_STATUS.APPROVED_BY_MANAGER]: 'Manager Approved',
  [EXPENSE_STATUS.PENDING_FINANCE_REVIEW]: 'Finance Review',
  [EXPENSE_STATUS.RETURNED_FOR_CORRECTION]: 'Returned',
  [EXPENSE_STATUS.FINANCE_APPROVED]: 'Finance Approved',
  [EXPENSE_STATUS.READY_FOR_REIMBURSEMENT]: 'Ready to Reimburse',
  [EXPENSE_STATUS.REIMBURSED]: 'Reimbursed',
  [EXPENSE_STATUS.CANCELLED]: 'Cancelled',
};

/**
 * Resolves the background color for a given status string.
 * Falls back to a neutral grey if the status is not recognized.
 *
 * @param {string} status - The expense status value.
 * @returns {string} A hex color string.
 */
const getStatusColor = (status) => {
  if (!status) {
    return '#9e9e9e';
  }
  return STATUS_COLORS[status] || '#9e9e9e';
};

/**
 * Resolves the display label for a given status string.
 * Falls back to the raw status value if no short label is defined.
 *
 * @param {string} status - The expense status value.
 * @returns {string} The display label.
 */
const getStatusLabel = (status) => {
  if (!status) {
    return 'Unknown';
  }
  return STATUS_LABELS[status] || status;
};

/**
 * Determines an appropriate text color (white or dark) based on the
 * background color luminance for accessibility contrast.
 *
 * @param {string} hexColor - A hex color string (e.g. '#1976d2').
 * @returns {string} '#ffffff' for dark backgrounds, 'rgba(0, 0, 0, 0.87)' for light backgrounds.
 */
const getContrastTextColor = (hexColor) => {
  if (!hexColor || typeof hexColor !== 'string') {
    return '#ffffff';
  }

  const hex = hexColor.replace('#', '');
  if (hex.length !== 6) {
    return '#ffffff';
  }

  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);

  // Relative luminance formula (WCAG 2.0)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

  return luminance > 0.55 ? 'rgba(0, 0, 0, 0.87)' : '#ffffff';
};

/**
 * StatusChip component that renders a color-coded Material UI Chip
 * representing an expense claim status.
 *
 * The chip background color is derived from the STATUS_COLORS mapping,
 * and the text color is automatically calculated for accessible contrast.
 * A compact label is used when available; otherwise the raw status string
 * is displayed.
 *
 * @param {Object} props
 * @param {string} props.status - The expense status value (from EXPENSE_STATUS).
 * @param {string} [props.size='small'] - The chip size: 'small' or 'medium'.
 * @param {string} [props.variant='filled'] - The chip variant: 'filled' or 'outlined'.
 * @param {string} [props.label] - Optional custom label override.
 * @param {Object} [props.sx] - Optional additional MUI sx styles.
 * @returns {React.ReactElement}
 */
const StatusChip = ({ status, size, variant, label, sx, ...rest }) => {
  const bgColor = getStatusColor(status);
  const displayLabel = label || getStatusLabel(status);
  const textColor = getContrastTextColor(bgColor);

  const isFilled = variant === 'filled';

  return (
    <Chip
      label={displayLabel}
      size={size}
      variant={variant}
      aria-label={`Status: ${status || 'Unknown'}`}
      sx={{
        fontWeight: 600,
        fontSize: size === 'small' ? '0.75rem' : '0.8125rem',
        letterSpacing: '0.01em',
        ...(isFilled
          ? {
              backgroundColor: bgColor,
              color: textColor,
              '&:hover': {
                backgroundColor: bgColor,
              },
            }
          : {
              borderColor: bgColor,
              color: bgColor,
              borderWidth: 1.5,
            }),
        ...sx,
      }}
      {...rest}
    />
  );
};

StatusChip.propTypes = {
  /** The expense status value (from EXPENSE_STATUS constants). */
  status: PropTypes.string.isRequired,
  /** The chip size. */
  size: PropTypes.oneOf(['small', 'medium']),
  /** The chip variant. */
  variant: PropTypes.oneOf(['filled', 'outlined']),
  /** Optional custom label override. If not provided, a label is derived from the status. */
  label: PropTypes.string,
  /** Optional additional MUI sx styles to merge. */
  sx: PropTypes.object,
};

StatusChip.defaultProps = {
  size: 'small',
  variant: 'filled',
  label: undefined,
  sx: undefined,
};

export default StatusChip;