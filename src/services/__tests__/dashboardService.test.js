import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getMetrics,
  getUserMetrics,
  refreshCache,
  invalidateCache,
  getDistinctDepartments,
  getDistinctCostCentres,
  getDistinctCategories,
  getLastRefreshTime,
  getDepartmentMetrics,
  getApprovalSummary,
  getFinanceQueueMetrics,
  getBudgetUtilization,
  getClaimTrends,
} from '../dashboardService.js';
import { EXPENSE_STATUS, REFERENCE_DATE } from '../../constants.js';

// ---------------------------------------------------------------------------
// Mock storageService
// ---------------------------------------------------------------------------

let mockExpenses = [];
let mockCurrentUser = null;
let mockUsers = [];
let mockNotifications = [];
let mockBudgets = [];
let mockAuditLog = [];

vi.mock('../storageService.js', () => ({
  getExpenses: vi.fn(() => mockExpenses),
  setExpenses: vi.fn((expenses) => {
    mockExpenses = expenses;
    return true;
  }),
  getCurrentUser: vi.fn(() => mockCurrentUser),
  getUsers: vi.fn(() => mockUsers),
  getNotifications: vi.fn(() => mockNotifications),
  setNotifications: vi.fn((notifs) => {
    mockNotifications = notifs;
    return true;
  }),
  getAuditLog: vi.fn(() => mockAuditLog),
  setAuditLog: vi.fn(() => true),
  getCategories: vi.fn(() => []),
  setCategories: vi.fn(() => true),
  getAttachments: vi.fn(() => []),
  setAttachments: vi.fn(() => true),
  getBudgets: vi.fn(() => mockBudgets),
  setBudgets: vi.fn(() => true),
  getItem: vi.fn((key, defaultValue) => {
    if (key === 'eet_policy_rules') return [];
    if (key === 'eet_approval_routing') return [];
    if (key === 'eet_routing_exceptions') return [];
    return defaultValue;
  }),
  setItem: vi.fn(() => true),
}));

// ---------------------------------------------------------------------------
// Mock accessControlService
// ---------------------------------------------------------------------------

