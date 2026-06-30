/**
 * Export Service (ExportFactory) for Enterprise Expense Tracker
 *
 * Generates CSV or Excel file exports from claims data using SheetJS (xlsx)
 * and file-saver. Includes all required fields: claim ID, employee, amount,
 * currency, category, cost centre, status, approver, submission date,
 * finance decision.
 *
 * Role-checked to ensure only finance, admin, and manager users can export.
 * All data is sourced from localStorage via existing services.
 */

import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import dayjs from 'dayjs';
import { getCurrentUser, getUsers } from './storageService.js';
import { hasPermission } from './accessControlService.js';
import { getClaims } from './claimService.js';
import { addLog } from './auditService.js';
import { DATE_FORMATS } from '../constants.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Builds a user lookup map from the users array.
 *
 * @returns {Object<string, Object>} Map of userId to user object.
 */
const buildUserMap = () => {
  const users = getUsers();
  const map = {};
  users.forEach((user) => {
    map[user.id] = user;
  });
  return map;
};

/**
 * Resolves a user's display name from their ID using the user map.
 *
 * @param {string} userId - The user ID to resolve.
 * @param {Object<string, Object>} userMap - Map of userId to user object.
 * @returns {string} The user's full name, or empty string if not found.
 */
const resolveUserName = (userId, userMap) => {
  if (!userId) {
    return '';
  }
  if (userId === 'system') {
    return 'System (Auto)';
  }
  const user = userMap[userId];
  if (user) {
    return `${user.firstName} ${user.lastName}`;
  }
  return userId;
};

/**
 * Determines the finance decision string for a claim based on its status
 * and finance review fields.
 *
 * @param {Object} claim - The claim object.
 * @returns {string} The finance decision string.
 */
const getFinanceDecision = (claim) => {
  if (!claim) {
    return '';
  }

  if (claim.status === 'Reimbursed') {
    return 'Approved & Reimbursed';
  }
  if (claim.status === 'Finance Approved' || claim.status === 'Ready for Reimbursement') {
    return 'Approved';
  }
  if (claim.status === 'Pending Finance Review') {
    return 'Pending';
  }
  if (claim.status === 'Rejected' && claim.financeReviewedBy) {
    return 'Rejected';
  }
  if (claim.status === 'Returned for Correction' && claim.financeReviewedBy) {
    return 'Returned for Correction';
  }
  if (claim.status === 'Rejected') {
    return 'Rejected';
  }

  return '';
};

/**
 * Transforms claims data into export-ready row objects with all required fields.
 *
 * @param {Array<Object>} claims - Array of claim objects.
 * @returns {Array<Object>} Array of export row objects.
 */
const transformClaimsToRows = (claims) => {
  const userMap = buildUserMap();

  return claims.map((claim) => {
    const submitter = userMap[claim.submittedBy];
    const employeeName = submitter
      ? `${submitter.firstName} ${submitter.lastName}`
      : claim.submittedBy || '';

    const approverName = resolveUserName(claim.approvedBy, userMap);
    const financeReviewer = resolveUserName(claim.financeReviewedBy, userMap);

    const submissionDate = claim.submittedAt
      ? dayjs(claim.submittedAt).format(DATE_FORMATS.DISPLAY)
      : '';

    const expenseDate = claim.expenseDate
      ? dayjs(claim.expenseDate).format(DATE_FORMATS.DISPLAY)
      : '';

    return {
      'Claim ID': claim.id || '',
      'Employee': employeeName,
      'Department': claim.department || '',
      'Amount': claim.amount || 0,
      'Currency': claim.currency || '',
      'Category': claim.category || '',
      'Cost Centre': claim.costCentre || '',
      'Status': claim.status || '',
      'Approver': approverName,
      'Finance Reviewer': financeReviewer,
      'Expense Date': expenseDate,
      'Submission Date': submissionDate,
      'Finance Decision': getFinanceDecision(claim),
      'Title': claim.title || '',
      'Description': claim.description || '',
      'Notes': claim.notes || '',
    };
  });
};

/**
 * Generates a filename for the export file.
 *
 * @param {string} format - The export format ('csv' or 'excel').
 * @returns {string} The generated filename.
 */
