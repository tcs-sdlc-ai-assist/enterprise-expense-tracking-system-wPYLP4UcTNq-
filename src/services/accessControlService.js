/**
 * Access Control Service for Enterprise Expense Tracker
 *
 * Provides role-based access control (RBAC) for UI enforcement.
 * Supports permission checks by user role, resource, and action.
 * Enforces route-level access and exposes permission queries.
 */

import { USER_ROLES } from '../constants.js';
import { getCurrentUser } from './storageService.js';

/**
 * Permission definitions per role.
 * Each role maps to a set of resources, each with allowed actions.
 *
 * Resources:
 *   - expenses: expense claims
 *   - categories: expense categories configuration
 *   - policy_rules: policy rule configuration
 *   - approval_routing: approval routing configuration
 *   - user_roles: user role management
 *   - routing_exceptions: routing exception viewing
 *   - users: user management
 *   - budgets: budget management
 *   - settings: application settings
 *   - audit_log: audit log viewing
 *   - reports: report generation
 *   - dashboard: dashboard access
 *   - notifications: notification management
 *
 * Actions:
 *   - view: read access
 *   - create: create new records
 *   - edit: modify existing records
 *   - delete: remove/deactivate records
 *   - approve: approve claims
 *   - reject: reject claims
 *   - submit: submit claims
 *   - cancel: cancel claims
 *   - reimburse: process reimbursements
 *   - export: export data
 *   - manage: full management access
 *
 * @type {Object<string, Object<string, string[]>>}
 */
const ROLE_PERMISSIONS = {
  [USER_ROLES.EMPLOYEE]: {
    expenses: ['view', 'create', 'edit', 'submit', 'cancel'],
    categories: ['view'],
    policy_rules: ['view'],
    approval_routing: [],
    user_roles: [],
    routing_exceptions: [],
    users: [],
    budgets: ['view'],
    settings: ['view'],
    audit_log: ['view'],
    reports: ['view'],
    dashboard: ['view'],
    notifications: ['view', 'edit'],
  },
  [USER_ROLES.MANAGER]: {
    expenses: ['view', 'create', 'edit', 'submit', 'cancel', 'approve', 'reject'],
    categories: ['view'],
    policy_rules: ['view'],
    approval_routing: ['view'],
    user_roles: ['view'],
    routing_exceptions: ['view'],
    users: ['view'],
    budgets: ['view'],
    settings: ['view'],
    audit_log: ['view'],
    reports: ['view', 'export'],
    dashboard: ['view'],
    notifications: ['view', 'edit'],
  },
  [USER_ROLES.FINANCE]: {
    expenses: ['view', 'approve', 'reject', 'reimburse'],
    categories: ['view'],
    policy_rules: ['view'],
    approval_routing: ['view'],
    user_roles: ['view'],
    routing_exceptions: ['view'],
    users: ['view'],
    budgets: ['view', 'edit'],
    settings: ['view'],
    audit_log: ['view'],
    reports: ['view', 'export'],
    dashboard: ['view'],
    notifications: ['view', 'edit'],
  },
  [USER_ROLES.ADMIN]: {
    expenses: ['view', 'create', 'edit', 'submit', 'cancel', 'approve', 'reject', 'reimburse', 'delete', 'export', 'manage'],
    categories: ['view', 'create', 'edit', 'delete', 'manage'],
    policy_rules: ['view', 'create', 'edit', 'delete', 'manage'],
    approval_routing: ['view', 'create', 'edit', 'delete', 'manage'],
    user_roles: ['view', 'create', 'edit', 'delete', 'manage'],
    routing_exceptions: ['view', 'delete', 'manage'],
    users: ['view', 'create', 'edit', 'delete', 'manage'],
    budgets: ['view', 'create', 'edit', 'delete', 'manage'],
    settings: ['view', 'edit', 'manage'],
    audit_log: ['view', 'export', 'manage'],
    reports: ['view', 'export', 'manage'],
    dashboard: ['view', 'manage'],
    notifications: ['view', 'edit', 'manage'],
  },
};

/**
 * Route access definitions per role.
 * Maps route path patterns to the roles that can access them.
 *
 * @type {Array<{path: string, roles: string[]}>}
 */
