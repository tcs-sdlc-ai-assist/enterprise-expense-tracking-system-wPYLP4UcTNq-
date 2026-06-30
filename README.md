# Enterprise Expense Tracker

A comprehensive, client-side enterprise expense tracking application built with React and Material UI. All data is persisted in localStorage with pre-provisioned demo users and mock data.

## Tech Stack

- **Framework:** [React 18](https://react.dev/) with [Vite 6](https://vitejs.dev/)
- **UI Library:** [Material UI (MUI) v6](https://mui.com/) with Emotion styling
- **Charts:** [Recharts 2](https://recharts.org/)
- **Routing:** [React Router v7](https://reactrouter.com/)
- **Date Handling:** [Day.js](https://day.js.org/)
- **Export:** [SheetJS (xlsx)](https://sheetjs.com/) + [FileSaver.js](https://github.com/eligrey/FileSaver.js/)
- **IDs:** [uuid](https://github.com/uuidjs/uuid)
- **Testing:** [Vitest](https://vitest.dev/) + [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)
- **Language:** JavaScript (JSX)

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- npm v9 or later (ships with Node.js)

## Getting Started

1. **Clone the repository**

   ```bash
   git clone <repository-url>
   cd enterprise-expense-tracker
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment variables** (optional)

   ```bash
   cp .env.example .env
   ```

   The only variable is `VITE_APP_TITLE`, which defaults to `Enterprise Expense Tracker`.

4. **Start the development server**

   ```bash
   npm run dev
   ```

   The application opens at [http://localhost:3000](http://localhost:3000).

5. **Build for production**

   ```bash
   npm run build
   ```

   Output is written to the `dist/` directory.

6. **Preview the production build**

   ```bash
   npm run preview
   ```

## Available Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the Vite development server on port 3000 |
| `npm run build` | Create an optimised production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run all tests once with Vitest |
| `npm run test:watch` | Run tests in watch mode |
| `npm run test:coverage` | Run tests with code coverage report |

## Demo Credentials

No sign-up flow is provided. Select a pre-provisioned user from the login page dropdown. Password is not validated in demo mode (any value is accepted).

| Name | Email | Role | Department |
|---|---|---|---|
| John Doe | john.doe@company.com | Employee | Engineering |
| Jane Smith | jane.smith@company.com | Manager | Engineering |
| Alice Wong | alice.wong@company.com | Finance | Finance |
| Bob Martinez | bob.admin@company.com | Admin | IT |
| Carol Lee | carol.lee@company.com | Employee | Marketing |
| David Chen | david.chen@company.com | Manager | Marketing |

## User Roles & Permissions

### Employee
- Create, edit, submit, and cancel own expense claims
- Upload and manage receipts on own claims
- View own claims, dashboard, and audit log entries for own claims

### Manager
- All Employee permissions
- Approve, reject, request clarification, and return claims in their department
- View approval queue, finance review queue, and full audit log
- Export claims data (CSV / Excel)

### Finance
- View all claims across the organisation
- Approve, reject, and return claims pending finance review
- Process reimbursements
- Manage department budgets
- Export claims data (CSV / Excel)

### Admin
- Full access to all features
- Delete draft and cancelled claims
- Manage expense categories, policy rules, approval routing, and user roles
- View and resolve routing exceptions
- Full audit log access with export

## Folder Structure

```
enterprise-expense-tracker/
├── public/                     # Static assets
├── src/
│   ├── components/
│   │   ├── common/             # Reusable UI components
│   │   │   ├── ConfirmDialog.jsx
│   │   │   ├── DataTable.jsx
│   │   │   ├── FilterBar.jsx
│   │   │   ├── NotificationBell.jsx
│   │   │   ├── ProtectedRoute.jsx
│   │   │   └── StatusChip.jsx
│   │   └── layout/
│   │       └── AppLayout.jsx   # App shell with sidebar and header
│   ├── contexts/
│   │   ├── AuthContext.jsx     # Authentication state provider
│   │   └── NotificationContext.jsx
│   ├── data/
│   │   └── mockData.js        # Seed data (users, claims, audit log, etc.)
│   ├── pages/
│   │   ├── LoginPage.jsx
│   │   ├── admin/
│   │   │   ├── AdminPage.jsx
│   │   │   ├── ApprovalRoutingManagement.jsx
│   │   │   ├── CategoryManagement.jsx
│   │   │   ├── PolicyRuleManagement.jsx
│   │   │   ├── RoutingExceptions.jsx
│   │   │   └── UserRoleManagement.jsx
│   │   ├── approvals/
│   │   │   └── ApprovalQueuePage.jsx
│   │   ├── audit/
│   │   │   └── AuditLogPage.jsx
│   │   ├── claims/
│   │   │   ├── ClaimDetailPage.jsx
│   │   │   ├── ClaimFormPage.jsx
│   │   │   └── ClaimListPage.jsx
│   │   ├── dashboard/
│   │   │   └── DashboardPage.jsx
│   │   └── finance/
│   │       └── FinanceReviewPage.jsx
│   ├── services/
│   │   ├── accessControlService.js   # RBAC permission checks
│   │   ├── approvalService.js        # Approval workflow & routing
│   │   ├── auditService.js           # Immutable audit trail
│   │   ├── claimService.js           # Expense claim CRUD
│   │   ├── configService.js          # Admin configuration CRUD
│   │   ├── dashboardService.js       # Dashboard metrics & caching
│   │   ├── exportService.js          # CSV / Excel export
│   │   ├── financeService.js         # Finance review queue
│   │   ├── notificationService.js    # In-app notifications
│   │   ├── policyService.js          # Policy validation engine
│   │   ├── receiptService.js         # Receipt upload & management
│   │   └── storageService.js         # localStorage abstraction
│   ├── theme/
│   │   └── AppTheme.jsx       # MUI theme configuration
│   ├── App.jsx                # Root component with providers
│   ├── constants.js           # Application-wide constants
│   ├── index.css              # Global CSS reset and custom properties
│   ├── main.jsx               # Application entry point
│   ├── router.jsx             # Route definitions
│   └── setupTests.js          # Test setup (jest-dom)
├── .env.example
├── .gitignore
├── CHANGELOG.md
├── index.html
├── package.json
├── vercel.json
├── vite.config.js
└── vitest.config.js
```

## Features

### Expense Claim CRUD
- Create claims with title, amount, currency, category, expense date, cost centre, project code, merchant, business purpose, tax amount, description, and notes
- Save as Draft or Submit for approval with full field validation
- Edit claims in Draft, Returned for Correction, or Clarification Required statuses
- Delete Draft and Cancelled claims (Admin only)
- Mileage category with automatic amount calculation

### Receipt Upload
- Drag-and-drop and file browser attachment
- Supported types: JPEG, PNG, GIF, WebP, PDF (max 5 MB)
- File type and size validation before upload
- Receipt preview (images and PDFs) and download
- Multiple receipts per claim with individual removal
- Base64 encoding with localStorage persistence

### Policy Validation
- Real-time validation during claim creation and editing
- Receipt requirement enforcement by category and amount threshold ($25)
- Category amount limit validation with soft exception (justification required)
- Daily meal limit validation ($75 per person)
- Submission deadline enforcement (90 days)
- Future expense date prevention
- Inactive category detection
- Manager approval threshold warning ($500)
- Finance review threshold warning ($2,000)
- Mileage amount mismatch detection ($0.67/mile)
- Policy guidance panel with category-specific rules

### Approval Workflow
- Configurable routing rules with conditions (category, department, cost centre, amount range)
- Multi-level approval sequences (Manager → Finance)
- Auto-approve for low-value claims (under $25)
- Manager approval queue filtered by department
- Finance review queue with bulk approve, return, and reject
- Request clarification and return for correction actions with reason dialog
- Escalation detection (2-day warning, 5-day critical)
- Overdue claim indicators

### Finance Review
- Dedicated finance queue with filtering by department, category, amount range, and exception flag
- Individual and bulk approve, return, and reject actions
- Queue statistics (total pending, total amount, by department, by category, exceptions)
- CSV and Excel export (Finance, Manager, and Admin roles)

### Dashboard
- Role-aware metric cards: total claims, total amount, pending approvals, overdue claims, policy exceptions, finance queue volume
- Claims by category bar chart (count and amount)
- Claims by status pie chart with colour-coded segments
- Claims by department bar chart (Finance and Admin roles)
- Summary chips and average claim amount
- Recent claims count (last 7 days)
- Quick action buttons
- Filterable by department, cost centre, category, and date range
- In-memory metrics cache with 15-minute TTL

### Audit Trail
- Immutable log for all claim actions
- Filterable table by date range, actor, and action type
- Claim detail page includes full timeline with action-specific icons and status transition chips
- Role-based visibility (employees see only own claim logs)

### Admin Configuration
- Category Management: add, edit, deactivate, reactivate
- Policy Rule Management: add, edit, deactivate, reactivate (receipt threshold, approval threshold, finance review threshold, daily limit, submission deadline, mileage rate)
- Approval Routing Management: add, edit, deactivate, reactivate with multi-level step sequences and drag-to-reorder
- User Role Management: view all users, edit role, department, cost centre, and reporting manager with confirmation dialog and role change history
- Routing Exceptions: view unresolved and resolved exceptions, manually assign approver, resolve with notes

### Notifications
- Bell icon with unread badge count
- Notification types: submitted, approved, rejected, returned, clarification requested, reimbursement complete, comment added, budget warning, budget exceeded
- Popover dropdown with type-specific icons, messages, and relative timestamps
- Mark individual or all as read, clear all
- Automatic generation on workflow status changes
- Polling from localStorage every 30 seconds

### Data Persistence
- All data persisted in localStorage with JSON serialisation
- Mock data seeding on first load (6 users, 15 claims, 19 audit log entries, 7 comments, 9 notifications, 2 budgets, 6 policy rules, 4 routing rules)
- Data version tracking and migration support
- Storage quota detection and error handling
- Application reset to original mock data state

## Deployment

### Vercel

The repository includes a `vercel.json` with SPA rewrites. Deploy by connecting the repository to [Vercel](https://vercel.com/):

1. Import the repository in the Vercel dashboard.
2. Framework preset: **Vite**.
3. Build command: `npm run build`.
4. Output directory: `dist`.
5. Deploy.

### Other Static Hosts

Run `npm run build` and serve the `dist/` directory with any static file server. Configure a catch-all rewrite so that all paths serve `index.html` (required for client-side routing).

Example with `serve`:

```bash
npx serve dist -s
```

## Reference Date

All date calculations in the application use **2026-06-30** as the reference date (defined in `src/constants.js` as `REFERENCE_DATE`). This ensures consistent behaviour across demo data and policy validation regardless of the actual current date.

## Browser Support

The application targets modern evergreen browsers (Chrome, Firefox, Safari, Edge). localStorage must be available and enabled.

## License

Private — All rights reserved.