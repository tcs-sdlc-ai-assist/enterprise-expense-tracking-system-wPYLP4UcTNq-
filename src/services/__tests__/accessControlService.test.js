import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  hasPermission,
  getUserRole,
  canAccessRoute,
  getPermissionsForRole,
  currentUserHasPermission,
  currentUserCanAccessRoute,
  isValidRole,
  getAccessibleRoutes,
  getAllResources,
  getAllActionsForResource,
  isAdmin,
  isManager,
  isFinance,
  isEmployee,
  canApproveExpenses,
  canManageConfig,
} from '../accessControlService.js';

// ---------------------------------------------------------------------------
// Mock storageService
// ---------------------------------------------------------------------------

let mockCurrentUser = null;

vi.mock('../storageService.js', () => ({
  getCurrentUser: vi.fn(() => mockCurrentUser),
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

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('accessControlService', () => {
  beforeEach(() => {
    mockCurrentUser = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // hasPermission
  // =========================================================================

  describe('hasPermission', () => {
    // -----------------------------------------------------------------------
    // Employee permissions
    // -----------------------------------------------------------------------

    describe('Employee role', () => {
      it('allows Employee to view expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'view')).toBe(true);
      });

      it('allows Employee to create expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'create')).toBe(true);
      });

      it('allows Employee to edit expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'edit')).toBe(true);
      });

      it('allows Employee to submit expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'submit')).toBe(true);
      });

      it('allows Employee to cancel expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'cancel')).toBe(true);
      });

      it('denies Employee from approving expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'approve')).toBe(false);
      });

      it('denies Employee from rejecting expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'reject')).toBe(false);
      });

      it('denies Employee from reimbursing expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'reimburse')).toBe(false);
      });

      it('denies Employee from deleting expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'delete')).toBe(false);
      });

      it('denies Employee from exporting expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'export')).toBe(false);
      });

      it('denies Employee from managing expenses', () => {
        expect(hasPermission('Employee', 'expenses', 'manage')).toBe(false);
      });

      it('allows Employee to view categories', () => {
        expect(hasPermission('Employee', 'categories', 'view')).toBe(true);
      });

      it('denies Employee from creating categories', () => {
        expect(hasPermission('Employee', 'categories', 'create')).toBe(false);
      });

      it('denies Employee from editing categories', () => {
        expect(hasPermission('Employee', 'categories', 'edit')).toBe(false);
      });

      it('denies Employee from deleting categories', () => {
        expect(hasPermission('Employee', 'categories', 'delete')).toBe(false);
      });

      it('denies Employee from managing categories', () => {
        expect(hasPermission('Employee', 'categories', 'manage')).toBe(false);
      });

      it('allows Employee to view policy_rules', () => {
        expect(hasPermission('Employee', 'policy_rules', 'view')).toBe(true);
      });

      it('denies Employee from creating policy_rules', () => {
        expect(hasPermission('Employee', 'policy_rules', 'create')).toBe(false);
      });

      it('denies Employee from accessing approval_routing', () => {
        expect(hasPermission('Employee', 'approval_routing', 'view')).toBe(false);
      });

      it('denies Employee from accessing user_roles', () => {
        expect(hasPermission('Employee', 'user_roles', 'view')).toBe(false);
      });

      it('denies Employee from accessing routing_exceptions', () => {
        expect(hasPermission('Employee', 'routing_exceptions', 'view')).toBe(false);
      });

      it('denies Employee from accessing users', () => {
        expect(hasPermission('Employee', 'users', 'view')).toBe(false);
      });

      it('allows Employee to view budgets', () => {
        expect(hasPermission('Employee', 'budgets', 'view')).toBe(true);
      });

      it('denies Employee from editing budgets', () => {
        expect(hasPermission('Employee', 'budgets', 'edit')).toBe(false);
      });

      it('allows Employee to view settings', () => {
        expect(hasPermission('Employee', 'settings', 'view')).toBe(true);
      });

      it('denies Employee from editing settings', () => {
        expect(hasPermission('Employee', 'settings', 'edit')).toBe(false);
      });

      it('allows Employee to view audit_log', () => {
        expect(hasPermission('Employee', 'audit_log', 'view')).toBe(true);
      });

      it('denies Employee from exporting audit_log', () => {
        expect(hasPermission('Employee', 'audit_log', 'export')).toBe(false);
      });

      it('allows Employee to view reports', () => {
        expect(hasPermission('Employee', 'reports', 'view')).toBe(true);
      });

      it('denies Employee from exporting reports', () => {
        expect(hasPermission('Employee', 'reports', 'export')).toBe(false);
      });

      it('allows Employee to view dashboard', () => {
        expect(hasPermission('Employee', 'dashboard', 'view')).toBe(true);
      });

      it('allows Employee to view notifications', () => {
        expect(hasPermission('Employee', 'notifications', 'view')).toBe(true);
      });

      it('allows Employee to edit notifications', () => {
        expect(hasPermission('Employee', 'notifications', 'edit')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Manager permissions
    // -----------------------------------------------------------------------

    describe('Manager role', () => {
      it('allows Manager to view expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'view')).toBe(true);
      });

      it('allows Manager to create expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'create')).toBe(true);
      });

      it('allows Manager to edit expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'edit')).toBe(true);
      });

      it('allows Manager to submit expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'submit')).toBe(true);
      });

      it('allows Manager to cancel expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'cancel')).toBe(true);
      });

      it('allows Manager to approve expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'approve')).toBe(true);
      });

      it('allows Manager to reject expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'reject')).toBe(true);
      });

      it('denies Manager from reimbursing expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'reimburse')).toBe(false);
      });

      it('denies Manager from deleting expenses', () => {
        expect(hasPermission('Manager', 'expenses', 'delete')).toBe(false);
      });

      it('allows Manager to view categories', () => {
        expect(hasPermission('Manager', 'categories', 'view')).toBe(true);
      });

      it('denies Manager from creating categories', () => {
        expect(hasPermission('Manager', 'categories', 'create')).toBe(false);
      });

      it('denies Manager from managing categories', () => {
        expect(hasPermission('Manager', 'categories', 'manage')).toBe(false);
      });

      it('allows Manager to view policy_rules', () => {
        expect(hasPermission('Manager', 'policy_rules', 'view')).toBe(true);
      });

      it('denies Manager from creating policy_rules', () => {
        expect(hasPermission('Manager', 'policy_rules', 'create')).toBe(false);
      });

      it('allows Manager to view approval_routing', () => {
        expect(hasPermission('Manager', 'approval_routing', 'view')).toBe(true);
      });

      it('denies Manager from creating approval_routing', () => {
        expect(hasPermission('Manager', 'approval_routing', 'create')).toBe(false);
      });

      it('allows Manager to view user_roles', () => {
        expect(hasPermission('Manager', 'user_roles', 'view')).toBe(true);
      });

      it('denies Manager from editing user_roles', () => {
        expect(hasPermission('Manager', 'user_roles', 'edit')).toBe(false);
      });

      it('allows Manager to view routing_exceptions', () => {
        expect(hasPermission('Manager', 'routing_exceptions', 'view')).toBe(true);
      });

      it('allows Manager to view users', () => {
        expect(hasPermission('Manager', 'users', 'view')).toBe(true);
      });

      it('denies Manager from creating users', () => {
        expect(hasPermission('Manager', 'users', 'create')).toBe(false);
      });

      it('allows Manager to view budgets', () => {
        expect(hasPermission('Manager', 'budgets', 'view')).toBe(true);
      });

      it('allows Manager to view settings', () => {
        expect(hasPermission('Manager', 'settings', 'view')).toBe(true);
      });

      it('allows Manager to view audit_log', () => {
        expect(hasPermission('Manager', 'audit_log', 'view')).toBe(true);
      });

      it('allows Manager to view reports', () => {
        expect(hasPermission('Manager', 'reports', 'view')).toBe(true);
      });

      it('allows Manager to export reports', () => {
        expect(hasPermission('Manager', 'reports', 'export')).toBe(true);
      });

      it('allows Manager to view dashboard', () => {
        expect(hasPermission('Manager', 'dashboard', 'view')).toBe(true);
      });

      it('allows Manager to view notifications', () => {
        expect(hasPermission('Manager', 'notifications', 'view')).toBe(true);
      });

      it('allows Manager to edit notifications', () => {
        expect(hasPermission('Manager', 'notifications', 'edit')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Finance permissions
    // -----------------------------------------------------------------------

    describe('Finance role', () => {
      it('allows Finance to view expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'view')).toBe(true);
      });

      it('denies Finance from creating expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'create')).toBe(false);
      });

      it('denies Finance from editing expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'edit')).toBe(false);
      });

      it('denies Finance from submitting expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'submit')).toBe(false);
      });

      it('denies Finance from cancelling expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'cancel')).toBe(false);
      });

      it('allows Finance to approve expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'approve')).toBe(true);
      });

      it('allows Finance to reject expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'reject')).toBe(true);
      });

      it('allows Finance to reimburse expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'reimburse')).toBe(true);
      });

      it('denies Finance from deleting expenses', () => {
        expect(hasPermission('Finance', 'expenses', 'delete')).toBe(false);
      });

      it('allows Finance to view categories', () => {
        expect(hasPermission('Finance', 'categories', 'view')).toBe(true);
      });

      it('denies Finance from creating categories', () => {
        expect(hasPermission('Finance', 'categories', 'create')).toBe(false);
      });

      it('allows Finance to view policy_rules', () => {
        expect(hasPermission('Finance', 'policy_rules', 'view')).toBe(true);
      });

      it('allows Finance to view approval_routing', () => {
        expect(hasPermission('Finance', 'approval_routing', 'view')).toBe(true);
      });

      it('allows Finance to view user_roles', () => {
        expect(hasPermission('Finance', 'user_roles', 'view')).toBe(true);
      });

      it('allows Finance to view routing_exceptions', () => {
        expect(hasPermission('Finance', 'routing_exceptions', 'view')).toBe(true);
      });

      it('allows Finance to view users', () => {
        expect(hasPermission('Finance', 'users', 'view')).toBe(true);
      });

      it('allows Finance to view budgets', () => {
        expect(hasPermission('Finance', 'budgets', 'view')).toBe(true);
      });

      it('allows Finance to edit budgets', () => {
        expect(hasPermission('Finance', 'budgets', 'edit')).toBe(true);
      });

      it('denies Finance from managing budgets', () => {
        expect(hasPermission('Finance', 'budgets', 'manage')).toBe(false);
      });

      it('allows Finance to view settings', () => {
        expect(hasPermission('Finance', 'settings', 'view')).toBe(true);
      });

      it('allows Finance to view audit_log', () => {
        expect(hasPermission('Finance', 'audit_log', 'view')).toBe(true);
      });

      it('allows Finance to view reports', () => {
        expect(hasPermission('Finance', 'reports', 'view')).toBe(true);
      });

      it('allows Finance to export reports', () => {
        expect(hasPermission('Finance', 'reports', 'export')).toBe(true);
      });

      it('allows Finance to view dashboard', () => {
        expect(hasPermission('Finance', 'dashboard', 'view')).toBe(true);
      });

      it('allows Finance to view notifications', () => {
        expect(hasPermission('Finance', 'notifications', 'view')).toBe(true);
      });

      it('allows Finance to edit notifications', () => {
        expect(hasPermission('Finance', 'notifications', 'edit')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Admin permissions
    // -----------------------------------------------------------------------

    describe('Admin role', () => {
      it('allows Admin to view expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'view')).toBe(true);
      });

      it('allows Admin to create expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'create')).toBe(true);
      });

      it('allows Admin to edit expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'edit')).toBe(true);
      });

      it('allows Admin to submit expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'submit')).toBe(true);
      });

      it('allows Admin to cancel expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'cancel')).toBe(true);
      });

      it('allows Admin to approve expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'approve')).toBe(true);
      });

      it('allows Admin to reject expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'reject')).toBe(true);
      });

      it('allows Admin to reimburse expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'reimburse')).toBe(true);
      });

      it('allows Admin to delete expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'delete')).toBe(true);
      });

      it('allows Admin to export expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'export')).toBe(true);
      });

      it('allows Admin to manage expenses', () => {
        expect(hasPermission('Admin', 'expenses', 'manage')).toBe(true);
      });

      it('allows Admin to view categories', () => {
        expect(hasPermission('Admin', 'categories', 'view')).toBe(true);
      });

      it('allows Admin to create categories', () => {
        expect(hasPermission('Admin', 'categories', 'create')).toBe(true);
      });

      it('allows Admin to edit categories', () => {
        expect(hasPermission('Admin', 'categories', 'edit')).toBe(true);
      });

      it('allows Admin to delete categories', () => {
        expect(hasPermission('Admin', 'categories', 'delete')).toBe(true);
      });

      it('allows Admin to manage categories', () => {
        expect(hasPermission('Admin', 'categories', 'manage')).toBe(true);
      });

      it('allows Admin to view policy_rules', () => {
        expect(hasPermission('Admin', 'policy_rules', 'view')).toBe(true);
      });

      it('allows Admin to create policy_rules', () => {
        expect(hasPermission('Admin', 'policy_rules', 'create')).toBe(true);
      });

      it('allows Admin to edit policy_rules', () => {
        expect(hasPermission('Admin', 'policy_rules', 'edit')).toBe(true);
      });

      it('allows Admin to delete policy_rules', () => {
        expect(hasPermission('Admin', 'policy_rules', 'delete')).toBe(true);
      });

      it('allows Admin to manage policy_rules', () => {
        expect(hasPermission('Admin', 'policy_rules', 'manage')).toBe(true);
      });

      it('allows Admin to view approval_routing', () => {
        expect(hasPermission('Admin', 'approval_routing', 'view')).toBe(true);
      });

      it('allows Admin to create approval_routing', () => {
        expect(hasPermission('Admin', 'approval_routing', 'create')).toBe(true);
      });

      it('allows Admin to edit approval_routing', () => {
        expect(hasPermission('Admin', 'approval_routing', 'edit')).toBe(true);
      });

      it('allows Admin to delete approval_routing', () => {
        expect(hasPermission('Admin', 'approval_routing', 'delete')).toBe(true);
      });

      it('allows Admin to manage approval_routing', () => {
        expect(hasPermission('Admin', 'approval_routing', 'manage')).toBe(true);
      });

      it('allows Admin to view user_roles', () => {
        expect(hasPermission('Admin', 'user_roles', 'view')).toBe(true);
      });

      it('allows Admin to create user_roles', () => {
        expect(hasPermission('Admin', 'user_roles', 'create')).toBe(true);
      });

      it('allows Admin to edit user_roles', () => {
        expect(hasPermission('Admin', 'user_roles', 'edit')).toBe(true);
      });

      it('allows Admin to delete user_roles', () => {
        expect(hasPermission('Admin', 'user_roles', 'delete')).toBe(true);
      });

      it('allows Admin to manage user_roles', () => {
        expect(hasPermission('Admin', 'user_roles', 'manage')).toBe(true);
      });

      it('allows Admin to view routing_exceptions', () => {
        expect(hasPermission('Admin', 'routing_exceptions', 'view')).toBe(true);
      });

      it('allows Admin to delete routing_exceptions', () => {
        expect(hasPermission('Admin', 'routing_exceptions', 'delete')).toBe(true);
      });

      it('allows Admin to manage routing_exceptions', () => {
        expect(hasPermission('Admin', 'routing_exceptions', 'manage')).toBe(true);
      });

      it('allows Admin to view users', () => {
        expect(hasPermission('Admin', 'users', 'view')).toBe(true);
      });

      it('allows Admin to create users', () => {
        expect(hasPermission('Admin', 'users', 'create')).toBe(true);
      });

      it('allows Admin to edit users', () => {
        expect(hasPermission('Admin', 'users', 'edit')).toBe(true);
      });

      it('allows Admin to delete users', () => {
        expect(hasPermission('Admin', 'users', 'delete')).toBe(true);
      });

      it('allows Admin to manage users', () => {
        expect(hasPermission('Admin', 'users', 'manage')).toBe(true);
      });

      it('allows Admin to view budgets', () => {
        expect(hasPermission('Admin', 'budgets', 'view')).toBe(true);
      });

      it('allows Admin to create budgets', () => {
        expect(hasPermission('Admin', 'budgets', 'create')).toBe(true);
      });

      it('allows Admin to edit budgets', () => {
        expect(hasPermission('Admin', 'budgets', 'edit')).toBe(true);
      });

      it('allows Admin to delete budgets', () => {
        expect(hasPermission('Admin', 'budgets', 'delete')).toBe(true);
      });

      it('allows Admin to manage budgets', () => {
        expect(hasPermission('Admin', 'budgets', 'manage')).toBe(true);
      });

      it('allows Admin to view settings', () => {
        expect(hasPermission('Admin', 'settings', 'view')).toBe(true);
      });

      it('allows Admin to edit settings', () => {
        expect(hasPermission('Admin', 'settings', 'edit')).toBe(true);
      });

      it('allows Admin to manage settings', () => {
        expect(hasPermission('Admin', 'settings', 'manage')).toBe(true);
      });

      it('allows Admin to view audit_log', () => {
        expect(hasPermission('Admin', 'audit_log', 'view')).toBe(true);
      });

      it('allows Admin to export audit_log', () => {
        expect(hasPermission('Admin', 'audit_log', 'export')).toBe(true);
      });

      it('allows Admin to manage audit_log', () => {
        expect(hasPermission('Admin', 'audit_log', 'manage')).toBe(true);
      });

      it('allows Admin to view reports', () => {
        expect(hasPermission('Admin', 'reports', 'view')).toBe(true);
      });

      it('allows Admin to export reports', () => {
        expect(hasPermission('Admin', 'reports', 'export')).toBe(true);
      });

      it('allows Admin to manage reports', () => {
        expect(hasPermission('Admin', 'reports', 'manage')).toBe(true);
      });

      it('allows Admin to view dashboard', () => {
        expect(hasPermission('Admin', 'dashboard', 'view')).toBe(true);
      });

      it('allows Admin to manage dashboard', () => {
        expect(hasPermission('Admin', 'dashboard', 'manage')).toBe(true);
      });

      it('allows Admin to view notifications', () => {
        expect(hasPermission('Admin', 'notifications', 'view')).toBe(true);
      });

      it('allows Admin to edit notifications', () => {
        expect(hasPermission('Admin', 'notifications', 'edit')).toBe(true);
      });

      it('allows Admin to manage notifications', () => {
        expect(hasPermission('Admin', 'notifications', 'manage')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Edge cases
    // -----------------------------------------------------------------------

    describe('edge cases', () => {
      it('returns false when userRole is null', () => {
        expect(hasPermission(null, 'expenses', 'view')).toBe(false);
      });

      it('returns false when userRole is undefined', () => {
        expect(hasPermission(undefined, 'expenses', 'view')).toBe(false);
      });

      it('returns false when userRole is empty string', () => {
        expect(hasPermission('', 'expenses', 'view')).toBe(false);
      });

      it('returns false when resource is null', () => {
        expect(hasPermission('Admin', null, 'view')).toBe(false);
      });

      it('returns false when resource is undefined', () => {
        expect(hasPermission('Admin', undefined, 'view')).toBe(false);
      });

      it('returns false when resource is empty string', () => {
        expect(hasPermission('Admin', '', 'view')).toBe(false);
      });

      it('returns false when action is null', () => {
        expect(hasPermission('Admin', 'expenses', null)).toBe(false);
      });

      it('returns false when action is undefined', () => {
        expect(hasPermission('Admin', 'expenses', undefined)).toBe(false);
      });

      it('returns false when action is empty string', () => {
        expect(hasPermission('Admin', 'expenses', '')).toBe(false);
      });

      it('returns false for unknown role', () => {
        expect(hasPermission('SuperAdmin', 'expenses', 'view')).toBe(false);
      });

      it('returns false for unknown resource', () => {
        expect(hasPermission('Admin', 'unknown_resource', 'view')).toBe(false);
      });

      it('returns false for unknown action on valid resource', () => {
        expect(hasPermission('Employee', 'expenses', 'unknown_action')).toBe(false);
      });
    });
  });

  // =========================================================================
  // getUserRole
  // =========================================================================

  describe('getUserRole', () => {
    it('returns the role of the current user', () => {
      mockCurrentUser = makeUser({ role: 'Manager' });

      const result = getUserRole();

      expect(result).toBe('Manager');
    });

    it('returns null when no user is logged in', () => {
      mockCurrentUser = null;

      const result = getUserRole();

      expect(result).toBeNull();
    });

    it('returns null when user has no role', () => {
      mockCurrentUser = { id: 'usr-001', email: 'test@test.com' };

      const result = getUserRole();

      expect(result).toBeNull();
    });

    it('returns Employee role', () => {
      mockCurrentUser = makeUser({ role: 'Employee' });

      expect(getUserRole()).toBe('Employee');
    });

    it('returns Finance role', () => {
      mockCurrentUser = makeUser({ role: 'Finance' });

      expect(getUserRole()).toBe('Finance');
    });

    it('returns Admin role', () => {
      mockCurrentUser = makeUser({ role: 'Admin' });

      expect(getUserRole()).toBe('Admin');
    });
  });

  // =========================================================================
  // canAccessRoute
  // =========================================================================

  describe('canAccessRoute', () => {
    // -----------------------------------------------------------------------
    // Employee route access
    // -----------------------------------------------------------------------

    describe('Employee route access', () => {
      it('allows Employee to access /', () => {
        expect(canAccessRoute('Employee', '/')).toBe(true);
      });

      it('allows Employee to access /dashboard', () => {
        expect(canAccessRoute('Employee', '/dashboard')).toBe(true);
      });

      it('allows Employee to access /expenses', () => {
        expect(canAccessRoute('Employee', '/expenses')).toBe(true);
      });

      it('allows Employee to access /expenses/new', () => {
        expect(canAccessRoute('Employee', '/expenses/new')).toBe(true);
      });

      it('allows Employee to access /expenses/:id', () => {
        expect(canAccessRoute('Employee', '/expenses/exp-001')).toBe(true);
      });

      it('denies Employee from accessing /approvals', () => {
        expect(canAccessRoute('Employee', '/approvals')).toBe(false);
      });

      it('denies Employee from accessing /reports', () => {
        expect(canAccessRoute('Employee', '/reports')).toBe(false);
      });

      it('denies Employee from accessing /admin', () => {
        expect(canAccessRoute('Employee', '/admin')).toBe(false);
      });

      it('denies Employee from accessing /admin/categories', () => {
        expect(canAccessRoute('Employee', '/admin/categories')).toBe(false);
      });

      it('denies Employee from accessing /admin/policy-rules', () => {
        expect(canAccessRoute('Employee', '/admin/policy-rules')).toBe(false);
      });

      it('denies Employee from accessing /admin/approval-routing', () => {
        expect(canAccessRoute('Employee', '/admin/approval-routing')).toBe(false);
      });

      it('denies Employee from accessing /admin/user-roles', () => {
        expect(canAccessRoute('Employee', '/admin/user-roles')).toBe(false);
      });

      it('denies Employee from accessing /admin/routing-exceptions', () => {
        expect(canAccessRoute('Employee', '/admin/routing-exceptions')).toBe(false);
      });

      it('denies Employee from accessing /audit-log', () => {
        expect(canAccessRoute('Employee', '/audit-log')).toBe(false);
      });

      it('allows Employee to access /settings', () => {
        expect(canAccessRoute('Employee', '/settings')).toBe(true);
      });

      it('allows Employee to access /notifications', () => {
        expect(canAccessRoute('Employee', '/notifications')).toBe(true);
      });

      it('allows Employee to access /profile', () => {
        expect(canAccessRoute('Employee', '/profile')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Manager route access
    // -----------------------------------------------------------------------

    describe('Manager route access', () => {
      it('allows Manager to access /', () => {
        expect(canAccessRoute('Manager', '/')).toBe(true);
      });

      it('allows Manager to access /dashboard', () => {
        expect(canAccessRoute('Manager', '/dashboard')).toBe(true);
      });

      it('allows Manager to access /expenses', () => {
        expect(canAccessRoute('Manager', '/expenses')).toBe(true);
      });

      it('allows Manager to access /expenses/new', () => {
        expect(canAccessRoute('Manager', '/expenses/new')).toBe(true);
      });

      it('allows Manager to access /expenses/:id', () => {
        expect(canAccessRoute('Manager', '/expenses/exp-001')).toBe(true);
      });

      it('allows Manager to access /approvals', () => {
        expect(canAccessRoute('Manager', '/approvals')).toBe(true);
      });

      it('allows Manager to access /reports', () => {
        expect(canAccessRoute('Manager', '/reports')).toBe(true);
      });

      it('allows Manager to access /audit-log', () => {
        expect(canAccessRoute('Manager', '/audit-log')).toBe(true);
      });

      it('denies Manager from accessing /admin', () => {
        expect(canAccessRoute('Manager', '/admin')).toBe(false);
      });

      it('denies Manager from accessing /admin/categories', () => {
        expect(canAccessRoute('Manager', '/admin/categories')).toBe(false);
      });

      it('denies Manager from accessing /admin/policy-rules', () => {
        expect(canAccessRoute('Manager', '/admin/policy-rules')).toBe(false);
      });

      it('denies Manager from accessing /admin/approval-routing', () => {
        expect(canAccessRoute('Manager', '/admin/approval-routing')).toBe(false);
      });

      it('denies Manager from accessing /admin/user-roles', () => {
        expect(canAccessRoute('Manager', '/admin/user-roles')).toBe(false);
      });

      it('denies Manager from accessing /admin/routing-exceptions', () => {
        expect(canAccessRoute('Manager', '/admin/routing-exceptions')).toBe(false);
      });

      it('allows Manager to access /settings', () => {
        expect(canAccessRoute('Manager', '/settings')).toBe(true);
      });

      it('allows Manager to access /notifications', () => {
        expect(canAccessRoute('Manager', '/notifications')).toBe(true);
      });

      it('allows Manager to access /profile', () => {
        expect(canAccessRoute('Manager', '/profile')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Finance route access
    // -----------------------------------------------------------------------

    describe('Finance route access', () => {
      it('allows Finance to access /', () => {
        expect(canAccessRoute('Finance', '/')).toBe(true);
      });

      it('allows Finance to access /dashboard', () => {
        expect(canAccessRoute('Finance', '/dashboard')).toBe(true);
      });

      it('allows Finance to access /expenses', () => {
        expect(canAccessRoute('Finance', '/expenses')).toBe(true);
      });

      it('denies Finance from accessing /expenses/new', () => {
        expect(canAccessRoute('Finance', '/expenses/new')).toBe(false);
      });

      it('allows Finance to access /expenses/:id', () => {
        expect(canAccessRoute('Finance', '/expenses/exp-001')).toBe(true);
      });

      it('allows Finance to access /approvals', () => {
        expect(canAccessRoute('Finance', '/approvals')).toBe(true);
      });

      it('allows Finance to access /reports', () => {
        expect(canAccessRoute('Finance', '/reports')).toBe(true);
      });

      it('allows Finance to access /audit-log', () => {
        expect(canAccessRoute('Finance', '/audit-log')).toBe(true);
      });

      it('denies Finance from accessing /admin', () => {
        expect(canAccessRoute('Finance', '/admin')).toBe(false);
      });

      it('denies Finance from accessing /admin/categories', () => {
        expect(canAccessRoute('Finance', '/admin/categories')).toBe(false);
      });

      it('denies Finance from accessing /admin/policy-rules', () => {
        expect(canAccessRoute('Finance', '/admin/policy-rules')).toBe(false);
      });

      it('denies Finance from accessing /admin/user-roles', () => {
        expect(canAccessRoute('Finance', '/admin/user-roles')).toBe(false);
      });

      it('allows Finance to access /settings', () => {
        expect(canAccessRoute('Finance', '/settings')).toBe(true);
      });

      it('allows Finance to access /notifications', () => {
        expect(canAccessRoute('Finance', '/notifications')).toBe(true);
      });

      it('allows Finance to access /profile', () => {
        expect(canAccessRoute('Finance', '/profile')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Admin route access
    // -----------------------------------------------------------------------

    describe('Admin route access', () => {
      it('allows Admin to access /', () => {
        expect(canAccessRoute('Admin', '/')).toBe(true);
      });

      it('allows Admin to access /dashboard', () => {
        expect(canAccessRoute('Admin', '/dashboard')).toBe(true);
      });

      it('allows Admin to access /expenses', () => {
        expect(canAccessRoute('Admin', '/expenses')).toBe(true);
      });

      it('allows Admin to access /expenses/new', () => {
        expect(canAccessRoute('Admin', '/expenses/new')).toBe(true);
      });

      it('allows Admin to access /expenses/:id', () => {
        expect(canAccessRoute('Admin', '/expenses/exp-001')).toBe(true);
      });

      it('allows Admin to access /approvals', () => {
        expect(canAccessRoute('Admin', '/approvals')).toBe(true);
      });

      it('allows Admin to access /reports', () => {
        expect(canAccessRoute('Admin', '/reports')).toBe(true);
      });

      it('allows Admin to access /audit-log', () => {
        expect(canAccessRoute('Admin', '/audit-log')).toBe(true);
      });

      it('allows Admin to access /admin', () => {
        expect(canAccessRoute('Admin', '/admin')).toBe(true);
      });

      it('allows Admin to access /admin/categories', () => {
        expect(canAccessRoute('Admin', '/admin/categories')).toBe(true);
      });

      it('allows Admin to access /admin/policy-rules', () => {
        expect(canAccessRoute('Admin', '/admin/policy-rules')).toBe(true);
      });

      it('allows Admin to access /admin/approval-routing', () => {
        expect(canAccessRoute('Admin', '/admin/approval-routing')).toBe(true);
      });

      it('allows Admin to access /admin/user-roles', () => {
        expect(canAccessRoute('Admin', '/admin/user-roles')).toBe(true);
      });

      it('allows Admin to access /admin/routing-exceptions', () => {
        expect(canAccessRoute('Admin', '/admin/routing-exceptions')).toBe(true);
      });

      it('allows Admin to access /settings', () => {
        expect(canAccessRoute('Admin', '/settings')).toBe(true);
      });

      it('allows Admin to access /notifications', () => {
        expect(canAccessRoute('Admin', '/notifications')).toBe(true);
      });

      it('allows Admin to access /profile', () => {
        expect(canAccessRoute('Admin', '/profile')).toBe(true);
      });
    });

    // -----------------------------------------------------------------------
    // Edge cases
    // -----------------------------------------------------------------------

    describe('edge cases', () => {
      it('returns false when userRole is null', () => {
        expect(canAccessRoute(null, '/dashboard')).toBe(false);
      });

      it('returns false when userRole is undefined', () => {
        expect(canAccessRoute(undefined, '/dashboard')).toBe(false);
      });

      it('returns false when userRole is empty string', () => {
        expect(canAccessRoute('', '/dashboard')).toBe(false);
      });

      it('returns false when path is null', () => {
        expect(canAccessRoute('Admin', null)).toBe(false);
      });

      it('returns false when path is undefined', () => {
        expect(canAccessRoute('Admin', undefined)).toBe(false);
      });

      it('returns false when path is empty string', () => {
        expect(canAccessRoute('Admin', '')).toBe(false);
      });

      it('handles trailing slash on path', () => {
        expect(canAccessRoute('Admin', '/dashboard/')).toBe(true);
      });

      it('returns false for unknown route', () => {
        expect(canAccessRoute('Employee', '/unknown-route')).toBe(false);
      });

      it('handles parameterized expense route with various IDs', () => {
        expect(canAccessRoute('Employee', '/expenses/exp-abc-123')).toBe(true);
        expect(canAccessRoute('Employee', '/expenses/some-long-id-value')).toBe(true);
      });
    });
  });

  // =========================================================================
  // getPermissionsForRole
  // =========================================================================

  describe('getPermissionsForRole', () => {
    it('returns permissions map for Employee role', () => {
      const perms = getPermissionsForRole('Employee');

      expect(perms).toBeDefined();
      expect(perms.expenses).toBeDefined();
      expect(perms.expenses).toContain('view');
      expect(perms.expenses).toContain('create');
      expect(perms.expenses).not.toContain('approve');
    });

    it('returns permissions map for Manager role', () => {
      const perms = getPermissionsForRole('Manager');

      expect(perms).toBeDefined();
      expect(perms.expenses).toContain('approve');
      expect(perms.expenses).toContain('reject');
      expect(perms.reports).toContain('export');
    });

    it('returns permissions map for Finance role', () => {
      const perms = getPermissionsForRole('Finance');

      expect(perms).toBeDefined();
      expect(perms.expenses).toContain('reimburse');
      expect(perms.budgets).toContain('edit');
    });

    it('returns permissions map for Admin role', () => {
      const perms = getPermissionsForRole('Admin');

      expect(perms).toBeDefined();
      expect(perms.expenses).toContain('manage');
      expect(perms.categories).toContain('manage');
      expect(perms.policy_rules).toContain('manage');
      expect(perms.approval_routing).toContain('manage');
      expect(perms.user_roles).toContain('manage');
    });

    it('returns empty object for null role', () => {
      const perms = getPermissionsForRole(null);

      expect(perms).toEqual({});
    });

    it('returns empty object for undefined role', () => {
      const perms = getPermissionsForRole(undefined);

      expect(perms).toEqual({});
    });

    it('returns empty object for unknown role', () => {
      const perms = getPermissionsForRole('SuperAdmin');

      expect(perms).toEqual({});
    });

    it('returns a deep copy that does not mutate the original', () => {
      const perms = getPermissionsForRole('Employee');
      perms.expenses.push('hack');

      const perms2 = getPermissionsForRole('Employee');
      expect(perms2.expenses).not.toContain('hack');
    });
  });

  // =========================================================================
  // currentUserHasPermission
  // =========================================================================

  describe('currentUserHasPermission', () => {
    it('returns true when current user has the permission', () => {
      mockCurrentUser = makeUser({ role: 'Admin' });

      expect(currentUserHasPermission('expenses', 'manage')).toBe(true);
    });

    it('returns false when current user lacks the permission', () => {
      mockCurrentUser = makeUser({ role: 'Employee' });

      expect(currentUserHasPermission('expenses', 'approve')).toBe(false);
    });

    it('returns false when no user is logged in', () => {
      mockCurrentUser = null;

      expect(currentUserHasPermission('expenses', 'view')).toBe(false);
    });

    it('returns true for Employee viewing expenses', () => {
      mockCurrentUser = makeUser({ role: 'Employee' });

      expect(currentUserHasPermission('expenses', 'view')).toBe(true);
    });

    it('returns true for Manager approving expenses', () => {
      mockCurrentUser = makeUser({ role: 'Manager' });

      expect(currentUserHasPermission('expenses', 'approve')).toBe(true);
    });

    it('returns true for Finance reimbursing expenses', () => {
      mockCurrentUser = makeUser({ role: 'Finance' });

      expect(currentUserHasPermission('expenses', 'reimburse')).toBe(true);
    });
  });

  // =========================================================================
  // currentUserCanAccessRoute
  // =========================================================================

  describe('currentUserCanAccessRoute', () => {
    it('returns true when current user can access the route', () => {
      mockCurrentUser = makeUser({ role: 'Admin' });

      expect(currentUserCanAccessRoute('/admin')).toBe(true);
    });

    it('returns false when current user cannot access the route', () => {
      mockCurrentUser = makeUser({ role: 'Employee' });

      expect(currentUserCanAccessRoute('/admin')).toBe(false);
    });

    it('returns false when no user is logged in', () => {
      mockCurrentUser = null;

      expect(currentUserCanAccessRoute('/dashboard')).toBe(false);
    });

    it('returns true for Employee accessing /dashboard', () => {
      mockCurrentUser = makeUser({ role: 'Employee' });

      expect(currentUserCanAccessRoute('/dashboard')).toBe(true);
    });

    it('returns false for Employee accessing /approvals', () => {
      mockCurrentUser = makeUser({ role: 'Employee' });

      expect(currentUserCanAccessRoute('/approvals')).toBe(false);
    });

    it('returns true for Manager accessing /approvals', () => {
      mockCurrentUser = makeUser({ role: 'Manager' });

      expect(currentUserCanAccessRoute('/approvals')).toBe(true);
    });

    it('returns false for Manager accessing /admin', () => {
      mockCurrentUser = makeUser({ role: 'Manager' });

      expect(currentUserCanAccessRoute('/admin')).toBe(false);
    });

    it('returns false for Finance accessing /admin', () => {
      mockCurrentUser = makeUser({ role: 'Finance' });

      expect(currentUserCanAccessRoute('/admin')).toBe(false);
    });

    it('returns true for Finance accessing /reports', () => {
      mockCurrentUser = makeUser({ role: 'Finance' });

      expect(currentUserCanAccessRoute('/reports')).toBe(true);
    });
  });

  // =========================================================================
  // isValidRole
  // =========================================================================

  describe('isValidRole', () => {
    it('returns true for Employee', () => {
      expect(isValidRole('Employee')).toBe(true);
    });

    it('returns true for Manager', () => {
      expect(isValidRole('Manager')).toBe(true);
    });

    it('returns true for Finance', () => {
      expect(isValidRole('Finance')).toBe(true);
    });

    it('returns true for Admin', () => {
      expect(isValidRole('Admin')).toBe(true);
    });

    it('returns false for null', () => {
      expect(isValidRole(null)).toBe(false);
    });

    it('returns false for undefined', () => {
      expect(isValidRole(undefined)).toBe(false);
    });

    it('returns false for empty string', () => {
      expect(isValidRole('')).toBe(false);
    });

    it('returns false for unknown role', () => {
      expect(isValidRole('SuperAdmin')).toBe(false);
    });

    it('returns false for lowercase role', () => {
      expect(isValidRole('admin')).toBe(false);
    });

    it('returns false for uppercase role', () => {
      expect(isValidRole('ADMIN')).toBe(false);
    });
  });

  // =========================================================================
  // getAccessibleRoutes
  // =========================================================================

  describe('getAccessibleRoutes', () => {
    it('returns accessible routes for Employee', () => {
      const routes = getAccessibleRoutes('Employee');

      expect(routes).toContain('/');
      expect(routes).toContain('/dashboard');
      expect(routes).toContain('/expenses');
      expect(routes).toContain('/expenses/new');
      expect(routes).toContain('/expenses/:id');
      expect(routes).toContain('/settings');
      expect(routes).toContain('/notifications');
      expect(routes).toContain('/profile');
      expect(routes).not.toContain('/approvals');
      expect(routes).not.toContain('/reports');
      expect(routes).not.toContain('/admin');
      expect(routes).not.toContain('/audit-log');
    });

    it('returns accessible routes for Manager', () => {
      const routes = getAccessibleRoutes('Manager');

      expect(routes).toContain('/dashboard');
      expect(routes).toContain('/expenses');
      expect(routes).toContain('/approvals');
      expect(routes).toContain('/reports');
      expect(routes).toContain('/audit-log');
      expect(routes).not.toContain('/admin');
      expect(routes).not.toContain('/admin/categories');
    });

    it('returns accessible routes for Finance', () => {
      const routes = getAccessibleRoutes('Finance');

      expect(routes).toContain('/dashboard');
      expect(routes).toContain('/expenses');
      expect(routes).toContain('/approvals');
      expect(routes).toContain('/reports');
      expect(routes).toContain('/audit-log');
      expect(routes).not.toContain('/expenses/new');
      expect(routes).not.toContain('/admin');
    });

    it('returns accessible routes for Admin', () => {
      const routes = getAccessibleRoutes('Admin');

      expect(routes).toContain('/dashboard');
      expect(routes).toContain('/expenses');
      expect(routes).toContain('/expenses/new');
      expect(routes).toContain('/approvals');
      expect(routes).toContain('/reports');
      expect(routes).toContain('/audit-log');
      expect(routes).toContain('/admin');
      expect(routes).toContain('/admin/categories');
      expect(routes).toContain('/admin/policy-rules');
      expect(routes).toContain('/admin/approval-routing');
      expect(routes).toContain('/admin/user-roles');
      expect(routes).toContain('/admin/routing-exceptions');
    });

    it('returns empty array for null role', () => {
      expect(getAccessibleRoutes(null)).toEqual([]);
    });

    it('returns empty array for undefined role', () => {
      expect(getAccessibleRoutes(undefined)).toEqual([]);
    });

    it('returns empty array for unknown role', () => {
      expect(getAccessibleRoutes('SuperAdmin')).toEqual([]);
    });
  });

  // =========================================================================
  // getAllResources
  // =========================================================================

  describe('getAllResources', () => {
    it('returns all defined resources', () => {
      const resources = getAllResources();

      expect(resources).toContain('expenses');
      expect(resources).toContain('categories');
      expect(resources).toContain('policy_rules');
      expect(resources).toContain('approval_routing');
      expect(resources).toContain('user_roles');
      expect(resources).toContain('routing_exceptions');
      expect(resources).toContain('users');
      expect(resources).toContain('budgets');
      expect(resources).toContain('settings');
      expect(resources).toContain('audit_log');
      expect(resources).toContain('reports');
      expect(resources).toContain('dashboard');
      expect(resources).toContain('notifications');
    });

    it('returns an array', () => {
      const resources = getAllResources();

      expect(Array.isArray(resources)).toBe(true);
    });

    it('returns at least 10 resources', () => {
      const resources = getAllResources();

      expect(resources.length).toBeGreaterThanOrEqual(10);
    });
  });

  // =========================================================================
  // getAllActionsForResource
  // =========================================================================

  describe('getAllActionsForResource', () => {
    it('returns all actions for expenses resource', () => {
      const actions = getAllActionsForResource('expenses');

      expect(actions).toContain('view');
      expect(actions).toContain('create');
      expect(actions).toContain('edit');
      expect(actions).toContain('submit');
      expect(actions).toContain('cancel');
      expect(actions).toContain('approve');
      expect(actions).toContain('reject');
      expect(actions).toContain('reimburse');
      expect(actions).toContain('delete');
      expect(actions).toContain('export');
      expect(actions).toContain('manage');
    });

    it('returns all actions for categories resource', () => {
      const actions = getAllActionsForResource('categories');

      expect(actions).toContain('view');
      expect(actions).toContain('create');
      expect(actions).toContain('edit');
      expect(actions).toContain('delete');
      expect(actions).toContain('manage');
    });

    it('returns sorted actions', () => {
      const actions = getAllActionsForResource('expenses');

      const sorted = [...actions].sort();
      expect(actions).toEqual(sorted);
    });

    it('returns empty array for null resource', () => {
      expect(getAllActionsForResource(null)).toEqual([]);
    });

    it('returns empty array for undefined resource', () => {
      expect(getAllActionsForResource(undefined)).toEqual([]);
    });

    it('returns empty array for empty string resource', () => {
      expect(getAllActionsForResource('')).toEqual([]);
    });

    it('returns empty array for unknown resource', () => {
      expect(getAllActionsForResource('unknown_resource')).toEqual([]);
    });
  });

  // =========================================================================
  // Role check helpers
  // =========================================================================

  describe('isAdmin', () => {
    it('returns true for Admin role', () => {
      expect(isAdmin('Admin')).toBe(true);
    });

    it('returns false for Employee role', () => {
      expect(isAdmin('Employee')).toBe(false);
    });

    it('returns false for Manager role', () => {
      expect(isAdmin('Manager')).toBe(false);
    });

    it('returns false for Finance role', () => {
      expect(isAdmin('Finance')).toBe(false);
    });

    it('returns false for null', () => {
      expect(isAdmin(null)).toBe(false);
    });

    it('returns false for undefined', () => {
      expect(isAdmin(undefined)).toBe(false);
    });
  });

  describe('isManager', () => {
    it('returns true for Manager role', () => {
      expect(isManager('Manager')).toBe(true);
    });

    it('returns false for Employee role', () => {
      expect(isManager('Employee')).toBe(false);
    });

    it('returns false for Admin role', () => {
      expect(isManager('Admin')).toBe(false);
    });

    it('returns false for Finance role', () => {
      expect(isManager('Finance')).toBe(false);
    });

    it('returns false for null', () => {
      expect(isManager(null)).toBe(false);
    });
  });

  describe('isFinance', () => {
    it('returns true for Finance role', () => {
      expect(isFinance('Finance')).toBe(true);
    });

    it('returns false for Employee role', () => {
      expect(isFinance('Employee')).toBe(false);
    });

    it('returns false for Admin role', () => {
      expect(isFinance('Admin')).toBe(false);
    });

    it('returns false for Manager role', () => {
      expect(isFinance('Manager')).toBe(false);
    });

    it('returns false for null', () => {
      expect(isFinance(null)).toBe(false);
    });
  });

  describe('isEmployee', () => {
    it('returns true for Employee role', () => {
      expect(isEmployee('Employee')).toBe(true);
    });

    it('returns false for Admin role', () => {
      expect(isEmployee('Admin')).toBe(false);
    });

    it('returns false for Manager role', () => {
      expect(isEmployee('Manager')).toBe(false);
    });

    it('returns false for Finance role', () => {
      expect(isEmployee('Finance')).toBe(false);
    });

    it('returns false for null', () => {
      expect(isEmployee(null)).toBe(false);
    });
  });

  // =========================================================================
  // canApproveExpenses
  // =========================================================================

  describe('canApproveExpenses', () => {
    it('returns true for Manager', () => {
      expect(canApproveExpenses('Manager')).toBe(true);
    });

    it('returns true for Finance', () => {
      expect(canApproveExpenses('Finance')).toBe(true);
    });

    it('returns true for Admin', () => {
      expect(canApproveExpenses('Admin')).toBe(true);
    });

    it('returns false for Employee', () => {
      expect(canApproveExpenses('Employee')).toBe(false);
    });

    it('returns false for null', () => {
      expect(canApproveExpenses(null)).toBe(false);
    });

    it('returns false for undefined', () => {
      expect(canApproveExpenses(undefined)).toBe(false);
    });

    it('returns false for unknown role', () => {
      expect(canApproveExpenses('SuperAdmin')).toBe(false);
    });
  });

  // =========================================================================
  // canManageConfig
  // =========================================================================

  describe('canManageConfig', () => {
    it('returns true for Admin', () => {
      expect(canManageConfig('Admin')).toBe(true);
    });

    it('returns false for Manager', () => {
      expect(canManageConfig('Manager')).toBe(false);
    });

    it('returns false for Finance', () => {
      expect(canManageConfig('Finance')).toBe(false);
    });

    it('returns false for Employee', () => {
      expect(canManageConfig('Employee')).toBe(false);
    });

    it('returns false for null', () => {
      expect(canManageConfig(null)).toBe(false);
    });

    it('returns false for undefined', () => {
      expect(canManageConfig(undefined)).toBe(false);
    });

    it('returns false for unknown role', () => {
      expect(canManageConfig('SuperAdmin')).toBe(false);
    });
  });
});