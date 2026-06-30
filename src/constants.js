/**
 * Application-wide constants for Enterprise Expense Tracker
 */

/**
 * Expense status enum representing all possible states in the approval workflow
 * @readonly
 * @enum {string}
 */
export const EXPENSE_STATUS = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  PENDING_MANAGER_APPROVAL: 'Pending Manager Approval',
  CLARIFICATION_REQUIRED: 'Clarification Required',
  REJECTED: 'Rejected',
  APPROVED_BY_MANAGER: 'Approved by Manager',
  PENDING_FINANCE_REVIEW: 'Pending Finance Review',
  RETURNED_FOR_CORRECTION: 'Returned for Correction',
  FINANCE_APPROVED: 'Finance Approved',
  READY_FOR_REIMBURSEMENT: 'Ready for Reimbursement',
  REIMBURSED: 'Reimbursed',
  CANCELLED: 'Cancelled',
};

/**
 * All expense statuses as an ordered array
 * @type {string[]}
 */
export const EXPENSE_STATUS_LIST = [
  EXPENSE_STATUS.DRAFT,
  EXPENSE_STATUS.SUBMITTED,
  EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
  EXPENSE_STATUS.CLARIFICATION_REQUIRED,
  EXPENSE_STATUS.REJECTED,
  EXPENSE_STATUS.APPROVED_BY_MANAGER,
  EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
  EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
  EXPENSE_STATUS.FINANCE_APPROVED,
  EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
  EXPENSE_STATUS.REIMBURSED,
  EXPENSE_STATUS.CANCELLED,
];

/**
 * User roles within the application
 * @readonly
 * @enum {string}
 */
export const USER_ROLES = {
  EMPLOYEE: 'Employee',
  MANAGER: 'Manager',
  FINANCE: 'Finance',
  ADMIN: 'Admin',
};

/**
 * All user roles as an array
 * @type {string[]}
 */
export const USER_ROLES_LIST = [
  USER_ROLES.EMPLOYEE,
  USER_ROLES.MANAGER,
  USER_ROLES.FINANCE,
  USER_ROLES.ADMIN,
];

/**
 * Supported file types for receipt/document uploads
 * @type {Object}
 */
export const SUPPORTED_FILE_TYPES = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
};

/**
 * Flat array of all supported file extensions
 * @type {string[]}
 */
export const SUPPORTED_FILE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.gif',
  '.webp',
  '.pdf',
];

/**
 * Flat array of all supported MIME types
 * @type {string[]}
 */
export const SUPPORTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
];

/**
 * Maximum file size in bytes (5 MB)
 * @type {number}
 */
export const MAX_FILE_SIZE = 5 * 1024 * 1024;

/**
 * Currency list with code, name, and symbol
 * @type {Array<{code: string, name: string, symbol: string}>}
 */
export const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩' },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$' },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr' },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr' },
  { code: 'DKK', name: 'Danish Krone', symbol: 'kr' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ' },
];

/**
 * Default currency code
 * @type {string}
 */
export const DEFAULT_CURRENCY = 'USD';

/**
 * Default expense categories
 * @type {Array<{id: string, name: string, icon: string}>}
 */
export const DEFAULT_CATEGORIES = [
  { id: 'travel', name: 'Travel', icon: 'Flight' },
  { id: 'accommodation', name: 'Accommodation', icon: 'Hotel' },
  { id: 'meals', name: 'Meals & Entertainment', icon: 'Restaurant' },
  { id: 'transport', name: 'Transportation', icon: 'DirectionsCar' },
  { id: 'office_supplies', name: 'Office Supplies', icon: 'BusinessCenter' },
  { id: 'software', name: 'Software & Subscriptions', icon: 'Computer' },
  { id: 'communication', name: 'Communication', icon: 'Phone' },
  { id: 'training', name: 'Training & Education', icon: 'School' },
  { id: 'equipment', name: 'Equipment', icon: 'Build' },
  { id: 'medical', name: 'Medical', icon: 'LocalHospital' },
  { id: 'parking', name: 'Parking & Tolls', icon: 'LocalParking' },
  { id: 'mileage', name: 'Mileage', icon: 'Speed' },
  { id: 'other', name: 'Other', icon: 'MoreHoriz' },
];