vi.mock('../accessControlService.js', () => ({
  hasPermission: vi.fn((role, resource, action) => {
    if (role === 'Admin') return true;
    if (role === 'Employee') {
      if (resource === 'expenses') {
        return ['view', 'create', 'edit', 'submit', 'cancel'].includes(action);
      }
      return false;
    }
    if (role === 'Manager') {
      if (resource === 'expenses') {
        return ['view', 'create', 'edit', 'submit', 'cancel', 'approve', 'reject'].includes(action);
      }
      return false;
    }
    if (role === 'Finance') {
      if (resource === 'expenses') {
        return ['view', 'approve', 'reject', 'reimburse'].includes(action);
      }
      return false;
    }
    return false;
  }),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const makeUser = (overrides = {}) => ({
  id: 'usr-001',
  email: 'john.doe@company.com',
  firstName: 'John',
  lastName: 'Doe',
  role: 'Employee',
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  managerId: 'usr-002',
  ...overrides,
});

const makeManager = (overrides = {}) => ({
  id: 'usr-002',
  email: 'jane.smith@company.com',
  firstName: 'Jane',
  lastName: 'Smith',
  role: 'Manager',
  department: 'Engineering',
  costCentre: 'CC-ENG-100',
  managerId: null,
  ...overrides,
});

const makeFinanceUser = (overrides = {}) => ({
  id: 'usr-003',
  email: 'alice.wong@company.com',
  firstName: 'Alice',
  lastName: 'Wong',
  role: 'Finance',
  department: 'Finance',
  costCentre: 'CC-FIN-200',
  managerId: null,
  ...overrides,
});

const makeAdmin = (overrides = {}) => ({
  id: 'usr-004',
  email: 'bob.admin@company.com',
  firstName: 'Bob',
  lastName: 'Martinez',
  role: 'Admin',
  department: 'IT',
  costCentre: 'CC-IT-300',
  managerId: null,
  ...overrides,
});

const makeClaim = (overrides = {}) => ({
  id: 'exp-test-001',
  title: 'Test Expense',
  description: 'A test expense claim.',
  amount: 100.0,
  currency: 'USD',
  category: 'Travel',
  status: EXPENSE_STATUS.SUBMITTED,
  submittedBy: 'usr-001',
  submittedAt: '2026-06-28T08:00:00.000Z',
  expenseDate: '2026-06-25',
  receiptUrl: 'receipt.pdf',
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
  ...overrides,
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('dashboardService', () => {
  beforeEach(() => {
    mockExpenses = [];
    mockCurrentUser = makeUser();
    mockUsers = [makeUser(), makeManager(), makeFinanceUser(), makeAdmin()];
    mockNotifications = [];
    mockBudgets = [];
    mockAuditLog = [];
    invalidateCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // getMetrics
  // =========================================================================

  describe('getMetrics', () => {
    it('returns zero metrics when no claims exist', () => {
      mockExpenses = [];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(0);
      expect(metrics.totalAmount).toBe(0);
      expect(metrics.pendingApprovals).toBe(0);
      expect(metrics.overdueClaims).toBe(0);
      expect(metrics.policyExceptions).toBe(0);
      expect(metrics.financeQueueVolume).toBe(0);
      expect(metrics.reimbursedCount).toBe(0);
      expect(metrics.rejectedCount).toBe(0);
      expect(metrics.draftCount).toBe(0);
      expect(metrics.approvedCount).toBe(0);
      expect(metrics.averageAmount).toBe(0);
      expect(metrics.recentClaims).toBe(0);
    });

    it('computes correct total claims and total amount', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100, status: EXPENSE_STATUS.DRAFT }),
        makeClaim({ id: 'exp-2', amount: 250.50, status: EXPENSE_STATUS.SUBMITTED }),
        makeClaim({ id: 'exp-3', amount: 500, status: EXPENSE_STATUS.REIMBURSED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(3);
      expect(metrics.totalAmount).toBe(850.50);
    });

    it('computes correct pending approvals count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.SUBMITTED }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW }),
        makeClaim({ id: 'exp-4', status: EXPENSE_STATUS.DRAFT }),
        makeClaim({ id: 'exp-5', status: EXPENSE_STATUS.REIMBURSED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.pendingApprovals).toBe(3);
      expect(metrics.pendingManagerApproval).toBe(2);
      expect(metrics.pendingFinanceReview).toBe(1);
    });

    it('computes correct overdue claims count (pending > 5 days)', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-overdue',
          status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
          submittedAt: '2026-06-20T08:00:00.000Z',
        }),
        makeClaim({
          id: 'exp-not-overdue',
          status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
          submittedAt: '2026-06-28T08:00:00.000Z',
        }),
        makeClaim({
          id: 'exp-overdue-finance',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          submittedAt: '2026-06-22T08:00:00.000Z',
        }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.overdueClaims).toBe(2);
    });

    it('does not count non-pending claims as overdue', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-draft-old',
          status: EXPENSE_STATUS.DRAFT,
          submittedAt: '2026-06-10T08:00:00.000Z',
          createdAt: '2026-06-10T08:00:00.000Z',
        }),
        makeClaim({
          id: 'exp-reimbursed-old',
          status: EXPENSE_STATUS.REIMBURSED,
          submittedAt: '2026-06-10T08:00:00.000Z',
        }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.overdueClaims).toBe(0);
    });

    it('computes correct policy exception count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', exception_flag: true }),
        makeClaim({ id: 'exp-2', exceptionFlag: true }),
        makeClaim({ id: 'exp-3', policyException: true }),
        makeClaim({ id: 'exp-4' }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.policyExceptions).toBe(3);
    });

    it('computes correct finance queue volume', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.financeQueueVolume).toBe(2);
    });

    it('computes correct claims by category', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', category: 'Travel', amount: 100 }),
        makeClaim({ id: 'exp-2', category: 'Travel', amount: 200 }),
        makeClaim({ id: 'exp-3', category: 'Meals & Entertainment', amount: 50 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.byCategory['Travel']).toBeDefined();
      expect(metrics.byCategory['Travel'].count).toBe(2);
      expect(metrics.byCategory['Travel'].amount).toBe(300);
      expect(metrics.byCategory['Meals & Entertainment']).toBeDefined();
      expect(metrics.byCategory['Meals & Entertainment'].count).toBe(1);
      expect(metrics.byCategory['Meals & Entertainment'].amount).toBe(50);
    });

    it('computes correct claims by status', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.DRAFT, amount: 100 }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.DRAFT, amount: 200 }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED, amount: 300 }),
        makeClaim({ id: 'exp-4', status: EXPENSE_STATUS.REIMBURSED, amount: 400 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.byStatus[EXPENSE_STATUS.DRAFT]).toBeDefined();
      expect(metrics.byStatus[EXPENSE_STATUS.DRAFT].count).toBe(2);
      expect(metrics.byStatus[EXPENSE_STATUS.DRAFT].amount).toBe(300);
      expect(metrics.byStatus[EXPENSE_STATUS.SUBMITTED].count).toBe(1);
      expect(metrics.byStatus[EXPENSE_STATUS.REIMBURSED].count).toBe(1);
    });

    it('computes correct claims by department', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', amount: 100 }),
        makeClaim({ id: 'exp-2', department: 'Engineering', amount: 200 }),
        makeClaim({ id: 'exp-3', department: 'Marketing', amount: 300 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.byDepartment['Engineering']).toBeDefined();
      expect(metrics.byDepartment['Engineering'].count).toBe(2);
      expect(metrics.byDepartment['Engineering'].amount).toBe(300);
      expect(metrics.byDepartment['Marketing']).toBeDefined();
      expect(metrics.byDepartment['Marketing'].count).toBe(1);
      expect(metrics.byDepartment['Marketing'].amount).toBe(300);
    });

    it('computes correct reimbursed totals', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.REIMBURSED, amount: 500 }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.REIMBURSED, amount: 300 }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED, amount: 200 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalReimbursed).toBe(800);
      expect(metrics.reimbursedCount).toBe(2);
    });

    it('computes correct rejected count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.REJECTED }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.REJECTED }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.rejectedCount).toBe(2);
    });

    it('computes correct draft count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.DRAFT }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.DRAFT }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.DRAFT }),
        makeClaim({ id: 'exp-4', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.draftCount).toBe(3);
    });

    it('computes correct approved count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.APPROVED_BY_MANAGER }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.FINANCE_APPROVED }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.READY_FOR_REIMBURSEMENT }),
        makeClaim({ id: 'exp-4', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.approvedCount).toBe(3);
    });

    it('computes correct clarification count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.CLARIFICATION_REQUIRED }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.CLARIFICATION_REQUIRED }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.clarificationCount).toBe(2);
    });

    it('computes correct returned count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.RETURNED_FOR_CORRECTION }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.returnedCount).toBe(1);
    });

    it('computes correct cancelled count', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.CANCELLED }),
        makeClaim({ id: 'exp-2', status: EXPENSE_STATUS.CANCELLED }),
        makeClaim({ id: 'exp-3', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.cancelledCount).toBe(2);
    });

    it('computes correct average amount', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
        makeClaim({ id: 'exp-2', amount: 200 }),
        makeClaim({ id: 'exp-3', amount: 300 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.averageAmount).toBe(200);
    });

    it('computes correct recent claims count (last 7 days from reference date)', () => {
      // REFERENCE_DATE is 2026-06-30
      mockExpenses = [
        makeClaim({ id: 'exp-recent-1', createdAt: '2026-06-28T08:00:00.000Z' }),
        makeClaim({ id: 'exp-recent-2', createdAt: '2026-06-25T08:00:00.000Z' }),
        makeClaim({ id: 'exp-old', createdAt: '2026-06-10T08:00:00.000Z' }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.recentClaims).toBe(2);
    });

    it('includes lastRefresh timestamp', () => {
      mockExpenses = [];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.lastRefresh).toBeDefined();
      expect(typeof metrics.lastRefresh).toBe('string');
    });

    // -----------------------------------------------------------------------
    // Filter application
    // -----------------------------------------------------------------------

    it('filters by department', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', amount: 100 }),
        makeClaim({ id: 'exp-2', department: 'Marketing', amount: 200 }),
        makeClaim({ id: 'exp-3', department: 'Engineering', amount: 300 }),
      ];

      const metrics = getMetrics({ department: 'Engineering', skipCache: true });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(400);
    });

    it('filters by category', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', category: 'Travel', amount: 100 }),
        makeClaim({ id: 'exp-2', category: 'Meals & Entertainment', amount: 200 }),
        makeClaim({ id: 'exp-3', category: 'Travel', amount: 300 }),
      ];

      const metrics = getMetrics({ category: 'Travel', skipCache: true });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(400);
    });

    it('filters by cost centre', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', costCentre: 'CC-ENG-100', amount: 100 }),
        makeClaim({ id: 'exp-2', costCentre: 'CC-MKT-400', amount: 200 }),
        makeClaim({ id: 'exp-3', costCentre: 'CC-ENG-100', amount: 300 }),
      ];

      const metrics = getMetrics({ costCentre: 'CC-ENG-100', skipCache: true });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(400);
    });

    it('filters by date range (startDate and endDate)', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-01', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-15', amount: 200 }),
        makeClaim({ id: 'exp-3', expenseDate: '2026-06-25', amount: 300 }),
      ];

      const metrics = getMetrics({
        startDate: '2026-06-10',
        endDate: '2026-06-20',
        skipCache: true,
      });

      expect(metrics.totalClaims).toBe(1);
      expect(metrics.totalAmount).toBe(200);
    });

    it('filters by startDate only', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-01', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-15', amount: 200 }),
        makeClaim({ id: 'exp-3', expenseDate: '2026-06-25', amount: 300 }),
      ];

      const metrics = getMetrics({
        startDate: '2026-06-15',
        skipCache: true,
      });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(500);
    });

    it('filters by endDate only', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-01', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-15', amount: 200 }),
        makeClaim({ id: 'exp-3', expenseDate: '2026-06-25', amount: 300 }),
      ];

      const metrics = getMetrics({
        endDate: '2026-06-15',
        skipCache: true,
      });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(300);
    });

    it('filters by submittedBy', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', submittedBy: 'usr-001', amount: 100 }),
        makeClaim({ id: 'exp-2', submittedBy: 'usr-005', amount: 200 }),
        makeClaim({ id: 'exp-3', submittedBy: 'usr-001', amount: 300 }),
      ];

      const metrics = getMetrics({ submittedBy: 'usr-001', skipCache: true });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(400);
    });

    it('applies multiple filters simultaneously', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', category: 'Travel', amount: 100 }),
        makeClaim({ id: 'exp-2', department: 'Engineering', category: 'Meals & Entertainment', amount: 200 }),
        makeClaim({ id: 'exp-3', department: 'Marketing', category: 'Travel', amount: 300 }),
        makeClaim({ id: 'exp-4', department: 'Engineering', category: 'Travel', amount: 400 }),
      ];

      const metrics = getMetrics({
        department: 'Engineering',
        category: 'Travel',
        skipCache: true,
      });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(500);
    });

    // -----------------------------------------------------------------------
    // Caching
    // -----------------------------------------------------------------------

    it('returns cached metrics on subsequent calls with same filters', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
      ];

      const metrics1 = getMetrics();
      const metrics2 = getMetrics();

      expect(metrics1).toBe(metrics2);
    });

    it('recomputes metrics when skipCache is true', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
      ];

      const metrics1 = getMetrics();

      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
        makeClaim({ id: 'exp-2', amount: 200 }),
      ];

      const metrics2 = getMetrics({ skipCache: true });

      expect(metrics2.totalClaims).toBe(2);
      expect(metrics2.totalAmount).toBe(300);
    });

    it('recomputes metrics when filters change', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', amount: 100 }),
        makeClaim({ id: 'exp-2', department: 'Marketing', amount: 200 }),
      ];

      const metrics1 = getMetrics({ department: 'Engineering' });
      expect(metrics1.totalClaims).toBe(1);

      const metrics2 = getMetrics({ department: 'Marketing' });
      expect(metrics2.totalClaims).toBe(1);
      expect(metrics2.totalAmount).toBe(200);
    });
  });

  // =========================================================================
  // getUserMetrics
  // =========================================================================

  describe('getUserMetrics', () => {
    it('returns metrics for a specific user', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', submittedBy: 'usr-001', amount: 100 }),
        makeClaim({ id: 'exp-2', submittedBy: 'usr-005', amount: 200 }),
        makeClaim({ id: 'exp-3', submittedBy: 'usr-001', amount: 300 }),
      ];

      const metrics = getUserMetrics('usr-001');

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(400);
    });

    it('returns zero metrics when user has no claims', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', submittedBy: 'usr-005', amount: 200 }),
      ];

      const metrics = getUserMetrics('usr-001');

      expect(metrics.totalClaims).toBe(0);
      expect(metrics.totalAmount).toBe(0);
    });

    it('applies additional filters along with user filter', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', submittedBy: 'usr-001', category: 'Travel', amount: 100 }),
        makeClaim({ id: 'exp-2', submittedBy: 'usr-001', category: 'Meals & Entertainment', amount: 200 }),
      ];

      const metrics = getUserMetrics('usr-001', { category: 'Travel' });

      expect(metrics.totalClaims).toBe(1);
      expect(metrics.totalAmount).toBe(100);
    });
  });

  // =========================================================================
  // refreshCache
  // =========================================================================

  describe('refreshCache', () => {
    it('forces recomputation of metrics', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
      ];

      getMetrics();

      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
        makeClaim({ id: 'exp-2', amount: 200 }),
      ];

      const metrics = refreshCache();

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(300);
    });

    it('accepts optional filters', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', amount: 100 }),
        makeClaim({ id: 'exp-2', department: 'Marketing', amount: 200 }),
      ];

      const metrics = refreshCache({ department: 'Engineering' });

      expect(metrics.totalClaims).toBe(1);
      expect(metrics.totalAmount).toBe(100);
    });
  });

  // =========================================================================
  // invalidateCache
  // =========================================================================

  describe('invalidateCache', () => {
    it('clears the cache so next getMetrics recomputes', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
      ];

      const metrics1 = getMetrics();

      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 100 }),
        makeClaim({ id: 'exp-2', amount: 500 }),
      ];

      invalidateCache();

      const metrics2 = getMetrics();

      expect(metrics2.totalClaims).toBe(2);
      expect(metrics2.totalAmount).toBe(600);
    });
  });

  // =========================================================================
  // getDistinctDepartments
  // =========================================================================

  describe('getDistinctDepartments', () => {
    it('returns distinct departments from claims', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering' }),
        makeClaim({ id: 'exp-2', department: 'Marketing' }),
        makeClaim({ id: 'exp-3', department: 'Engineering' }),
        makeClaim({ id: 'exp-4', department: 'Finance' }),
      ];

      const departments = getDistinctDepartments();

      expect(departments).toHaveLength(3);
      expect(departments).toContain('Engineering');
      expect(departments).toContain('Marketing');
      expect(departments).toContain('Finance');
    });

    it('returns sorted departments', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Marketing' }),
        makeClaim({ id: 'exp-2', department: 'Engineering' }),
        makeClaim({ id: 'exp-3', department: 'Finance' }),
      ];

      const departments = getDistinctDepartments();

      expect(departments).toEqual(['Engineering', 'Finance', 'Marketing']);
    });

    it('returns empty array when no claims exist', () => {
      mockExpenses = [];

      const departments = getDistinctDepartments();

      expect(departments).toEqual([]);
    });

    it('excludes claims with no department', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering' }),
        makeClaim({ id: 'exp-2', department: '' }),
        makeClaim({ id: 'exp-3', department: null }),
      ];

      const departments = getDistinctDepartments();

      expect(departments).toHaveLength(1);
      expect(departments).toContain('Engineering');
    });
  });

  // =========================================================================
  // getDistinctCostCentres
  // =========================================================================

  describe('getDistinctCostCentres', () => {
    it('returns distinct cost centres from claims', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', costCentre: 'CC-ENG-100' }),
        makeClaim({ id: 'exp-2', costCentre: 'CC-MKT-400' }),
        makeClaim({ id: 'exp-3', costCentre: 'CC-ENG-100' }),
      ];

      const costCentres = getDistinctCostCentres();

      expect(costCentres).toHaveLength(2);
      expect(costCentres).toContain('CC-ENG-100');
      expect(costCentres).toContain('CC-MKT-400');
    });

    it('returns sorted cost centres', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', costCentre: 'CC-MKT-400' }),
        makeClaim({ id: 'exp-2', costCentre: 'CC-ENG-100' }),
      ];

      const costCentres = getDistinctCostCentres();

      expect(costCentres).toEqual(['CC-ENG-100', 'CC-MKT-400']);
    });

    it('returns empty array when no claims exist', () => {
      mockExpenses = [];

      const costCentres = getDistinctCostCentres();

      expect(costCentres).toEqual([]);
    });
  });

  // =========================================================================
  // getDistinctCategories
  // =========================================================================

  describe('getDistinctCategories', () => {
    it('returns distinct categories from claims', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', category: 'Travel' }),
        makeClaim({ id: 'exp-2', category: 'Meals & Entertainment' }),
        makeClaim({ id: 'exp-3', category: 'Travel' }),
        makeClaim({ id: 'exp-4', category: 'Software & Subscriptions' }),
      ];

      const categories = getDistinctCategories();

      expect(categories).toHaveLength(3);
      expect(categories).toContain('Travel');
      expect(categories).toContain('Meals & Entertainment');
      expect(categories).toContain('Software & Subscriptions');
    });

    it('returns sorted categories', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', category: 'Travel' }),
        makeClaim({ id: 'exp-2', category: 'Accommodation' }),
        makeClaim({ id: 'exp-3', category: 'Meals & Entertainment' }),
      ];

      const categories = getDistinctCategories();

      expect(categories).toEqual(['Accommodation', 'Meals & Entertainment', 'Travel']);
    });

    it('returns empty array when no claims exist', () => {
      mockExpenses = [];

      const categories = getDistinctCategories();

      expect(categories).toEqual([]);
    });
  });

  // =========================================================================
  // getLastRefreshTime
  // =========================================================================

  describe('getLastRefreshTime', () => {
    it('returns null when no metrics have been computed', () => {
      invalidateCache();

      const lastRefresh = getLastRefreshTime();

      expect(lastRefresh).toBeNull();
    });

    it('returns a timestamp after metrics are computed', () => {
      mockExpenses = [makeClaim({ id: 'exp-1' })];

      getMetrics({ skipCache: true });

      const lastRefresh = getLastRefreshTime();

      expect(lastRefresh).toBeDefined();
      expect(typeof lastRefresh).toBe('string');
    });
  });

  // =========================================================================
  // getDepartmentMetrics
  // =========================================================================

  describe('getDepartmentMetrics', () => {
    it('returns metrics for a specific department', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', amount: 100 }),
        makeClaim({ id: 'exp-2', department: 'Marketing', amount: 200 }),
        makeClaim({ id: 'exp-3', department: 'Engineering', amount: 300 }),
      ];

      const metrics = getDepartmentMetrics('Engineering');

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(400);
    });

    it('returns zero metrics for department with no claims', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: 'Engineering', amount: 100 }),
      ];

      const metrics = getDepartmentMetrics('HR');

      expect(metrics.totalClaims).toBe(0);
      expect(metrics.totalAmount).toBe(0);
    });
  });

  // =========================================================================
  // getBudgetUtilization
  // =========================================================================

  describe('getBudgetUtilization', () => {
    it('returns budget utilization for departments', () => {
      mockBudgets = [
        {
          id: 'budget-001',
          department: 'Engineering',
          costCentre: 'CC-ENG-100',
          period: '2026-Q2',
          totalBudget: 25000,
          spent: 18000,
          currency: 'USD',
          categories: {
            'Travel': { budget: 8000, spent: 5000 },
            'Accommodation': { budget: 5000, spent: 3000 },
          },
        },
      ];

      const utilization = getBudgetUtilization();

      expect(utilization).toHaveLength(1);
      expect(utilization[0].department).toBe('Engineering');
      expect(utilization[0].totalBudget).toBe(25000);
      expect(utilization[0].spent).toBe(18000);
      expect(utilization[0].remaining).toBe(7000);
      expect(utilization[0].percentUsed).toBe(72);
      expect(utilization[0].categoryUtilization['Travel']).toBeDefined();
      expect(utilization[0].categoryUtilization['Travel'].budget).toBe(8000);
      expect(utilization[0].categoryUtilization['Travel'].spent).toBe(5000);
      expect(utilization[0].categoryUtilization['Travel'].remaining).toBe(3000);
    });

    it('returns empty array when no budgets exist', () => {
      mockBudgets = [];

      const utilization = getBudgetUtilization();

      expect(utilization).toEqual([]);
    });

    it('handles zero budget correctly', () => {
      mockBudgets = [
        {
          id: 'budget-001',
          department: 'Engineering',
          costCentre: 'CC-ENG-100',
          period: '2026-Q2',
          totalBudget: 0,
          spent: 0,
          currency: 'USD',
          categories: {},
        },
      ];

      const utilization = getBudgetUtilization();

      expect(utilization[0].percentUsed).toBe(0);
    });
  });

  // =========================================================================
  // getClaimTrends
  // =========================================================================

  describe('getClaimTrends', () => {
    it('returns trend data grouped by day', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-25', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-25', amount: 200 }),
        makeClaim({ id: 'exp-3', expenseDate: '2026-06-26', amount: 300 }),
      ];

      const trends = getClaimTrends({
        startDate: '2026-06-20',
        endDate: '2026-06-30',
        groupBy: 'day',
      });

      expect(trends.length).toBeGreaterThanOrEqual(2);

      const june25 = trends.find((t) => t.date === '2026-06-25');
      expect(june25).toBeDefined();
      expect(june25.count).toBe(2);
      expect(june25.amount).toBe(300);

      const june26 = trends.find((t) => t.date === '2026-06-26');
      expect(june26).toBeDefined();
      expect(june26.count).toBe(1);
      expect(june26.amount).toBe(300);
    });

    it('returns trend data grouped by month', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-10', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-20', amount: 200 }),
      ];

      const trends = getClaimTrends({
        startDate: '2026-06-01',
        endDate: '2026-06-30',
        groupBy: 'month',
      });

      expect(trends).toHaveLength(1);
      expect(trends[0].date).toBe('2026-06');
      expect(trends[0].count).toBe(2);
      expect(trends[0].amount).toBe(300);
    });

    it('returns empty array when no claims match date range', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-01-01', amount: 100 }),
      ];

      const trends = getClaimTrends({
        startDate: '2026-06-01',
        endDate: '2026-06-30',
      });

      expect(trends).toHaveLength(0);
    });

    it('filters by department', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-25', department: 'Engineering', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-25', department: 'Marketing', amount: 200 }),
      ];

      const trends = getClaimTrends({
        startDate: '2026-06-20',
        endDate: '2026-06-30',
        department: 'Engineering',
      });

      expect(trends).toHaveLength(1);
      expect(trends[0].count).toBe(1);
      expect(trends[0].amount).toBe(100);
    });

    it('returns sorted trend data', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', expenseDate: '2026-06-28', amount: 100 }),
        makeClaim({ id: 'exp-2', expenseDate: '2026-06-25', amount: 200 }),
        makeClaim({ id: 'exp-3', expenseDate: '2026-06-26', amount: 300 }),
      ];

      const trends = getClaimTrends({
        startDate: '2026-06-20',
        endDate: '2026-06-30',
      });

      for (let i = 1; i < trends.length; i++) {
        expect(trends[i].date >= trends[i - 1].date).toBe(true);
      }
    });
  });

  // =========================================================================
  // getApprovalSummary
  // =========================================================================

  describe('getApprovalSummary', () => {
    it('returns summary for a manager', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-1',
          status: EXPENSE_STATUS.SUBMITTED,
          department: 'Engineering',
          amount: 100,
          submittedAt: '2026-06-28T08:00:00.000Z',
        }),
        makeClaim({
          id: 'exp-2',
          status: EXPENSE_STATUS.PENDING_MANAGER_APPROVAL,
          department: 'Engineering',
          amount: 200,
          submittedAt: '2026-06-28T08:00:00.000Z',
        }),
      ];

      const summary = getApprovalSummary('usr-002');

      expect(summary.totalPending).toBe(2);
      expect(summary.totalAmount).toBe(300);
    });

    it('returns zero summary when no pending approvals', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.DRAFT }),
      ];

      const summary = getApprovalSummary('usr-002');

      expect(summary.totalPending).toBe(0);
      expect(summary.totalAmount).toBe(0);
    });

    it('groups pending approvals by department', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-1',
          status: EXPENSE_STATUS.SUBMITTED,
          department: 'Engineering',
          amount: 100,
        }),
        makeClaim({
          id: 'exp-2',
          status: EXPENSE_STATUS.SUBMITTED,
          department: 'Engineering',
          amount: 200,
        }),
      ];

      const summary = getApprovalSummary('usr-002');

      expect(summary.byDepartment['Engineering']).toBeDefined();
      expect(summary.byDepartment['Engineering'].count).toBe(2);
    });

    it('groups pending approvals by category', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-1',
          status: EXPENSE_STATUS.SUBMITTED,
          department: 'Engineering',
          category: 'Travel',
          amount: 100,
        }),
        makeClaim({
          id: 'exp-2',
          status: EXPENSE_STATUS.SUBMITTED,
          department: 'Engineering',
          category: 'Meals & Entertainment',
          amount: 200,
        }),
      ];

      const summary = getApprovalSummary('usr-002');

      expect(summary.byCategory['Travel']).toBeDefined();
      expect(summary.byCategory['Travel'].count).toBe(1);
      expect(summary.byCategory['Meals & Entertainment']).toBeDefined();
      expect(summary.byCategory['Meals & Entertainment'].count).toBe(1);
    });
  });

  // =========================================================================
  // getFinanceQueueMetrics
  // =========================================================================

  describe('getFinanceQueueMetrics', () => {
    it('returns metrics for the finance queue', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-1',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          amount: 500,
          department: 'Engineering',
          submittedAt: '2026-06-28T08:00:00.000Z',
        }),
        makeClaim({
          id: 'exp-2',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          amount: 1000,
          department: 'Marketing',
          submittedAt: '2026-06-28T08:00:00.000Z',
        }),
      ];

      const metrics = getFinanceQueueMetrics();

      expect(metrics.totalPending).toBe(2);
      expect(metrics.totalAmount).toBe(1500);
    });

    it('returns zero metrics when no claims pending finance review', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: EXPENSE_STATUS.SUBMITTED }),
      ];

      const metrics = getFinanceQueueMetrics();

      expect(metrics.totalPending).toBe(0);
      expect(metrics.totalAmount).toBe(0);
    });

    it('counts overdue claims in finance queue', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-overdue',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          amount: 500,
          submittedAt: '2026-06-20T08:00:00.000Z',
        }),
        makeClaim({
          id: 'exp-recent',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          amount: 300,
          submittedAt: '2026-06-28T08:00:00.000Z',
        }),
      ];

      const metrics = getFinanceQueueMetrics();

      expect(metrics.overdue).toBe(1);
    });

    it('counts exceptions in finance queue', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-1',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          exception_flag: true,
        }),
        makeClaim({
          id: 'exp-2',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
        }),
      ];

      const metrics = getFinanceQueueMetrics();

      expect(metrics.exceptionsCount).toBe(1);
    });

    it('groups finance queue by department', () => {
      mockExpenses = [
        makeClaim({
          id: 'exp-1',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          department: 'Engineering',
          amount: 500,
        }),
        makeClaim({
          id: 'exp-2',
          status: EXPENSE_STATUS.PENDING_FINANCE_REVIEW,
          department: 'Marketing',
          amount: 300,
        }),
      ];

      const metrics = getFinanceQueueMetrics();

      expect(metrics.byDepartment['Engineering']).toBeDefined();
      expect(metrics.byDepartment['Engineering'].count).toBe(1);
      expect(metrics.byDepartment['Marketing']).toBeDefined();
      expect(metrics.byDepartment['Marketing'].count).toBe(1);
    });
  });

  // =========================================================================
  // Edge cases
  // =========================================================================

  describe('edge cases', () => {
    it('handles claims with zero amount', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: 0 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(1);
      expect(metrics.totalAmount).toBe(0);
      expect(metrics.averageAmount).toBe(0);
    });

    it('handles claims with null amount', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', amount: null }),
        makeClaim({ id: 'exp-2', amount: 200 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.totalAmount).toBe(200);
    });

    it('handles claims with missing department', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', department: null, amount: 100 }),
        makeClaim({ id: 'exp-2', department: undefined, amount: 200 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(2);
      expect(metrics.byDepartment['Unknown']).toBeDefined();
    });

    it('handles claims with missing category', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', category: null, amount: 100 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(1);
      expect(metrics.byCategory['Unknown']).toBeDefined();
    });

    it('handles claims with missing status', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', status: null, amount: 100 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(1);
      expect(metrics.byStatus['Unknown']).toBeDefined();
    });

    it('computes byCostCentre correctly', () => {
      mockExpenses = [
        makeClaim({ id: 'exp-1', costCentre: 'CC-ENG-100', amount: 100 }),
        makeClaim({ id: 'exp-2', costCentre: 'CC-ENG-100', amount: 200 }),
        makeClaim({ id: 'exp-3', costCentre: 'CC-MKT-400', amount: 300 }),
      ];

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.byCostCentre['CC-ENG-100']).toBeDefined();
      expect(metrics.byCostCentre['CC-ENG-100'].count).toBe(2);
      expect(metrics.byCostCentre['CC-ENG-100'].amount).toBe(300);
      expect(metrics.byCostCentre['CC-MKT-400']).toBeDefined();
      expect(metrics.byCostCentre['CC-MKT-400'].count).toBe(1);
      expect(metrics.byCostCentre['CC-MKT-400'].amount).toBe(300);
    });

    it('handles large number of claims', () => {
      const claims = [];
      for (let i = 0; i < 100; i++) {
        claims.push(makeClaim({
          id: `exp-${i}`,
          amount: 10,
          department: i % 2 === 0 ? 'Engineering' : 'Marketing',
          category: i % 3 === 0 ? 'Travel' : 'Meals & Entertainment',
          status: i % 5 === 0 ? EXPENSE_STATUS.DRAFT : EXPENSE_STATUS.SUBMITTED,
          createdAt: '2026-06-28T08:00:00.000Z',
        }));
      }
      mockExpenses = claims;

      const metrics = getMetrics({ skipCache: true });

      expect(metrics.totalClaims).toBe(100);
      expect(metrics.totalAmount).toBe(1000);
      expect(metrics.averageAmount).toBe(10);
    });

    it('returns empty metrics object on error gracefully', () => {
      // Force an error by making getExpenses throw
      const { getExpenses } = require('../storageService.js');
      getExpenses.mockImplementationOnce(() => {
        throw new Error('Storage error');
      });

      invalidateCache();
      const metrics = getMetrics({ skipCache: true });

      expect(metrics).toBeDefined();
      expect(metrics.totalClaims).toBe(0);
      expect(metrics.totalAmount).toBe(0);
    });
  });
});