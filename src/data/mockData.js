/**
 * Mock/seed data for Enterprise Expense Tracker
 * All dates reference 2026-06-30 as the baseline date.
 */

import { EXPENSE_STATUS, DEFAULT_CATEGORIES, NOTIFICATION_TYPES } from '../constants.js';

/**
 * Pre-provisioned mock users with roles, departments, and cost centres
 * @type {Array<Object>}
 */
export const MOCK_USERS = [
  {
    id: 'usr-001',
    email: 'john.doe@company.com',
    firstName: 'John',
    lastName: 'Doe',
    role: 'Employee',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    managerId: 'usr-002',
    avatar: null,
    createdAt: '2025-01-15T09:00:00.000Z',
  },
  {
    id: 'usr-002',
    email: 'jane.smith@company.com',
    firstName: 'Jane',
    lastName: 'Smith',
    role: 'Manager',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    managerId: null,
    avatar: null,
    createdAt: '2024-11-01T09:00:00.000Z',
  },
  {
    id: 'usr-003',
    email: 'alice.wong@company.com',
    firstName: 'Alice',
    lastName: 'Wong',
    role: 'Finance',
    department: 'Finance',
    costCentre: 'CC-FIN-200',
    managerId: null,
    avatar: null,
    createdAt: '2024-10-15T09:00:00.000Z',
  },
  {
    id: 'usr-004',
    email: 'bob.admin@company.com',
    firstName: 'Bob',
    lastName: 'Martinez',
    role: 'Admin',
    department: 'IT',
    costCentre: 'CC-IT-300',
    managerId: null,
    avatar: null,
    createdAt: '2024-09-01T09:00:00.000Z',
  },
  {
    id: 'usr-005',
    email: 'carol.lee@company.com',
    firstName: 'Carol',
    lastName: 'Lee',
    role: 'Employee',
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    managerId: 'usr-006',
    avatar: null,
    createdAt: '2025-03-10T09:00:00.000Z',
  },
  {
    id: 'usr-006',
    email: 'david.chen@company.com',
    firstName: 'David',
    lastName: 'Chen',
    role: 'Manager',
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    managerId: null,
    avatar: null,
    createdAt: '2024-12-01T09:00:00.000Z',
  },
];

/**
 * Sample expense categories (extends DEFAULT_CATEGORIES with additional metadata)
 * @type {Array<Object>}
 */
export const MOCK_CATEGORIES = DEFAULT_CATEGORIES.map((cat) => ({
  ...cat,
  isActive: true,
  requiresReceipt: !['mileage', 'parking'].includes(cat.id),
  maxAmount: cat.id === 'travel' ? 5000 : cat.id === 'accommodation' ? 3000 : cat.id === 'meals' ? 200 : cat.id === 'equipment' ? 2000 : 1000,
}));

/**
 * Default policy rules governing expense submissions
 * @type {Array<Object>}
 */
