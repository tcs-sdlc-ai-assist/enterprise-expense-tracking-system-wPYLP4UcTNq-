# Changelog

All notable changes to the Enterprise Expense Tracker project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-06-30

### Added

#### Authentication & User Management
- Pre-provisioned demo login with quick-select user dropdown (no sign-up flow).
- Four user roles: Employee, Manager, Finance, and Admin.
- Role-based access control (RBAC) enforced across all routes and UI actions.
- Protected routes with automatic redirect to login for unauthenticated users.
- User session persistence via localStorage.

#### Expense Claim CRUD
- Create new expense claims with title, amount, currency, category, expense date, cost centre, project code, merchant, business purpose, tax amount, description, and notes.
- Save claims as Draft for later editing.
- Edit claims in Draft, Returned for Correction, or Clarification Required statuses.
- Delete Draft and Cancelled claims (Admin only).
- Submit claims for approval with full field validation.
- Cancel claims in any non-terminal status.
- Mileage category support with automatic amount calculation from miles and rate.

#### Receipt Upload
- Drag-and-drop and file browser receipt attachment.
- Supported file types: JPEG, PNG, GIF, WebP, and PDF.
- Maximum file size: 5 MB.
- File type and size validation before upload.
- Receipt preview (images and PDFs) and download from claim detail view.
- Multiple receipts per claim with individual removal.
- Base64 encoding and localStorage persistence for receipt content.

#### Policy Validation
- Real-time policy validation during claim creation and editing.
- Receipt requirement enforcement based on category and amount threshold ($25).
- Category amount limit validation with soft exception (justification required).
- Daily meal limit validation ($75 per person) with justification support.
- Submission deadline enforcement (90 days from expense date).
- Future expense date prevention.
- Inactive category detection and blocking.
- Manager approval threshold warning ($500).
- Finance review threshold warning ($2,000).
- Mileage amount mismatch detection against configured rate ($0.67/mile).
- Policy guidance panel with category-specific rules displayed during claim creation.
- Justification field auto-shown when policy limits are exceeded.

#### Approval Workflow
- Configurable approval routing rules with conditions (category, department, cost centre, amount range).
- Multi-level approval sequences (Manager → Finance).
- Auto-approve for low-value claims (under $25 threshold).
- Manager approval queue filtered by department.
- Finance review queue with bulk approve, return, and reject actions.
- Request clarification action with reason dialog.
- Return for correction action with reason dialog.
- Reject action with reason dialog.
- Routing exception detection when no valid approver is found.
- Escalation detection for claims pending more than 2 days (warning) and 5 days (critical).
- Overdue claim indicators in approval and finance queues.

#### Finance Review
- Dedicated finance review queue page with filtering by department, category, amount range, and exception flag.
- Individual and bulk approve, return for correction, and reject actions.
- Finance queue statistics (total pending, total amount, by department, by category, exceptions count).
- CSV and Excel export of claims data (Finance, Manager, and Admin roles).
- Export includes all required fields: claim ID, employee, amount, currency, category, cost centre, status, approver, submission date, and finance decision.

#### Dashboard
- Role-aware dashboard with key metric cards: total claims, total amount, pending approvals, overdue claims, policy exceptions, and finance queue volume.
- Claims by category bar chart (count and amount).
- Claims by status pie chart with color-coded segments.
- Claims by department bar chart (Finance and Admin roles).
- Summary chips for reimbursed, approved, rejected, draft, clarification, and returned counts.
- Average claim amount display.
- Recent claims count (last 7 days).
- Quick action buttons for creating claims, viewing approvals, and accessing finance queue.
- Filterable by department, cost centre, category, and date range.
- In-memory metrics cache with 15-minute TTL and manual refresh.

#### Audit Trail
- Immutable audit log for all claim actions: created, submitted, edited, approved, rejected, clarification requested, returned, reimbursed, cancelled, and receipt attached/removed.
- Audit log page with filterable table by date range, actor, and action type.
- Claim detail page includes full audit trail timeline with action-specific icons and status transition chips.
- Role-based audit log visibility: employees see only their own claim logs; managers, finance, and admins see all logs.
- Audit log entries include actor, action, target claim ID, previous status, new status, timestamp, and details.

#### Admin Configuration
- Admin landing page with navigation cards to all configuration sub-pages.
- Category Management: add, edit, deactivate, and reactivate expense categories with name, icon, max amount, and receipt requirement settings.
- Policy Rule Management: add, edit, deactivate, and reactivate policy rules with type (receipt threshold, approval threshold, finance review threshold, daily limit, submission deadline, mileage rate), threshold values, receipt required flag, justification required flag, and hard block vs. soft exception enforcement.
- Approval Routing Management: add, edit, deactivate, and reactivate routing rules with conditions (category, department, cost centre, amount range) and multi-level approval step sequences with drag-to-reorder.
- User Role Management: view all users, edit role assignments (Employee, Manager, Finance, Admin), update department, cost centre, and reporting manager. Role change confirmation dialog and role change history from audit log.
- Routing Exceptions: view unresolved and resolved routing exceptions with claim details, manually assign approver, resolve with notes, and view exception detail dialog.

#### Notifications
- In-app notification system with bell icon and unread badge count.
- Notification types: expense submitted, approved, rejected, returned, clarification requested, reimbursement complete, comment added, budget warning, and budget exceeded.
- Notification popover dropdown with type-specific icons, messages, and relative timestamps.
- Mark individual notifications as read.
- Mark all notifications as read.
- Clear all notifications.
- Automatic notification generation on all workflow status changes.
- Notification polling from localStorage every 30 seconds.

#### Data Persistence
- All application data persisted in localStorage with JSON serialization.
- Mock data seeding on first load with 6 users, 15 expense claims, 19 audit log entries, 7 comments, 9 notifications, 2 department budgets, 6 policy rules, 4 approval routing rules, and default application settings.
- Data version tracking and migration support.
- Storage quota detection and error handling.
- Application reset to original mock data state.

#### UI Components
- Material UI (MUI) v6 component library with enterprise blue/grey theme.
- Responsive sidebar navigation with role-based menu filtering.
- DataTable component with sorting, pagination, and row click navigation.
- FilterBar component with search, status, category, department, cost centre, date range, and amount range filters.
- StatusChip component with color-coded expense status display.
- ConfirmDialog component with warning, danger, success, and info variants.
- NotificationBell component with popover dropdown.
- ProtectedRoute component with authentication and role-based access checks.
- Recharts-based bar and pie charts on the dashboard.