const ROUTE_ACCESS = [
  { path: '/', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/dashboard', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/expenses', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/expenses/new', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.ADMIN] },
  { path: '/expenses/:id', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/approvals', roles: [USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/reports', roles: [USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/settings', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/admin', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/categories', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/policy-rules', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/approval-routing', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/user-roles', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/routing-exceptions', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/users', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/budgets', roles: [USER_ROLES.ADMIN] },
  { path: '/admin/settings', roles: [USER_ROLES.ADMIN] },
  { path: '/audit-log', roles: [USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/notifications', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
  { path: '/profile', roles: [USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN] },
];

/**
 * Checks whether a given user role has permission to perform an action
 * on a specific resource.
 *
 * @param {string} userRole - The role of the user (e.g. 'Admin', 'Manager').
 * @param {string} resource - The resource being accessed (e.g. 'categories', 'expenses').
 * @param {string} action - The action being performed (e.g. 'view', 'create', 'edit').
 * @returns {boolean} `true` if the role has the specified permission.
 */
export const hasPermission = (userRole, resource, action) => {
  if (!userRole || !resource || !action) {
    return false;
  }

  const rolePerms = ROLE_PERMISSIONS[userRole];
  if (!rolePerms) {
    console.warn(`[accessControlService] Unknown role: "${userRole}".`);
    return false;
  }

  const resourcePerms = rolePerms[resource];
  if (!resourcePerms) {
    console.warn(`[accessControlService] Unknown resource: "${resource}" for role "${userRole}".`);
    return false;
  }

  return resourcePerms.includes(action);
};

/**
 * Retrieves the role of the currently logged-in user from localStorage.
 *
 * @returns {string|null} The user's role string, or `null` if no user is logged in.
 */
export const getUserRole = () => {
  try {
    const user = getCurrentUser();
    if (!user || !user.role) {
      return null;
    }
    return user.role;
  } catch (error) {
    console.error('[accessControlService] Error getting user role:', error);
    return null;
  }
};

/**
 * Checks whether a user role can access a given route path.
 * Supports parameterized routes (e.g. /expenses/:id).
 *
 * @param {string} userRole - The role of the user.
 * @param {string} path - The route path to check (e.g. '/admin/categories').
 * @returns {boolean} `true` if the role can access the route.
 */
export const canAccessRoute = (userRole, path) => {
  if (!userRole || !path) {
    return false;
  }

  // Normalize path: remove trailing slash (except for root)
  const normalizedPath = path === '/' ? '/' : path.replace(/\/+$/, '');

  // Try exact match first
  const exactMatch = ROUTE_ACCESS.find((route) => route.path === normalizedPath);
  if (exactMatch) {
    return exactMatch.roles.includes(userRole);
  }

  // Try parameterized match (replace :param segments with actual values)
  const matchingRoute = ROUTE_ACCESS.find((route) => {
    if (!route.path.includes(':')) {
      return false;
    }
    const routeSegments = route.path.split('/');
    const pathSegments = normalizedPath.split('/');

    if (routeSegments.length !== pathSegments.length) {
      return false;
    }

    return routeSegments.every((segment, index) => {
      if (segment.startsWith(':')) {
        return true;
      }
      return segment === pathSegments[index];
    });
  });

  if (matchingRoute) {
    return matchingRoute.roles.includes(userRole);
  }

  // Try prefix match for nested admin routes
  if (normalizedPath.startsWith('/admin')) {
    const adminRoute = ROUTE_ACCESS.find((route) => route.path === '/admin');
    if (adminRoute) {
      return adminRoute.roles.includes(userRole);
    }
  }

  // Default: deny access for unknown routes
  return false;
};

/**
 * Returns the full permissions map for a given role.
 *
 * @param {string} role - The role to look up (e.g. 'Admin', 'Employee').
 * @returns {Object<string, string[]>} A map of resource names to allowed actions,
 *   or an empty object if the role is unknown.
 */
export const getPermissionsForRole = (role) => {
  if (!role) {
    return {};
  }

  const perms = ROLE_PERMISSIONS[role];
  if (!perms) {
    console.warn(`[accessControlService] Unknown role: "${role}".`);
    return {};
  }

  // Return a deep copy to prevent mutation
  const copy = {};
  Object.keys(perms).forEach((resource) => {
    copy[resource] = [...perms[resource]];
  });
  return copy;
};

/**
 * Checks whether the currently logged-in user has a specific permission.
 * Convenience wrapper around getUserRole() + hasPermission().
 *
 * @param {string} resource - The resource being accessed.
 * @param {string} action - The action being performed.
 * @returns {boolean} `true` if the current user has the permission.
 */
export const currentUserHasPermission = (resource, action) => {
  const role = getUserRole();
  if (!role) {
    return false;
  }
  return hasPermission(role, resource, action);
};

/**
 * Checks whether the currently logged-in user can access a given route.
 * Convenience wrapper around getUserRole() + canAccessRoute().
 *
 * @param {string} path - The route path to check.
 * @returns {boolean} `true` if the current user can access the route.
 */
export const currentUserCanAccessRoute = (path) => {
  const role = getUserRole();
  if (!role) {
    return false;
  }
  return canAccessRoute(role, path);
};

/**
 * Checks whether a given role is a valid application role.
 *
 * @param {string} role - The role string to validate.
 * @returns {boolean} `true` if the role is valid.
 */
export const isValidRole = (role) => {
  if (!role) {
    return false;
  }
  return Object.values(USER_ROLES).includes(role);
};

/**
 * Returns the list of accessible routes for a given role.
 *
 * @param {string} role - The user role.
 * @returns {string[]} Array of route paths the role can access.
 */
export const getAccessibleRoutes = (role) => {
  if (!role) {
    return [];
  }

  return ROUTE_ACCESS
    .filter((route) => route.roles.includes(role))
    .map((route) => route.path);
};

/**
 * Returns all defined resources.
 *
 * @returns {string[]} Array of resource names.
 */
export const getAllResources = () => {
  const adminPerms = ROLE_PERMISSIONS[USER_ROLES.ADMIN];
  if (!adminPerms) {
    return [];
  }
  return Object.keys(adminPerms);
};

/**
 * Returns all defined actions for a given resource across all roles.
 *
 * @param {string} resource - The resource name.
 * @returns {string[]} Array of unique action names.
 */
export const getAllActionsForResource = (resource) => {
  if (!resource) {
    return [];
  }

  const actions = new Set();
  Object.values(ROLE_PERMISSIONS).forEach((rolePerms) => {
    const resourcePerms = rolePerms[resource];
    if (resourcePerms) {
      resourcePerms.forEach((action) => actions.add(action));
    }
  });

  return Array.from(actions).sort();
};

/**
 * Checks whether a role is an admin role.
 *
 * @param {string} role - The role to check.
 * @returns {boolean} `true` if the role is Admin.
 */
export const isAdmin = (role) => {
  return role === USER_ROLES.ADMIN;
};

/**
 * Checks whether a role is a manager role.
 *
 * @param {string} role - The role to check.
 * @returns {boolean} `true` if the role is Manager.
 */
export const isManager = (role) => {
  return role === USER_ROLES.MANAGER;
};

/**
 * Checks whether a role is a finance role.
 *
 * @param {string} role - The role to check.
 * @returns {boolean} `true` if the role is Finance.
 */
export const isFinance = (role) => {
  return role === USER_ROLES.FINANCE;
};

/**
 * Checks whether a role is an employee role.
 *
 * @param {string} role - The role to check.
 * @returns {boolean} `true` if the role is Employee.
 */
export const isEmployee = (role) => {
  return role === USER_ROLES.EMPLOYEE;
};

/**
 * Checks whether a role can approve expenses (Manager, Finance, or Admin).
 *
 * @param {string} role - The role to check.
 * @returns {boolean} `true` if the role can approve expenses.
 */
export const canApproveExpenses = (role) => {
  return hasPermission(role, 'expenses', 'approve');
};

/**
 * Checks whether a role can manage configuration (Admin only).
 *
 * @param {string} role - The role to check.
 * @returns {boolean} `true` if the role can manage configuration.
 */
export const canManageConfig = (role) => {
  return hasPermission(role, 'categories', 'manage');
};