export const MOCK_POLICY_RULES = [
  {
    id: 'policy-001',
    name: 'Receipt Required',
    description: 'Receipts are required for all expenses over $25.',
    type: 'receipt_threshold',
    threshold: 25,
    currency: 'USD',
    isActive: true,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'policy-002',
    name: 'Manager Approval Threshold',
    description: 'Expenses over $500 require manager approval.',
    type: 'approval_threshold',
    threshold: 500,
    currency: 'USD',
    isActive: true,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'policy-003',
    name: 'Finance Review Threshold',
    description: 'Expenses over $2000 require finance review after manager approval.',
    type: 'finance_review_threshold',
    threshold: 2000,
    currency: 'USD',
    isActive: true,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'policy-004',
    name: 'Daily Meal Limit',
    description: 'Maximum daily meal expense is $75 per person.',
    type: 'daily_limit',
    category: 'meals',
    threshold: 75,
    currency: 'USD',
    isActive: true,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'policy-005',
    name: 'Submission Deadline',
    description: 'Expenses must be submitted within 90 days of the transaction date.',
    type: 'submission_deadline',
    daysLimit: 90,
    isActive: true,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'policy-006',
    name: 'Mileage Rate',
    description: 'Mileage reimbursement rate is $0.67 per mile.',
    type: 'mileage_rate',
    ratePerMile: 0.67,
    currency: 'USD',
    isActive: true,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
];

/**
 * Default approval routing rules
 * @type {Array<Object>}
 */
export const MOCK_APPROVAL_ROUTES = [
  {
    id: 'route-001',
    name: 'Standard Approval',
    description: 'Standard approval flow: Employee -> Manager -> Finance (if over threshold).',
    conditions: {
      minAmount: 0,
      maxAmount: 2000,
    },
    steps: [
      { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews and approves' },
    ],
    isActive: true,
  },
  {
    id: 'route-002',
    name: 'High Value Approval',
    description: 'High value expenses require both manager and finance approval.',
    conditions: {
      minAmount: 2000,
      maxAmount: null,
    },
    steps: [
      { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews and approves' },
      { order: 2, approverRole: 'Finance', action: 'approve', description: 'Finance reviews and approves' },
    ],
    isActive: true,
  },
  {
    id: 'route-003',
    name: 'Travel Approval',
    description: 'All travel expenses require manager approval regardless of amount.',
    conditions: {
      category: 'travel',
      minAmount: 0,
      maxAmount: null,
    },
    steps: [
      { order: 1, approverRole: 'Manager', action: 'approve', description: 'Manager reviews travel expense' },
      { order: 2, approverRole: 'Finance', action: 'approve', description: 'Finance reviews travel expense' },
    ],
    isActive: true,
  },
  {
    id: 'route-004',
    name: 'Auto-Approve Low Value',
    description: 'Expenses under $25 with receipt are auto-approved.',
    conditions: {
      minAmount: 0,
      maxAmount: 25,
    },
    steps: [],
    autoApprove: true,
    isActive: true,
  },
];

/**
 * Sample expense claims in various statuses
 * @type {Array<Object>}
 */
export const MOCK_EXPENSES = [
  {
    id: 'exp-001',
    title: 'Flight to NYC for client meeting',
    description: 'Round-trip flight to New York City for Q2 client strategy meeting.',
    amount: 1250.00,
    currency: 'USD',
    category: 'Travel',
    status: EXPENSE_STATUS.REIMBURSED,
    submittedBy: 'usr-001',
    submittedAt: '2026-05-15T10:30:00.000Z',
    expenseDate: '2026-05-10',
    receiptUrl: 'receipt-flight-nyc.pdf',
    approvedBy: 'usr-002',
    approvedAt: '2026-05-16T14:00:00.000Z',
    financeReviewedBy: 'usr-003',
    financeReviewedAt: '2026-05-18T09:00:00.000Z',
    reimbursedAt: '2026-05-25T12:00:00.000Z',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: '',
    createdAt: '2026-05-15T10:30:00.000Z',
    updatedAt: '2026-05-25T12:00:00.000Z',
  },
  {
    id: 'exp-002',
    title: 'Hotel stay - NYC trip',
    description: 'Two nights at hotel for client meeting in New York City.',
    amount: 890.00,
    currency: 'USD',
    category: 'Accommodation',
    status: EXPENSE_STATUS.REIMBURSED,
    submittedBy: 'usr-001',
    submittedAt: '2026-05-15T10:45:00.000Z',
    expenseDate: '2026-05-10',
    receiptUrl: 'receipt-hotel-nyc.pdf',
    approvedBy: 'usr-002',
    approvedAt: '2026-05-16T14:05:00.000Z',
    financeReviewedBy: 'usr-003',
    financeReviewedAt: '2026-05-18T09:10:00.000Z',
    reimbursedAt: '2026-05-25T12:00:00.000Z',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: '',
    createdAt: '2026-05-15T10:45:00.000Z',
    updatedAt: '2026-05-25T12:00:00.000Z',
  },
  {
    id: 'exp-003',
    title: 'Team lunch with client',
    description: 'Lunch meeting with client stakeholders at downtown restaurant.',
    amount: 185.50,
    currency: 'USD',
    category: 'Meals & Entertainment',
    status: EXPENSE_STATUS.APPROVED_BY_MANAGER,
    submittedBy: 'usr-001',
    submittedAt: '2026-06-20T11:00:00.000Z',
    expenseDate: '2026-06-18',
    receiptUrl: 'receipt-lunch-client.jpg',
    approvedBy: 'usr-002',
    approvedAt: '2026-06-21T09:30:00.000Z',
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: '',
    createdAt: '2026-06-20T11:00:00.000Z',
    updatedAt: '2026-06-21T09:30:00.000Z',
  },
  {
    id: 'exp-004',
    title: 'Software subscription - Figma',
    description: 'Annual Figma professional license renewal.',
    amount: 144.00,
    currency: 'USD',
    category: 'Software & Subscriptions',
    status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    submittedBy: 'usr-001',
    submittedAt: '2026-06-28T08:00:00.000Z',
    expenseDate: '2026-06-25',
    receiptUrl: 'receipt-figma.pdf',
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: '',
    createdAt: '2026-06-28T08:00:00.000Z',
    updatedAt: '2026-06-28T08:00:00.000Z',
  },
  {
    id: 'exp-005',
    title: 'Uber rides - conference week',
    description: 'Multiple Uber rides during the tech conference week.',
    amount: 67.30,
    currency: 'USD',
    category: 'Transportation',
    status: EXPENSE_STATUS.SUBMITTED,
    submittedBy: 'usr-005',
    submittedAt: '2026-06-29T16:00:00.000Z',
    expenseDate: '2026-06-22',
    receiptUrl: 'receipt-uber-rides.pdf',
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    notes: '',
    createdAt: '2026-06-29T16:00:00.000Z',
    updatedAt: '2026-06-29T16:00:00.000Z',
  },
  {
    id: 'exp-006',
    title: 'Office supplies - Q2',
    description: 'Notebooks, pens, and desk organizer for Q2.',
    amount: 42.99,
    currency: 'USD',
    category: 'Office Supplies',
    status: EXPENSE_STATUS.DRAFT,
    submittedBy: 'usr-005',
    submittedAt: null,
    expenseDate: '2026-06-27',
    receiptUrl: null,
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    notes: 'Need to attach receipt before submitting.',
    createdAt: '2026-06-28T14:00:00.000Z',
    updatedAt: '2026-06-28T14:00:00.000Z',
  },
  {
    id: 'exp-007',
    title: 'Conference registration - React Summit',
    description: 'Registration fee for React Summit 2026.',
    amount: 799.00,
    currency: 'USD',
    category: 'Training & Education',
    status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    submittedBy: 'usr-001',
    submittedAt: '2026-06-10T09:00:00.000Z',
    expenseDate: '2026-06-05',
    receiptUrl: 'receipt-react-summit.pdf',
    approvedBy: 'usr-002',
    approvedAt: '2026-06-11T10:00:00.000Z',
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: '',
    createdAt: '2026-06-10T09:00:00.000Z',
    updatedAt: '2026-06-11T10:00:00.000Z',
  },
  {
    id: 'exp-008',
    title: 'Client dinner - Project kickoff',
    description: 'Dinner with client team for new project kickoff celebration.',
    amount: 320.75,
    currency: 'USD',
    category: 'Meals & Entertainment',
    status: EXPENSE_STATUS.CLARIFICATION_REQUIRED,
    submittedBy: 'usr-005',
    submittedAt: '2026-06-22T10:00:00.000Z',
    expenseDate: '2026-06-19',
    receiptUrl: 'receipt-dinner-kickoff.jpg',
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    notes: 'Manager requested list of attendees.',
    createdAt: '2026-06-22T10:00:00.000Z',
    updatedAt: '2026-06-23T11:00:00.000Z',
  },
  {
    id: 'exp-009',
    title: 'Laptop stand and keyboard',
    description: 'Ergonomic laptop stand and wireless keyboard for home office.',
    amount: 189.99,
    currency: 'USD',
    category: 'Equipment',
    status: EXPENSE_STATUS.REJECTED,
    submittedBy: 'usr-001',
    submittedAt: '2026-06-01T08:30:00.000Z',
    expenseDate: '2026-05-28',
    receiptUrl: 'receipt-equipment.pdf',
    approvedBy: 'usr-002',
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: 'Rejected: Equipment purchases must go through IT procurement.',
    rejectedBy: 'usr-002',
    rejectedAt: '2026-06-02T09:00:00.000Z',
    rejectionReason: 'Equipment purchases must go through IT procurement process. Please submit a procurement request instead.',
    createdAt: '2026-06-01T08:30:00.000Z',
    updatedAt: '2026-06-02T09:00:00.000Z',
  },
  {
    id: 'exp-010',
    title: 'Parking - downtown office',
    description: 'Monthly parking pass for downtown office location.',
    amount: 150.00,
    currency: 'USD',
    category: 'Parking & Tolls',
    status: EXPENSE_STATUS.FINANCE_APPROVED,
    submittedBy: 'usr-005',
    submittedAt: '2026-06-05T07:00:00.000Z',
    expenseDate: '2026-06-01',
    receiptUrl: 'receipt-parking-june.pdf',
    approvedBy: 'usr-006',
    approvedAt: '2026-06-06T08:00:00.000Z',
    financeReviewedBy: 'usr-003',
    financeReviewedAt: '2026-06-08T10:00:00.000Z',
    reimbursedAt: null,
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    notes: '',
    createdAt: '2026-06-05T07:00:00.000Z',
    updatedAt: '2026-06-08T10:00:00.000Z',
  },
  {
    id: 'exp-011',
    title: 'Mileage - client site visits',
    description: 'Mileage for three client site visits in June.',
    amount: 134.00,
    currency: 'USD',
    category: 'Mileage',
    status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
    submittedBy: 'usr-001',
    submittedAt: '2026-06-24T09:00:00.000Z',
    expenseDate: '2026-06-20',
    receiptUrl: null,
    approvedBy: 'usr-002',
    approvedAt: '2026-06-25T10:00:00.000Z',
    financeReviewedBy: 'usr-003',
    financeReviewedAt: '2026-06-26T11:00:00.000Z',
    reimbursedAt: null,
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: '200 miles at $0.67/mile.',
    mileage: 200,
    mileageRate: 0.67,
    createdAt: '2026-06-24T09:00:00.000Z',
    updatedAt: '2026-06-26T11:00:00.000Z',
  },
  {
    id: 'exp-012',
    title: 'Phone bill - June',
    description: 'Monthly business phone plan reimbursement.',
    amount: 85.00,
    currency: 'USD',
    category: 'Communication',
    status: EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
    submittedBy: 'usr-005',
    submittedAt: '2026-06-26T12:00:00.000Z',
    expenseDate: '2026-06-25',
    receiptUrl: 'receipt-phone-june.pdf',
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    notes: 'Returned: Please separate personal and business usage.',
    returnedBy: 'usr-006',
    returnedAt: '2026-06-27T09:00:00.000Z',
    returnReason: 'Please provide an itemized bill separating personal and business usage.',
    createdAt: '2026-06-26T12:00:00.000Z',
    updatedAt: '2026-06-27T09:00:00.000Z',
  },
  {
    id: 'exp-013',
    title: 'Medical checkup - annual',
    description: 'Annual health checkup at company-approved clinic.',
    amount: 250.00,
    currency: 'USD',
    category: 'Medical',
    status: EXPENSE_STATUS.CANCELLED,
    submittedBy: 'usr-001',
    submittedAt: '2026-06-12T08:00:00.000Z',
    expenseDate: '2026-06-10',
    receiptUrl: 'receipt-medical.pdf',
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: 'Cancelled by employee - covered by insurance instead.',
    cancelledBy: 'usr-001',
    cancelledAt: '2026-06-13T10:00:00.000Z',
    cancellationReason: 'Covered by insurance, no reimbursement needed.',
    createdAt: '2026-06-12T08:00:00.000Z',
    updatedAt: '2026-06-13T10:00:00.000Z',
  },
  {
    id: 'exp-014',
    title: 'International flight - London conference',
    description: 'Round-trip flight to London for annual industry conference.',
    amount: 3450.00,
    currency: 'USD',
    category: 'Travel',
    status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    submittedBy: 'usr-005',
    submittedAt: '2026-06-29T09:00:00.000Z',
    expenseDate: '2026-06-28',
    receiptUrl: 'receipt-flight-london.pdf',
    approvedBy: null,
    approvedAt: null,
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: null,
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    notes: 'High value - requires both manager and finance approval.',
    createdAt: '2026-06-29T09:00:00.000Z',
    updatedAt: '2026-06-29T09:00:00.000Z',
  },
  {
    id: 'exp-015',
    title: 'Taxi to airport',
    description: 'Taxi from office to airport for NYC trip.',
    amount: 18.50,
    currency: 'USD',
    category: 'Transportation',
    status: EXPENSE_STATUS.REIMBURSED,
    submittedBy: 'usr-001',
    submittedAt: '2026-05-15T10:50:00.000Z',
    expenseDate: '2026-05-10',
    receiptUrl: null,
    approvedBy: 'usr-002',
    approvedAt: '2026-05-16T14:10:00.000Z',
    financeReviewedBy: null,
    financeReviewedAt: null,
    reimbursedAt: '2026-05-25T12:00:00.000Z',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    notes: 'Auto-approved (under $25 threshold).',
    createdAt: '2026-05-15T10:50:00.000Z',
    updatedAt: '2026-05-25T12:00:00.000Z',
  },
];

/**
 * Sample audit log entries tracking actions on expenses
 * @type {Array<Object>}
 */
export const MOCK_AUDIT_LOG = [
  {
    id: 'audit-001',
    expenseId: 'exp-001',
    action: 'created',
    performedBy: 'usr-001',
    performedAt: '2026-05-15T10:30:00.000Z',
    details: 'Expense created: Flight to NYC for client meeting.',
    previousStatus: null,
    newStatus: EXPENSE_STATUS.DRAFT,
  },
  {
    id: 'audit-002',
    expenseId: 'exp-001',
    action: 'submitted',
    performedBy: 'usr-001',
    performedAt: '2026-05-15T10:30:00.000Z',
    details: 'Expense submitted for approval.',
    previousStatus: EXPENSE_STATUS.DRAFT,
    newStatus: EXPENSE_STATUS.SUBMITTED,
  },
  {
    id: 'audit-003',
    expenseId: 'exp-001',
    action: 'manager_approved',
    performedBy: 'usr-002',
    performedAt: '2026-05-16T14:00:00.000Z',
    details: 'Approved by manager Jane Smith.',
    previousStatus: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    newStatus: EXPENSE_STATUS.APPROVED_BY_MANAGER,
  },
  {
    id: 'audit-004',
    expenseId: 'exp-001',
    action: 'finance_approved',
    performedBy: 'usr-003',
    performedAt: '2026-05-18T09:00:00.000Z',
    details: 'Approved by finance reviewer Alice Wong.',
    previousStatus: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    newStatus: EXPENSE_STATUS.FINANCE_APPROVED,
  },
  {
    id: 'audit-005',
    expenseId: 'exp-001',
    action: 'reimbursed',
    performedBy: 'usr-003',
    performedAt: '2026-05-25T12:00:00.000Z',
    details: 'Reimbursement processed. Amount: $1,250.00.',
    previousStatus: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
    newStatus: EXPENSE_STATUS.REIMBURSED,
  },
  {
    id: 'audit-006',
    expenseId: 'exp-004',
    action: 'created',
    performedBy: 'usr-001',
    performedAt: '2026-06-28T08:00:00.000Z',
    details: 'Expense created: Software subscription - Figma.',
    previousStatus: null,
    newStatus: EXPENSE_STATUS.DRAFT,
  },
  {
    id: 'audit-007',
    expenseId: 'exp-004',
    action: 'submitted',
    performedBy: 'usr-001',
    performedAt: '2026-06-28T08:00:00.000Z',
    details: 'Expense submitted for approval.',
    previousStatus: EXPENSE_STATUS.DRAFT,
    newStatus: EXPENSE_STATUS.SUBMITTED,
  },
  {
    id: 'audit-008',
    expenseId: 'exp-009',
    action: 'created',
    performedBy: 'usr-001',
    performedAt: '2026-06-01T08:30:00.000Z',
    details: 'Expense created: Laptop stand and keyboard.',
    previousStatus: null,
    newStatus: EXPENSE_STATUS.DRAFT,
  },
  {
    id: 'audit-009',
    expenseId: 'exp-009',
    action: 'submitted',
    performedBy: 'usr-001',
    performedAt: '2026-06-01T08:30:00.000Z',
    details: 'Expense submitted for approval.',
    previousStatus: EXPENSE_STATUS.DRAFT,
    newStatus: EXPENSE_STATUS.SUBMITTED,
  },
  {
    id: 'audit-010',
    expenseId: 'exp-009',
    action: 'rejected',
    performedBy: 'usr-002',
    performedAt: '2026-06-02T09:00:00.000Z',
    details: 'Rejected by manager Jane Smith. Reason: Equipment purchases must go through IT procurement process.',
    previousStatus: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    newStatus: EXPENSE_STATUS.REJECTED,
  },
  {
    id: 'audit-011',
    expenseId: 'exp-008',
    action: 'clarification_requested',
    performedBy: 'usr-006',
    performedAt: '2026-06-23T11:00:00.000Z',
    details: 'Clarification requested by manager David Chen: Please provide list of attendees.',
    previousStatus: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    newStatus: EXPENSE_STATUS.CLARIFICATION_REQUIRED,
  },
  {
    id: 'audit-012',
    expenseId: 'exp-012',
    action: 'returned',
    performedBy: 'usr-006',
    performedAt: '2026-06-27T09:00:00.000Z',
    details: 'Returned for correction by manager David Chen: Please provide an itemized bill.',
    previousStatus: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    newStatus: EXPENSE_STATUS.RETURNED_FOR_CORRECTION,
  },
  {
    id: 'audit-013',
    expenseId: 'exp-013',
    action: 'cancelled',
    performedBy: 'usr-001',
    performedAt: '2026-06-13T10:00:00.000Z',
    details: 'Cancelled by employee John Doe. Reason: Covered by insurance.',
    previousStatus: EXPENSE_STATUS.SUBMITTED,
    newStatus: EXPENSE_STATUS.CANCELLED,
  },
  {
    id: 'audit-014',
    expenseId: 'exp-011',
    action: 'manager_approved',
    performedBy: 'usr-002',
    performedAt: '2026-06-25T10:00:00.000Z',
    details: 'Approved by manager Jane Smith.',
    previousStatus: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    newStatus: EXPENSE_STATUS.APPROVED_BY_MANAGER,
  },
  {
    id: 'audit-015',
    expenseId: 'exp-011',
    action: 'finance_approved',
    performedBy: 'usr-003',
    performedAt: '2026-06-26T11:00:00.000Z',
    details: 'Approved by finance reviewer Alice Wong. Marked ready for reimbursement.',
    previousStatus: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    newStatus: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT,
  },
  {
    id: 'audit-016',
    expenseId: 'exp-014',
    action: 'created',
    performedBy: 'usr-005',
    performedAt: '2026-06-29T09:00:00.000Z',
    details: 'Expense created: International flight - London conference.',
    previousStatus: null,
    newStatus: EXPENSE_STATUS.DRAFT,
  },
  {
    id: 'audit-017',
    expenseId: 'exp-014',
    action: 'submitted',
    performedBy: 'usr-005',
    performedAt: '2026-06-29T09:00:00.000Z',
    details: 'Expense submitted for approval. High value expense ($3,450.00) - requires manager and finance approval.',
    previousStatus: EXPENSE_STATUS.DRAFT,
    newStatus: EXPENSE_STATUS.SUBMITTED,
  },
  {
    id: 'audit-018',
    expenseId: 'exp-007',
    action: 'manager_approved',
    performedBy: 'usr-002',
    performedAt: '2026-06-11T10:00:00.000Z',
    details: 'Approved by manager Jane Smith. Forwarded to finance for review.',
    previousStatus: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
    newStatus: EXPENSE_STATUS.APPROVED_BY_MANAGER,
  },
  {
    id: 'audit-019',
    expenseId: 'exp-010',
    action: 'finance_approved',
    performedBy: 'usr-003',
    performedAt: '2026-06-08T10:00:00.000Z',
    details: 'Approved by finance reviewer Alice Wong.',
    previousStatus: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
    newStatus: EXPENSE_STATUS.FINANCE_APPROVED,
  },
];

/**
 * Sample comments on expenses
 * @type {Array<Object>}
 */
export const MOCK_COMMENTS = [
  {
    id: 'comment-001',
    expenseId: 'exp-001',
    userId: 'usr-002',
    text: 'Approved. Please ensure future travel bookings are made at least 2 weeks in advance for better rates.',
    createdAt: '2026-05-16T14:00:00.000Z',
  },
  {
    id: 'comment-002',
    expenseId: 'exp-008',
    userId: 'usr-006',
    text: 'Please provide the list of attendees and their affiliations for this dinner expense.',
    createdAt: '2026-06-23T11:00:00.000Z',
  },
  {
    id: 'comment-003',
    expenseId: 'exp-008',
    userId: 'usr-005',
    text: 'Attendees: Carol Lee, David Chen (internal), Sarah Johnson, Mike Brown (client - Acme Corp).',
    createdAt: '2026-06-24T09:00:00.000Z',
  },
  {
    id: 'comment-004',
    expenseId: 'exp-009',
    userId: 'usr-002',
    text: 'Equipment purchases need to go through the IT procurement process. Please submit a procurement request via the IT portal.',
    createdAt: '2026-06-02T09:00:00.000Z',
  },
  {
    id: 'comment-005',
    expenseId: 'exp-012',
    userId: 'usr-006',
    text: 'The receipt shows a combined personal and business phone plan. Please provide an itemized breakdown.',
    createdAt: '2026-06-27T09:00:00.000Z',
  },
  {
    id: 'comment-006',
    expenseId: 'exp-007',
    userId: 'usr-002',
    text: 'Great conference choice. Approved and forwarded to finance.',
    createdAt: '2026-06-11T10:00:00.000Z',
  },
  {
    id: 'comment-007',
    expenseId: 'exp-011',
    userId: 'usr-003',
    text: 'Mileage calculation verified. Ready for reimbursement.',
    createdAt: '2026-06-26T11:00:00.000Z',
  },
];

/**
 * Sample notifications
 * @type {Array<Object>}
 */
export const MOCK_NOTIFICATIONS = [
  {
    id: 'notif-001',
    userId: 'usr-001',
    type: NOTIFICATION_TYPES.EXPENSE_APPROVED,
    title: 'Expense Approved',
    message: 'Your expense "Flight to NYC for client meeting" has been approved by Jane Smith.',
    expenseId: 'exp-001',
    read: true,
    createdAt: '2026-05-16T14:00:00.000Z',
  },
  {
    id: 'notif-002',
    userId: 'usr-001',
    type: NOTIFICATION_TYPES.REIMBURSEMENT_COMPLETE,
    title: 'Reimbursement Processed',
    message: 'Your expense "Flight to NYC for client meeting" ($1,250.00) has been reimbursed.',
    expenseId: 'exp-001',
    read: true,
    createdAt: '2026-05-25T12:00:00.000Z',
  },
  {
    id: 'notif-003',
    userId: 'usr-001',
    type: NOTIFICATION_TYPES.EXPENSE_REJECTED,
    title: 'Expense Rejected',
    message: 'Your expense "Laptop stand and keyboard" has been rejected. Reason: Equipment purchases must go through IT procurement.',
    expenseId: 'exp-009',
    read: true,
    createdAt: '2026-06-02T09:00:00.000Z',
  },
  {
    id: 'notif-004',
    userId: 'usr-002',
    type: NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
    title: 'New Expense for Review',
    message: 'John Doe submitted "Software subscription - Figma" ($144.00) for your approval.',
    expenseId: 'exp-004',
    read: false,
    createdAt: '2026-06-28T08:00:00.000Z',
  },
  {
    id: 'notif-005',
    userId: 'usr-005',
    type: NOTIFICATION_TYPES.CLARIFICATION_REQUESTED,
    title: 'Clarification Required',
    message: 'David Chen requested clarification on your expense "Client dinner - Project kickoff".',
    expenseId: 'exp-008',
    read: false,
    createdAt: '2026-06-23T11:00:00.000Z',
  },
  {
    id: 'notif-006',
    userId: 'usr-005',
    type: NOTIFICATION_TYPES.EXPENSE_RETURNED,
    title: 'Expense Returned for Correction',
    message: 'Your expense "Phone bill - June" has been returned. Please provide an itemized bill.',
    expenseId: 'exp-012',
    read: false,
    createdAt: '2026-06-27T09:00:00.000Z',
  },
  {
    id: 'notif-007',
    userId: 'usr-003',
    type: NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
    title: 'Expense Pending Finance Review',
    message: 'Expense "Conference registration - React Summit" ($799.00) is pending your finance review.',
    expenseId: 'exp-007',
    read: false,
    createdAt: '2026-06-11T10:00:00.000Z',
  },
  {
    id: 'notif-008',
    userId: 'usr-006',
    type: NOTIFICATION_TYPES.EXPENSE_SUBMITTED,
    title: 'New Expense for Review',
    message: 'Carol Lee submitted "International flight - London conference" ($3,450.00) for your approval.',
    expenseId: 'exp-014',
    read: false,
    createdAt: '2026-06-29T09:00:00.000Z',
  },
  {
    id: 'notif-009',
    userId: 'usr-001',
    type: NOTIFICATION_TYPES.COMMENT_ADDED,
    title: 'New Comment',
    message: 'Jane Smith commented on your expense "Flight to NYC for client meeting".',
    expenseId: 'exp-001',
    read: true,
    createdAt: '2026-05-16T14:00:00.000Z',
  },
];

/**
 * Sample budget data for departments
 * @type {Array<Object>}
 */
export const MOCK_BUDGETS = [
  {
    id: 'budget-001',
    department: 'Engineering',
    costCentre: 'CC-ENG-100',
    period: '2026-Q2',
    startDate: '2026-04-01',
    endDate: '2026-06-30',
    totalBudget: 25000.00,
    spent: 18247.49,
    currency: 'USD',
    categories: {
      'Travel': { budget: 8000, spent: 5700.00 },
      'Accommodation': { budget: 5000, spent: 3560.00 },
      'Meals & Entertainment': { budget: 3000, spent: 1855.50 },
      'Software & Subscriptions': { budget: 3000, spent: 1440.00 },
      'Training & Education': { budget: 4000, spent: 3990.00 },
      'Equipment': { budget: 2000, spent: 1701.99 },
    },
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-06-30T00:00:00.000Z',
  },
  {
    id: 'budget-002',
    department: 'Marketing',
    costCentre: 'CC-MKT-400',
    period: '2026-Q2',
    startDate: '2026-04-01',
    endDate: '2026-06-30',
    totalBudget: 15000.00,
    spent: 9268.55,
    currency: 'USD',
    categories: {
      'Travel': { budget: 5000, spent: 3450.00 },
      'Transportation': { budget: 2000, spent: 567.30 },
      'Meals & Entertainment': { budget: 3000, spent: 2320.75 },
      'Office Supplies': { budget: 1000, spent: 442.99 },
      'Parking & Tolls': { budget: 2000, spent: 1500.00 },
      'Communication': { budget: 2000, spent: 987.51 },
    },
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-06-30T00:00:00.000Z',
  },
];

/**
 * Default application settings
 * @type {Object}
 */
export const MOCK_SETTINGS = {
  defaultCurrency: 'USD',
  fiscalYearStart: 'January',
  autoApproveThreshold: 25,
  requireReceiptAbove: 25,
  maxExpenseAge: 90,
  mileageRate: 0.67,
  notificationsEnabled: true,
  emailNotifications: false,
  darkMode: false,
  dateFormat: 'MMM D, YYYY',
  language: 'en',
};

/**
 * Helper to get a user by ID
 * @param {string} userId
 * @returns {Object|undefined}
 */
export const getUserById = (userId) => {
  return MOCK_USERS.find((user) => user.id === userId);
};

/**
 * Helper to get expenses by user ID
 * @param {string} userId
 * @returns {Array<Object>}
 */
export const getExpensesByUserId = (userId) => {
  return MOCK_EXPENSES.filter((expense) => expense.submittedBy === userId);
};

/**
 * Helper to get expenses by status
 * @param {string} status
 * @returns {Array<Object>}
 */
export const getExpensesByStatus = (status) => {
  return MOCK_EXPENSES.filter((expense) => expense.status === status);
};

/**
 * Helper to get audit log entries for an expense
 * @param {string} expenseId
 * @returns {Array<Object>}
 */
export const getAuditLogByExpenseId = (expenseId) => {
  return MOCK_AUDIT_LOG.filter((entry) => entry.expenseId === expenseId);
};

/**
 * Helper to get comments for an expense
 * @param {string} expenseId
 * @returns {Array<Object>}
 */
export const getCommentsByExpenseId = (expenseId) => {
  return MOCK_COMMENTS.filter((comment) => comment.expenseId === expenseId);
};

/**
 * Helper to get notifications for a user
 * @param {string} userId
 * @returns {Array<Object>}
 */
export const getNotificationsByUserId = (userId) => {
  return MOCK_NOTIFICATIONS.filter((notif) => notif.userId === userId);
};

/**
 * Helper to get unread notification count for a user
 * @param {string} userId
 * @returns {number}
 */
export const getUnreadNotificationCount = (userId) => {
  return MOCK_NOTIFICATIONS.filter((notif) => notif.userId === userId && !notif.read).length;
};

/**
 * Helper to get budget for a department
 * @param {string} department
 * @returns {Object|undefined}
 */
export const getBudgetByDepartment = (department) => {
  return MOCK_BUDGETS.find((budget) => budget.department === department);
};

/**
 * Helper to get expenses pending approval for a manager
 * @param {string} managerId
 * @returns {Array<Object>}
 */
export const getPendingApprovalsForManager = (managerId) => {
  const manager = getUserById(managerId);
  if (!manager || manager.role !== 'Manager') {
    return [];
  }
  return MOCK_EXPENSES.filter(
    (expense) =>
      expense.department === manager.department &&
      (expense.status === EXPENSE_STATUS.SUBMITTED ||
        expense.status === EXPENSE_STATUS.PENDING_MANAGER_APPROVAL)
  );
};

/**
 * Helper to get expenses pending finance review
 * @returns {Array<Object>}
 */
export const getPendingFinanceReview = () => {
  return MOCK_EXPENSES.filter(
    (expense) => expense.status === EXPENSE_STATUS.PENDING_FINANCE_REVIEW
  );
};