const generateFileName = (format) => {
  const timestamp = dayjs().format('YYYY-MM-DD_HHmmss');
  const extension = format === 'csv' ? 'csv' : 'xlsx';
  return `expense_claims_export_${timestamp}.${extension}`;
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Generates a CSV or Excel export file from claims data and triggers a download.
 * Role-checked to ensure only authorized users (Finance, Admin, Manager) can export.
 *
 * @param {Array<Object>} [claims] - Optional array of claim objects to export.
 *   If not provided, all claims are loaded from storage.
 * @param {string} [format='csv'] - The export format: 'csv' or 'excel'.
 * @param {Object} [options={}] - Additional options.
 * @param {string} [options.fileName] - Custom file name for the export.
 * @param {Object} [options.filters] - Filters to apply when loading claims from storage.
 * @returns {{ success: boolean, fileName: string, recordCount: number, message: string }}
 *   Result object with export details.
 * @throws {Error} If user is not authenticated or lacks permission.
 */
export const generateExport = (claims, format = 'csv', options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'reports', 'export')) {
    throw new Error('Unauthorized: insufficient permissions to export data. Only Finance, Manager, and Admin roles can export.');
  }

  // Validate format
  const normalizedFormat = (format || 'csv').toLowerCase();
  if (normalizedFormat !== 'csv' && normalizedFormat !== 'excel') {
    throw new Error('Validation error: format must be "csv" or "excel".');
  }

  // Load claims if not provided
  let claimsData;
  if (claims && Array.isArray(claims) && claims.length > 0) {
    claimsData = claims;
  } else {
    const filters = options.filters || {};
    claimsData = getClaims(filters);
  }

  if (!claimsData || claimsData.length === 0) {
    return {
      success: false,
      fileName: '',
      recordCount: 0,
      message: 'No claims data available for export.',
    };
  }

  // Transform claims to export rows
  const rows = transformClaimsToRows(claimsData);

  // Generate file name
  const fileName = options.fileName || generateFileName(normalizedFormat);

  try {
    // Create workbook and worksheet
    const worksheet = XLSX.utils.json_to_sheet(rows);

    // Set column widths for better readability
    const columnWidths = [
      { wch: 20 },  // Claim ID
      { wch: 20 },  // Employee
      { wch: 15 },  // Department
      { wch: 12 },  // Amount
      { wch: 8 },   // Currency
      { wch: 22 },  // Category
      { wch: 15 },  // Cost Centre
      { wch: 28 },  // Status
      { wch: 20 },  // Approver
      { wch: 20 },  // Finance Reviewer
      { wch: 15 },  // Expense Date
      { wch: 18 },  // Submission Date
      { wch: 22 },  // Finance Decision
      { wch: 40 },  // Title
      { wch: 50 },  // Description
      { wch: 30 },  // Notes
    ];
    worksheet['!cols'] = columnWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Expense Claims');

    if (normalizedFormat === 'csv') {
      // Generate CSV
      const csvContent = XLSX.utils.sheet_to_csv(worksheet);
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      saveAs(blob, fileName);
    } else {
      // Generate Excel
      const excelBuffer = XLSX.write(workbook, {
        bookType: 'xlsx',
        type: 'array',
      });
      const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      saveAs(blob, fileName);
    }

    // Audit log the export action
    try {
      addLog({
        actor: currentUser.id,
        action: 'data_exported',
        target: 'export',
        details: `Exported ${claimsData.length} claims as ${normalizedFormat.toUpperCase()}. File: "${fileName}".`,
        previousStatus: null,
        newStatus: null,
      });
    } catch (logError) {
      console.error('[exportService] Failed to write audit log for export:', logError);
    }

    return {
      success: true,
      fileName,
      recordCount: claimsData.length,
      message: `Successfully exported ${claimsData.length} claims as ${normalizedFormat.toUpperCase()}.`,
    };
  } catch (error) {
    console.error('[exportService] Error generating export:', error);
    throw new Error(`Export generation failed: ${error.message}`);
  }
};

/**
 * Generates a CSV export and triggers download.
 * Convenience wrapper around generateExport with format='csv'.
 *
 * @param {Array<Object>} [claims] - Optional array of claim objects to export.
 * @param {Object} [options={}] - Additional options.
 * @returns {{ success: boolean, fileName: string, recordCount: number, message: string }}
 */
