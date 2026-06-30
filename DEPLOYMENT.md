# Deployment Guide

This document describes how to deploy the Enterprise Expense Tracker application to Vercel and other static hosting platforms.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Build Configuration](#build-configuration)
- [Environment Variables](#environment-variables)
- [Vercel Deployment](#vercel-deployment)
- [CI/CD Notes](#cicd-notes)
- [Other Static Hosts](#other-static-hosts)
- [Browser Compatibility](#browser-compatibility)
- [Troubleshooting](#troubleshooting)

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- npm v9 or later (ships with Node.js)
- A [Vercel](https://vercel.com/) account (for Vercel deployment)
- Git repository connected to Vercel (recommended)

## Build Configuration

| Setting | Value |
|---|---|
| **Build command** | `npm run build` |
| **Output directory** | `dist` |
| **Install command** | `npm install` |
| **Framework preset** | Vite |
| **Node.js version** | 18.x or later |

The build process uses [Vite 6](https://vitejs.dev/) to bundle the React application into static assets. The production build is written to the `dist/` directory and includes:

- Minified JavaScript bundles with code splitting
- Optimised CSS
- Source maps (enabled by default in `vite.config.js`)
- Static assets from the `public/` directory

To create a production build locally:

```bash
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## Environment Variables

The application uses a single optional environment variable. All Vite environment variables must be prefixed with `VITE_` to be exposed to the client-side bundle.

| Variable | Required | Default | Description |
|---|---|---|---|
| `VITE_APP_TITLE` | No | `Enterprise Expense Tracker` | Application title displayed in the UI |

### Setting Environment Variables

1. **Local development**: Copy `.env.example` to `.env` and update values as needed.

   ```bash
   cp .env.example .env
   ```

2. **Vercel**: Add environment variables in the Vercel dashboard under **Project Settings → Environment Variables**. Variables can be scoped to Production, Preview, and Development environments.

3. **Other platforms**: Set environment variables according to the platform's documentation. Ensure they are available at build time (not runtime), as Vite inlines them during the build.

> **Note:** This is a fully client-side application. All data is persisted in the browser's `localStorage`. No server-side environment variables, API keys, or database connection strings are required.

## Vercel Deployment

### Automatic Deployment (Recommended)

1. **Import the repository** in the [Vercel dashboard](https://vercel.com/dashboard):
   - Click **Add New → Project**
   - Select the Git repository containing the application
   - Vercel will auto-detect the Vite framework

2. **Configure the project**:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`

3. **Set environment variables** (optional):
   - Navigate to **Project Settings → Environment Variables**
   - Add `VITE_APP_TITLE` if you want to customise the application title

4. **Deploy**:
   - Click **Deploy**
   - Vercel will install dependencies, run the build, and deploy the `dist/` directory

### SPA Rewrites

The repository includes a `vercel.json` configuration file that handles client-side routing rewrites. This ensures that all routes (e.g. `/dashboard`, `/expenses/exp-001`) serve `index.html` so that React Router can handle navigation.

```json
{
  "rewrites": [
    {
      "source": "/((?!assets/).*)",
      "destination": "/index.html"
    }
  ]
}
```

This rewrite rule:
- Matches all paths **except** those starting with `assets/` (Vite's default static asset directory)
- Redirects matched paths to `index.html`
- Allows React Router v7 to handle all client-side routing

> **Important:** Do not remove or modify `vercel.json` unless you understand the impact on client-side routing. Without these rewrites, direct navigation to any route other than `/` will return a 404 error.

### Automatic Deployments

When connected to a Git repository, Vercel automatically deploys:

- **Production deployments** on pushes to the `main` (or `master`) branch
- **Preview deployments** on pull requests and pushes to other branches

Each preview deployment gets a unique URL for testing before merging.

### Custom Domain

To add a custom domain:

1. Navigate to **Project Settings → Domains**
2. Add your domain (e.g. `expenses.yourcompany.com`)
3. Configure DNS records as instructed by Vercel
4. Vercel automatically provisions SSL certificates

## CI/CD Notes

### Running Tests Before Deployment

It is recommended to run the test suite before deploying. You can configure this in your CI/CD pipeline or as a Vercel build step.

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage
```

### Vercel Build Pipeline

The default Vercel build pipeline executes:

1. `npm install` — installs all dependencies
2. `npm run build` — creates the production build in `dist/`

To add a test step before the build, you can modify the build command in Vercel's project settings:

```
npm test && npm run build
```

Alternatively, update the `build` script in `package.json`:

```json
{
  "scripts": {
    "build": "vite build",
    "build:ci": "vitest run && vite build"
  }
}
```

Then set the Vercel build command to `npm run build:ci`.

### Branch Protection

For production deployments, consider:

- Requiring pull request reviews before merging to `main`
- Requiring status checks (tests) to pass before merging
- Using Vercel's preview deployments for review

### Build Caching

Vercel automatically caches `node_modules` between builds to speed up deployments. No additional configuration is required.

## Other Static Hosts

The application can be deployed to any static file hosting platform. The key requirement is configuring a **catch-all rewrite** so that all paths serve `index.html` (required for client-side routing with React Router).

### Netlify

Create a `_redirects` file in the `public/` directory:

```
/*    /index.html   200
```

Or create a `netlify.toml` in the project root:

```toml
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

Build settings:
- **Build command**: `npm run build`
- **Publish directory**: `dist`

### AWS S3 + CloudFront

1. Build the application: `npm run build`
2. Upload the `dist/` directory to an S3 bucket configured for static website hosting
3. Configure CloudFront with a custom error response:
   - **HTTP Error Code**: 403 and 404
   - **Response Page Path**: `/index.html`
   - **HTTP Response Code**: 200

### Nginx

```nginx
server {
    listen 80;
    server_name expenses.yourcompany.com;
    root /var/www/expense-tracker/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

### Apache

Create a `.htaccess` file in the `dist/` directory:

```apache
RewriteEngine On
RewriteBase /
RewriteRule ^index\.html$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.html [L]
```

### Docker

```dockerfile
FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### serve (Quick Local Preview)

```bash
npx serve dist -s
```

The `-s` flag enables SPA mode, which rewrites all routes to `index.html`.

## Browser Compatibility

The application targets **modern evergreen browsers**. The following browsers are supported:

| Browser | Minimum Version |
|---|---|
| Google Chrome | 90+ |
| Mozilla Firefox | 90+ |
| Apple Safari | 15+ |
| Microsoft Edge | 90+ |

### Requirements

- **JavaScript**: ES2020+ features are used (optional chaining, nullish coalescing, dynamic imports)
- **CSS**: Modern CSS features including CSS custom properties, flexbox, and grid
- **localStorage**: Must be available and enabled. The application stores all data (users, claims, audit logs, notifications, receipts) in `localStorage`. If `localStorage` is disabled or unavailable, the application will not function correctly.
- **Cookies**: Not required. The application does not use cookies for authentication or session management.

### Known Limitations

- **Internet Explorer**: Not supported. IE does not support ES modules, CSS custom properties, or the modern JavaScript features used by this application.
- **Private/Incognito mode**: Some browsers limit `localStorage` quota in private browsing mode. The application may not function correctly if storage quota is severely restricted.
- **Storage quota**: `localStorage` is typically limited to 5–10 MB depending on the browser. Receipt attachments are stored as base64-encoded strings, which can consume significant storage. The application includes storage quota detection and error handling.

### Reference Date

All date calculations in the application use **2026-06-30** as the reference date (defined in `src/constants.js` as `REFERENCE_DATE`). This ensures consistent behaviour across demo data and policy validation regardless of the actual current date. This is a demo application feature and would be replaced with the actual current date in a production deployment.

## Troubleshooting

### Build Failures

| Issue | Solution |
|---|---|
| `npm install` fails | Ensure Node.js v18+ is installed. Delete `node_modules` and `package-lock.json`, then run `npm install` again. |
| `vite build` fails | Check for syntax errors in source files. Run `npm test` to identify failing tests. |
| Out of memory during build | Increase Node.js memory limit: `NODE_OPTIONS=--max-old-space-size=4096 npm run build` |

### Routing Issues

| Issue | Solution |
|---|---|
| 404 on page refresh | Ensure SPA rewrites are configured. On Vercel, verify `vercel.json` is present in the repository root. |
| Blank page after deployment | Check the browser console for errors. Verify the `dist/` directory contains `index.html` and the `assets/` directory. |
| Assets not loading | Verify the base URL configuration in `vite.config.js`. The default base is `/`, which works for root-level deployments. |

### localStorage Issues

| Issue | Solution |
|---|---|
| Application shows no data | Open browser DevTools → Application → Local Storage. If empty, the mock data seeding may have failed. Clear all application storage and reload. |
| Storage quota exceeded | Receipt attachments (base64-encoded) consume significant storage. Remove unused receipts or clear application data via the admin reset function. |
| Data corruption | Use the application reset feature to restore original mock data state. This clears all localStorage keys prefixed with `eet_` and re-seeds from mock data. |

### Performance

- The application is fully client-side with no server-side rendering. Initial load time depends on the bundle size and network speed.
- Vite's code splitting ensures that only the necessary JavaScript is loaded for each route.
- The dashboard metrics cache (15-minute TTL) reduces redundant computations when navigating between pages.
- For large datasets, consider periodically clearing old audit log entries and resolved notifications to reduce `localStorage` usage.