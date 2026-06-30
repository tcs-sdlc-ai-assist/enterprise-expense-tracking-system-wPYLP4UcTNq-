import React, { useState, useCallback } from 'react';
import { Outlet, useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import Badge from '@mui/material/Badge';
import Avatar from '@mui/material/Avatar';
import Tooltip from '@mui/material/Tooltip';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardIcon from '@mui/icons-material/Dashboard';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import ApprovalIcon from '@mui/icons-material/Approval';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import HistoryIcon from '@mui/icons-material/History';
import NotificationsIcon from '@mui/icons-material/Notifications';
import LogoutIcon from '@mui/icons-material/Logout';
import PersonIcon from '@mui/icons-material/Person';
import SettingsIcon from '@mui/icons-material/Settings';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useNotifications } from '../../contexts/NotificationContext.jsx';
import { canAccessRoute } from '../../services/accessControlService.js';

/**
 * Sidebar drawer width in pixels
 * @type {number}
 */
const DRAWER_WIDTH = 260;

/**
 * Navigation items configuration with role-based access
 * @type {Array<{label: string, path: string, icon: React.ReactElement}>}
 */
const NAV_ITEMS = [
  { label: 'Dashboard', path: '/dashboard', icon: <DashboardIcon /> },
  { label: 'My Claims', path: '/expenses', icon: <ReceiptLongIcon /> },
  { label: 'Approvals', path: '/approvals', icon: <ApprovalIcon /> },
  { label: 'Finance Review', path: '/reports', icon: <AccountBalanceIcon /> },
  { label: 'Admin', path: '/admin', icon: <AdminPanelSettingsIcon /> },
  { label: 'Audit Log', path: '/audit-log', icon: <HistoryIcon /> },
];

/**
 * AppLayout component providing the main application shell.
 *
 * Renders a Material UI AppBar with logo, user info, notification bell,
 * and logout button. Includes a responsive Drawer sidebar with role-based
 * navigation links. The main content area uses an Outlet for nested routes.
 *
 * @returns {React.ReactElement}
 */