/**
 * Category names as a flat array
 * @type {string[]}
 */
export const CATEGORY_NAMES = DEFAULT_CATEGORIES.map((cat) => cat.name);

/**
 * Reference date used for relative date calculations and demo data
 * @type {string}
 */
export const REFERENCE_DATE = '2026-06-30';

/**
 * localStorage keys used throughout the application
 * @readonly
 * @enum {string}
 */
export const LOCAL_STORAGE_KEYS = {
  EXPENSES: 'eet_expenses',
  USER: 'eet_user',
  USERS: 'eet_users',
  SETTINGS: 'eet_settings',
  THEME: 'eet_theme',
  NOTIFICATIONS: 'eet_notifications',
  CATEGORIES: 'eet_categories',
  BUDGETS: 'eet_budgets',
  AUDIT_LOG: 'eet_audit_log',
  COMMENTS: 'eet_comments',
  ATTACHMENTS: 'eet_attachments',
};

/**
 * Notification types for in-app notifications
 * @readonly
 * @enum {string}
 */
export const NOTIFICATION_TYPES = {
  SUCCESS: 'success',
  ERROR: 'error',
  WARNING: 'warning',
  INFO: 'info',
  EXPENSE_SUBMITTED: 'expense_submitted',
  EXPENSE_APPROVED: 'expense_approved',
  EXPENSE_REJECTED: 'expense_rejected',
  EXPENSE_RETURNED: 'expense_returned',
  CLARIFICATION_REQUESTED: 'clarification_requested',
  REIMBURSEMENT_COMPLETE: 'reimbursement_complete',
  COMMENT_ADDED: 'comment_added',
  BUDGET_WARNING: 'budget_warning',
  BUDGET_EXCEEDED: 'budget_exceeded',
};

/**
 * Status color mapping for UI display
 * @type {Object<string, string>}
 */
export const STATUS_COLORS = {
  [EXPENSE_STATUS.DRAFT]: '#757575',
  [EXPENSE_STATUS.SUBMITTED]: '#1976d2',
  [EXPENSE_STATUS.PENDING_MANAGER_APPROVAL]: '#ed6c02',
  [EXPENSE_STATUS.CLARIFICATION_REQUIRED]: '#ff9800',
  [EXPENSE_STATUS.REJECTED]: '#d32f2f',
  [EXPENSE_STATUS.APPROVED_BY_MANAGER]: '#2e7d32',
  [EXPENSE_STATUS.PENDING_FINANCE_REVIEW]: '#0288d1',
  [EXPENSE_STATUS.RETURNED_FOR_CORRECTION]: '#ff9800',
  [EXPENSE_STATUS.FINANCE_APPROVED]: '#2e7d32',
  [EXPENSE_STATUS.READY_FOR_REIMBURSEMENT]: '#4caf50',
  [EXPENSE_STATUS.REIMBURSED]: '#388e3c',
  [EXPENSE_STATUS.CANCELLED]: '#9e9e9e',
};

/**
 * Pagination defaults
 * @type {Object}
 */
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_ROWS_PER_PAGE: 10,
  ROWS_PER_PAGE_OPTIONS: [5, 10, 25, 50],
};

/**
 * Date format strings used with dayjs
 * @readonly
 * @enum {string}
 */
export const DATE_FORMATS = {
  DISPLAY: 'MMM D, YYYY',
  DISPLAY_WITH_TIME: 'MMM D, YYYY h:mm A',
  ISO: 'YYYY-MM-DD',
  INPUT: 'YYYY-MM-DD',
  MONTH_YEAR: 'MMM YYYY',
};