export const exportToCsv = (claims, options = {}) => {
  return generateExport(claims, 'csv', options);
};

/**
 * Generates an Excel export and triggers download.
 * Convenience wrapper around generateExport with format='excel'.
 *
 * @param {Array<Object>} [claims] - Optional array of claim objects to export.
 * @param {Object} [options={}] - Additional options.
 * @returns {{ success: boolean, fileName: string, recordCount: number, message: string }}
 */
export const exportToExcel = (claims, options = {}) => {
  return generateExport(claims, 'excel', options);
};

/**
 * Exports claims matching the given filters.
 * Loads claims from storage using the provided filters, then generates the export.
 *
 * @param {Object} [filters={}] - Filters to apply when loading claims.
 * @param {string} [filters.status] - Filter by status.
 * @param {string[]} [filters.statuses] - Filter by multiple statuses.
 * @param {string} [filters.department] - Filter by department.
 * @param {string} [filters.category] - Filter by category.
 * @param {string} [filters.costCentre] - Filter by cost centre.
 * @param {string} [filters.startDate] - Filter expenses on or after this date.
 * @param {string} [filters.endDate] - Filter expenses on or before this date.
 * @param {string} [filters.submittedBy] - Filter by submitter user ID.
 * @param {string} [format='csv'] - The export format: 'csv' or 'excel'.
 * @returns {{ success: boolean, fileName: string, recordCount: number, message: string }}
 */
export const exportFilteredClaims = (filters = {}, format = 'csv') => {
  const claims = getClaims(filters);
  return generateExport(claims, format, { filters });
};

/**
 * Returns the list of fields included in the export.
 *
 * @returns {string[]} Array of field names included in the export.
 */
export const getExportFields = () => {
  return [
    'Claim ID',
    'Employee',
    'Department',
    'Amount',
    'Currency',
    'Category',
    'Cost Centre',
    'Status',
    'Approver',
    'Finance Reviewer',
    'Expense Date',
    'Submission Date',
    'Finance Decision',
    'Title',
    'Description',
    'Notes',
  ];
};

/**
 * Returns the supported export formats.
 *
 * @returns {Array<{value: string, label: string}>} Array of supported format objects.
 */
export const getSupportedFormats = () => {
  return [
    { value: 'csv', label: 'CSV (.csv)' },
    { value: 'excel', label: 'Excel (.xlsx)' },
  ];
};

/**
 * Checks whether the current user can export data.
 *
 * @returns {boolean} true if the current user has export permissions.
 */
export const canExport = () => {
  try {
    const currentUser = getCurrentUser();
    if (!currentUser) {
      return false;
    }
    return hasPermission(currentUser.role, 'reports', 'export');
  } catch (error) {
    console.error('[exportService] Error checking export permission:', error);
    return false;
  }
};

/**
 * Generates a preview of the export data without triggering a download.
 * Useful for showing a preview in the UI before exporting.
 *
 * @param {Array<Object>} [claims] - Optional array of claim objects.
 * @param {Object} [options={}] - Additional options.
 * @param {Object} [options.filters] - Filters to apply when loading claims.
 * @param {number} [options.limit=10] - Maximum number of preview rows.
 * @returns {{ fields: string[], rows: Array<Object>, totalCount: number }}
 *   Preview data with fields, sample rows, and total count.
 */
export const getExportPreview = (claims, options = {}) => {
  const currentUser = getCurrentUser();
  if (!currentUser) {
    throw new Error('No authenticated user.');
  }

  if (!hasPermission(currentUser.role, 'reports', 'export')) {
    throw new Error('Unauthorized: insufficient permissions to preview export data.');
  }

  let claimsData;
  if (claims && Array.isArray(claims) && claims.length > 0) {
    claimsData = claims;
  } else {
    const filters = options.filters || {};
    claimsData = getClaims(filters);
  }

  const totalCount = claimsData.length;
  const limit = options.limit || 10;
  const previewClaims = claimsData.slice(0, limit);
  const rows = transformClaimsToRows(previewClaims);

  return {
    fields: getExportFields(),
    rows,
    totalCount,
  };
};