const AppLayout = () => {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [drawerOpen, setDrawerOpen] = useState(!isMobile);
  const [anchorEl, setAnchorEl] = useState(null);
  const userMenuOpen = Boolean(anchorEl);

  /**
   * Toggles the sidebar drawer open/closed.
   */
  const handleDrawerToggle = useCallback(() => {
    setDrawerOpen((prev) => !prev);
  }, []);

  /**
   * Closes the sidebar drawer (used on mobile after navigation).
   */
  const handleDrawerClose = useCallback(() => {
    if (isMobile) {
      setDrawerOpen(false);
    }
  }, [isMobile]);

  /**
   * Opens the user menu.
   *
   * @param {React.MouseEvent<HTMLElement>} event - The click event.
   */
  const handleUserMenuOpen = useCallback((event) => {
    setAnchorEl(event.currentTarget);
  }, []);

  /**
   * Closes the user menu.
   */
  const handleUserMenuClose = useCallback(() => {
    setAnchorEl(null);
  }, []);

  /**
   * Handles navigation to a route and closes the drawer on mobile.
   *
   * @param {string} path - The route path to navigate to.
   */
  const handleNavigate = useCallback((path) => {
    navigate(path);
    handleDrawerClose();
  }, [navigate, handleDrawerClose]);

  /**
   * Handles user logout and redirects to login page.
   */
  const handleLogout = useCallback(() => {
    handleUserMenuClose();
    logout();
    navigate('/login', { replace: true });
  }, [logout, navigate, handleUserMenuClose]);

  /**
   * Handles navigation to profile page.
   */
  const handleProfile = useCallback(() => {
    handleUserMenuClose();
    navigate('/profile');
  }, [navigate, handleUserMenuClose]);

  /**
   * Handles navigation to settings page.
   */
  const handleSettings = useCallback(() => {
    handleUserMenuClose();
    navigate('/settings');
  }, [navigate, handleUserMenuClose]);

  /**
   * Handles navigation to notifications page.
   */
  const handleNotifications = useCallback(() => {
    navigate('/notifications');
  }, [navigate]);

  /**
   * Returns the user's initials for the avatar.
   *
   * @returns {string} The user's initials.
   */
  const getUserInitials = () => {
    if (!user) {
      return '?';
    }
    const first = user.firstName ? user.firstName.charAt(0).toUpperCase() : '';
    const last = user.lastName ? user.lastName.charAt(0).toUpperCase() : '';
    return `${first}${last}` || '?';
  };

  /**
   * Filters navigation items based on the current user's role.
   *
   * @returns {Array<Object>} Filtered navigation items.
   */
  const getFilteredNavItems = () => {
    if (!user || !user.role) {
      return [];
    }
    return NAV_ITEMS.filter((item) => canAccessRoute(user.role, item.path));
  };

  /**
   * Checks if a navigation item is currently active.
   *
   * @param {string} path - The navigation item path.
   * @returns {boolean} true if the item is active.
   */
  const isNavActive = (path) => {
    if (path === '/dashboard') {
      return location.pathname === '/' || location.pathname === '/dashboard';
    }
    return location.pathname.startsWith(path);
  };

  const filteredNavItems = getFilteredNavItems();

  const drawerContent = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      {/* Drawer header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          minHeight: 64,
        }}
      >
        <Typography
          variant="h6"
          noWrap
          sx={{
            fontWeight: 700,
            color: 'primary.main',
            fontSize: '1.1rem',
          }}
        >
          Expense Tracker
        </Typography>
        {isMobile && (
          <IconButton onClick={handleDrawerClose} size="small" aria-label="close sidebar">
            <ChevronLeftIcon />
          </IconButton>
        )}
      </Box>

      <Divider />

      {/* Navigation links */}
      <List component="nav" sx={{ flex: 1, py: 1 }}>
        {filteredNavItems.map((item) => (
          <ListItemButton
            key={item.path}
            selected={isNavActive(item.path)}
            onClick={() => handleNavigate(item.path)}
            aria-label={item.label}
            sx={{
              mx: 1,
              my: 0.25,
              borderRadius: 1,
            }}
          >
            <ListItemIcon
              sx={{
                minWidth: 40,
                color: isNavActive(item.path) ? 'primary.main' : 'text.secondary',
              }}
            >
              {item.icon}
            </ListItemIcon>
            <ListItemText
              primary={item.label}
              primaryTypographyProps={{
                fontSize: '0.875rem',
                fontWeight: isNavActive(item.path) ? 600 : 400,
                color: isNavActive(item.path) ? 'primary.main' : 'text.primary',
              }}
            />
          </ListItemButton>
        ))}
      </List>

      <Divider />

      {/* User info in drawer footer */}
      {user && (
        <Box
          sx={{
            p: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <Avatar
            sx={{
              width: 36,
              height: 36,
              fontSize: '0.875rem',
              bgcolor: 'primary.main',
            }}
          >
            {getUserInitials()}
          </Avatar>
          <Box sx={{ overflow: 'hidden' }}>
            <Typography
              variant="body2"
              noWrap
              sx={{ fontWeight: 500, lineHeight: 1.3 }}
            >
              {user.firstName} {user.lastName}
            </Typography>
            <Typography
              variant="caption"
              noWrap
              sx={{ color: 'text.secondary' }}
            >
              {user.role}
            </Typography>
          </Box>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* AppBar */}
      <AppBar
        position="fixed"
        sx={{
          zIndex: (t) => t.zIndex.drawer + 1,
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="toggle sidebar"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2 }}
          >
            <MenuIcon />
          </IconButton>

          <Typography
            variant="h6"
            noWrap
            component={RouterLink}
            to="/dashboard"
            sx={{
              flexGrow: 1,
              color: 'inherit',
              textDecoration: 'none',
              fontWeight: 700,
              '&:hover': {
                textDecoration: 'none',
              },
            }}
          >
            Enterprise Expense Tracker
          </Typography>

          {/* Notifications bell */}
          <Tooltip title="Notifications">
            <IconButton
              color="inherit"
              onClick={handleNotifications}
              aria-label={`${unreadCount} unread notifications`}
              sx={{ mr: 1 }}
            >
              <Badge badgeContent={unreadCount} color="error" max={99}>
                <NotificationsIcon />
              </Badge>
            </IconButton>
          </Tooltip>

          {/* User avatar / menu trigger */}
          <Tooltip title="Account">
            <IconButton
              onClick={handleUserMenuOpen}
              size="small"
              aria-label="account menu"
              aria-controls={userMenuOpen ? 'user-menu' : undefined}
              aria-haspopup="true"
              aria-expanded={userMenuOpen ? 'true' : undefined}
              sx={{ ml: 0.5 }}
            >
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  fontSize: '0.85rem',
                  bgcolor: 'primary.dark',
                }}
              >
                {getUserInitials()}
              </Avatar>
            </IconButton>
          </Tooltip>

          {/* User menu */}
          <Menu
            id="user-menu"
            anchorEl={anchorEl}
            open={userMenuOpen}
            onClose={handleUserMenuClose}
            onClick={handleUserMenuClose}
            slotProps={{
              paper: {
                elevation: 3,
                sx: {
                  minWidth: 180,
                  mt: 1,
                },
              },
            }}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          >
            {user && (
              <Box sx={{ px: 2, py: 1, borderBottom: 1, borderColor: 'divider' }}>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {user.firstName} {user.lastName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {user.email}
                </Typography>
              </Box>
            )}
            <MenuItem onClick={handleProfile}>
              <ListItemIcon>
                <PersonIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Profile</ListItemText>
            </MenuItem>
            <MenuItem onClick={handleSettings}>
              <ListItemIcon>
                <SettingsIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Settings</ListItemText>
            </MenuItem>
            <Divider />
            <MenuItem onClick={handleLogout}>
              <ListItemIcon>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Logout</ListItemText>
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      {/* Sidebar Drawer */}
      {isMobile ? (
        <Drawer
          variant="temporary"
          open={drawerOpen}
          onClose={handleDrawerClose}
          ModalProps={{
            keepMounted: true,
          }}
          sx={{
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH,
            },
          }}
        >
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer
          variant="persistent"
          open={drawerOpen}
          sx={{
            width: drawerOpen ? DRAWER_WIDTH : 0,
            flexShrink: 0,
            transition: (t) =>
              t.transitions.create('width', {
                easing: t.transitions.easing.sharp,
                duration: t.transitions.duration.leavingScreen,
              }),
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
              top: 64,
              height: 'calc(100% - 64px)',
              transition: (t) =>
                t.transitions.create('transform', {
                  easing: t.transitions.easing.sharp,
                  duration: t.transitions.duration.leavingScreen,
                }),
            },
          }}
        >
          {drawerContent}
        </Drawer>
      )}

      {/* Main content area */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          transition: (t) =>
            t.transitions.create('margin', {
              easing: t.transitions.easing.sharp,
              duration: t.transitions.duration.leavingScreen,
            }),
          ml: isMobile ? 0 : drawerOpen ? 0 : `-${DRAWER_WIDTH}px`,
        }}
      >
        {/* Toolbar spacer */}
        <Toolbar />

        {/* Page content */}
        <Box
          sx={{
            flexGrow: 1,
            p: 3,
            maxWidth: '100%',
            overflow: 'auto',
          }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
};

export default AppLayout;