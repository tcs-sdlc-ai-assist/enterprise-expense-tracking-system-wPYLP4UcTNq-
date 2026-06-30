import React from 'react';
import PropTypes from 'prop-types';
import { Navigate, useLocation } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { canAccessRoute } from '../../services/accessControlService.js';

/**
 * ProtectedRoute component that guards routes based on authentication
 * and role-based access control.
 *
 * - If the user is not authenticated, redirects to the login page ("/login").
 * - If the user is authenticated but lacks permission for the current route,
 *   displays an unauthorized message with a button to navigate back to the dashboard.
 * - If the user is authenticated and has permission, renders the children.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children - The child components to render if access is granted.
 * @param {string[]} [props.allowedRoles] - Optional array of roles allowed to access this route.
 *   If provided, overrides the default route-based access check.
 * @returns {React.ReactElement}
 */
const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  // While auth state is loading, render nothing to avoid flicker
  if (loading) {
    return null;
  }

  // If not authenticated, redirect to login with the intended destination
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  // Check role-based access
  let hasAccess = false;

  if (allowedRoles && Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    // Use explicit allowedRoles prop if provided
    hasAccess = allowedRoles.includes(user.role);
  } else {
    // Fall back to route-based access control
    hasAccess = canAccessRoute(user.role, location.pathname);
  }

  // If the user lacks permission, show unauthorized message
  if (!hasAccess) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '60vh',
          p: 3,
        }}
      >
        <Paper
          elevation={2}
          sx={{
            p: 4,
            maxWidth: 480,
            width: '100%',
            textAlign: 'center',
          }}
        >
          <LockOutlinedIcon
            sx={{
              fontSize: 64,
              color: 'error.main',
              mb: 2,
            }}
          />
          <Typography variant="h4" gutterBottom>
            Access Denied
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            You do not have permission to access this page. Your current role
            ({user.role}) does not have the required privileges.
          </Typography>
          <Button
            variant="contained"
            color="primary"
            href="/dashboard"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = '/dashboard';
            }}
          >
            Go to Dashboard
          </Button>
        </Paper>
      </Box>
    );
  }

  return children;
};

ProtectedRoute.propTypes = {
  children: PropTypes.node.isRequired,
  allowedRoles: PropTypes.arrayOf(PropTypes.string),
};

ProtectedRoute.defaultProps = {
  allowedRoles: undefined,
};

export default ProtectedRoute;