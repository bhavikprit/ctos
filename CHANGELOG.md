# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added
- **Demo without a backend** — The web app runs on sample data in the browser when no API is available, with the same rules as the API and a reset button
- **Transfer workflow, start to finish** — Next-step panel, opening/current/closing tank readings, ship's figures, two-party signatures on the checklist and the certificate, and a three-way reconciliation that has to be explained outside ±0.5%
- **Vessel calls** — Mark a ship arrived, berthed or departed, allocate a tank to a parcel and set up its transfer from there
- **API** — `PUT /isgott/:id/items/:itemId`, `POST /isgott/:id/sign`, `POST /transfers/:id/certificate`, `POST /certificates/:id/sign` and `GET /activity`, which the web app called but the API did not have
- Tests for the transfer rules (`npm test` in `apps/api`)

### Changed
- Dashboard, berths, products, diagram, activity and terminals pages show live records instead of fixed examples
- Reports, settings, safety data sheets and notifications are marked as previews
- The API only starts pumping after a complete, co-signed ISGOTT checklist (when a ship is involved) and an opening tank reading, and only closes a transfer when its final figures are in and any gap is explained
- The API works out the variance from the recorded readings instead of trusting the figures in the request
- Pages work on phones

### Fixed
- Products, berths and terminals could be read and changed through the API without signing in
- The API type-check failed with the installed Express types
- The seed sent methanol into a tank that is not approved for it

### Removed
- Buttons and columns without any function or data behind them: add and edit product, UN/CAS numbers and stock on the products page, export on the activity page, delete on the terminals pages

## [0.1.0] — 2026-03-13

### Added

#### Frontend (21 pages)
- **Login** — Role-selector cards with offline fallback (works without backend)
- **Dashboard** — Stat cards, active transfers, event timeline, mini tank farm, quick actions
- **Vessel Calls** — List with search, vessel detail with parcels, new vessel form
- **Transfers** — List with status badges, transfer detail (9-state machine, operational controls, event timeline), new transfer form
- **Transfer Sub-Pages** — ISGOTT checklist (Part A/B, Y/N/NA, signatures), quantity certificate (volume table, temp correction, variance), transfer closure (3-way reconciliation)
- **Tank Farm** — Grid of tanks with fill gauges, HLA/HHLA alarms, clickable to detail
- **Tank Detail** — Visual fill level gauge with markers, specs, compatible products, allocation, readings, alarms
- **Terminal Diagram** — CSS-based berth → pump → tank visualization with active flow indicators
- **Reports** — 6 report types with category filters, generate/download actions
- **Notifications** — Severity-based notifications with read/unread filter, mark-read, dismiss
- **Settings** — Terminal config, users & roles, notification toggles, appearance preferences

#### Backend API
- Express + TypeScript API with Prisma ORM
- JWT authentication with role-based access control (6 roles)
- Vessel calls, parcels, tanks, and transfers CRUD
- Transfer state machine with 9 states and valid transitions
- ISGOTT checklist, ullage readings, variance, closure endpoints
- Event logging, communication log, quantity certificates
- Seed script with demo data (12 tanks, 3 berths, 6 users, 2 vessels)

#### Infrastructure
- Monorepo (pnpm + Turborepo)
- Prisma schema with 25+ models
- Open-source licensing (MIT), README, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, PR template, issue templates
- Vercel deployment configuration
- `.env.example` files for frontend and backend

#### UI Components
- Button (8 CVA variants), Badge (12 variants), Card, Input
- Collapsible sidebar with 7 navigation items
- Dark theme sidebar, clean content area, notification bell
