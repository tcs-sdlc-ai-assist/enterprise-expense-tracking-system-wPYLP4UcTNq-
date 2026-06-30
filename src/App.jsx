import React from 'react';
import { RouterProvider } from 'react-router-dom';
import AppTheme from './theme/AppTheme.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import { NotificationProvider } from './contexts/NotificationContext.jsx';
import router from './router.jsx';

/**
 * Root application component that wraps the router with AuthContext provider,
 * NotificationContext provider, and Material UI ThemeProvider.
 * Initializes localStorage with mock data on first load via storageService
 * (handled within AuthProvider's useEffect).
 *
 * @returns {React.ReactElement}
 */
const App = () => {
  return (
    <AppTheme>
      <AuthProvider>
        <NotificationProvider>
          <RouterProvider router={router} />
        </NotificationProvider>
      </AuthProvider>
    </AppTheme>
  );
};

export default App;