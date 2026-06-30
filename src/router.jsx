import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/dashboard/DashboardPage.jsx';
import ClaimListPage from './pages/claims/ClaimListPage.jsx';
import ClaimFormPage from './pages/claims/ClaimFormPage.jsx';
import ClaimDetailPage from './pages/claims/ClaimDetailPage.jsx';
import ApprovalQueuePage from './pages/approvals/ApprovalQueuePage.jsx';
import FinanceReviewPage from './pages/finance/FinanceReviewPage.jsx';
import AuditLogPage from './pages/audit/AuditLogPage.jsx';
import AdminPage from './pages/admin/AdminPage.jsx';
import CategoryManagement from './pages/admin/CategoryManagement.jsx';
import PolicyRuleManagement from './pages/admin/PolicyRuleManagement.jsx';
import ApprovalRoutingManagement from './pages/admin/ApprovalRoutingManagement.jsx';
import UserRoleManagement from './pages/admin/UserRoleManagement.jsx';
import RoutingExceptions from './pages/admin/RoutingExceptions.jsx';
import { USER_ROLES } from './constants.js';

const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <Navigate to="/dashboard" replace />,
      },
      {
        path: 'dashboard',
        element: <DashboardPage />,
      },
      {
        path: 'expenses',
        element: <ClaimListPage />,
      },
      {
        path: 'expenses/new',
        element: (
          <ProtectedRoute allowedRoles={[USER_ROLES.EMPLOYEE, USER_ROLES.MANAGER, USER_ROLES.ADMIN]}>
            <ClaimFormPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'expenses/:id',
        element: <ClaimDetailPage />,
      },
      {
        path: 'approvals',
        element: (
          <ProtectedRoute allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN]}>
            <ApprovalQueuePage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'reports',
        element: (
          <ProtectedRoute allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN]}>
            <FinanceReviewPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'audit-log',
        element: (
          <ProtectedRoute allowedRoles={[USER_ROLES.MANAGER, USER_ROLES.FINANCE, USER_ROLES.ADMIN]}>
            <AuditLogPage />
          </ProtectedRoute>
        ),
      },
      {
        path: 'admin',
        element: (
          <ProtectedRoute allowedRoles={[USER_ROLES.ADMIN]}>
            <AdminPage />
          </ProtectedRoute>
        ),
        children: [
          {
            path: 'categories',
            element: <CategoryManagement />,
          },
          {
            path: 'policy-rules',
            element: <PolicyRuleManagement />,
          },
          {
            path: 'approval-routing',
            element: <ApprovalRoutingManagement />,
          },
          {
            path: 'user-roles',
            element: <UserRoleManagement />,
          },
          {
            path: 'routing-exceptions',
            element: <RoutingExceptions />,
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/dashboard" replace />,
  },
]);

export default router;