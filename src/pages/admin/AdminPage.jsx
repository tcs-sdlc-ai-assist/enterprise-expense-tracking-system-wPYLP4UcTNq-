import React, { useCallback } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActionArea from '@mui/material/CardActionArea';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import CategoryIcon from '@mui/icons-material/Category';
import GavelIcon from '@mui/icons-material/Gavel';
import AltRouteIcon from '@mui/icons-material/AltRoute';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import SettingsIcon from '@mui/icons-material/Settings';
import { useAuth } from '../../contexts/AuthContext.jsx';

/**
 * Admin sub-page navigation items configuration.
 * @type {Array<{label: string, path: string, icon: React.ReactElement, description: string, color: string}>}
 */
const ADMIN_NAV_ITEMS = [
  {
    label: 'Category Management',
    path: '/admin/categories',
    icon: <CategoryIcon sx={{ fontSize: 40 }} />,
    description: 'Add, edit, and deactivate expense categories. Deactivated categories are hidden from claim forms.',
    color: '#1976d2',
  },
  {
    label: 'Policy Rules',
    path: '/admin/policy-rules',
    icon: <GavelIcon sx={{ fontSize: 40 }} />,
    description: 'Configure policy rules for expense validation including limits, receipt requirements, and enforcement.',
    color: '#ed6c02',
  },
  {
    label: 'Approval Routing',
    path: '/admin/approval-routing',
    icon: <AltRouteIcon sx={{ fontSize: 40 }} />,
    description: 'Define approval routing rules with conditions and multi-level approval sequences.',
    color: '#2e7d32',
  },
  {
    label: 'User Roles',
    path: '/admin/user-roles',
    icon: <AdminPanelSettingsIcon sx={{ fontSize: 40 }} />,
    description: 'Manage user roles and assignments. Role changes affect permissions and accessible pages.',
    color: '#9c27b0',
  },
  {
    label: 'Routing Exceptions',
    path: '/admin/routing-exceptions',
    icon: <WarningAmberIcon sx={{ fontSize: 40 }} />,
    description: 'View and resolve routing exceptions where claims could not be automatically routed to an approver.',
    color: '#d32f2f',
  },
];

/**
 * AdminPage component that serves as the admin landing page.
 *
 * Renders navigation cards linking to Category Management, Policy Rules,
 * Approval Routing, User Roles, and Routing Exceptions sub-pages.
 * Only accessible to users with the Admin role.
 *
 * If the current route is a sub-page (e.g. /admin/categories), renders
 * the Outlet for the nested route instead of the landing cards.
 *
 * @returns {React.ReactElement}
 */
const AdminPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  /**
   * Determines if the current route is the admin landing page (exact /admin).
   *
   * @returns {boolean} true if on the admin landing page.
   */
  const isLandingPage = location.pathname === '/admin' || location.pathname === '/admin/';

  /**
   * Handles navigation to an admin sub-page.
   *
   * @param {string} path - The route path to navigate to.
   */
  const handleNavigate = useCallback((path) => {
    navigate(path);
  }, [navigate]);

  /**
   * Checks if a navigation item is currently active.
   *
   * @param {string} path - The navigation item path.
   * @returns {boolean} true if the item is active.
   */
  const isActive = useCallback((path) => {
    return location.pathname.startsWith(path);
  }, [location.pathname]);

  // If on a sub-page, render the nested route
  if (!isLandingPage) {
    return <Outlet />;
  }

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
          <SettingsIcon sx={{ fontSize: 32, color: 'primary.main' }} />
          <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
            Admin Configuration
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Manage expense categories, policy rules, approval routing, user roles, and routing exceptions.
          All changes take effect immediately.
        </Typography>
        {user && (
          <Chip
            label={`Logged in as ${user.firstName} ${user.lastName} (${user.role})`}
            size="small"
            variant="outlined"
            color="primary"
            sx={{ mt: 1.5 }}
          />
        )}
      </Box>

      <Divider sx={{ mb: 4 }} />

      {/* Navigation Cards */}
      <Grid container spacing={3}>
        {ADMIN_NAV_ITEMS.map((item) => (
          <Grid item xs={12} sm={6} md={4} key={item.path}>
            <Card
              elevation={1}
              sx={{
                height: '100%',
                transition: 'box-shadow 0.2s ease, transform 0.2s ease',
                '&:hover': {
                  boxShadow: 4,
                  transform: 'translateY(-2px)',
                },
                borderTop: `3px solid ${item.color}`,
              }}
            >
              <CardActionArea
                onClick={() => handleNavigate(item.path)}
                aria-label={`Navigate to ${item.label}`}
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  justifyContent: 'flex-start',
                  p: 0,
                }}
              >
                <CardContent
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    width: '100%',
                    height: '100%',
                    p: 3,
                    '&:last-child': { pb: 3 },
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 56,
                      height: 56,
                      borderRadius: 2,
                      backgroundColor: `${item.color}14`,
                      color: item.color,
                      mb: 2,
                    }}
                  >
                    {item.icon}
                  </Box>
                  <Typography
                    variant="h6"
                    component="h2"
                    sx={{
                      fontWeight: 600,
                      mb: 1,
                      fontSize: '1.05rem',
                    }}
                  >
                    {item.label}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                      lineHeight: 1.5,
                      flex: 1,
                    }}
                  >
                    {item.description}
                  </Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

export default AdminPage;