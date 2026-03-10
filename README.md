# SafeHood

Community Safety & Incident Reporter — your neighborhood, safer together.

## What is SafeHood?

SafeHood is a web app that lets communities report and track local hazards and incidents. Report a pothole, flag suspicious activity, and watch your community come together to resolve issues.

## Features

- **Report Hazards & Incidents** — potholes, broken lights, flooding, theft, vandalism, and more
- **Interactive Map** — Leaflet.js map with color-coded markers and filters
- **GPS Location** — automatic location capture when submitting reports
- **Community Updates** — neighbors can confirm issues and add updates
- **Status Tracking** — reported → in progress → resolved
- **Upvote System** — confirm issues to prioritize them
- **QR Codes** — generate shareable QR codes for report locations
- **Auth** — Supabase email/password authentication
- **Dark / Light Mode** — toggle between themes, persists across sessions
- **Search** — search reports by title, description, or category in real time
- **Sort Options** — sort by newest, oldest, severity, most upvotes, or nearest
- **Image Lightbox** — click report photos to view full-screen with zoom
- **Mobile-First** — fully responsive design

## Tech Stack

- Vanilla JavaScript (no frameworks)
- Supabase (PostgreSQL + Auth)
- Leaflet.js (maps)
- Font Awesome (icons)
- QRServer API (QR codes)

## Setup

1. Create a Supabase project
2. Run `DATABASE_SCHEMA.sql` in the Supabase SQL Editor
3. Update `CONFIG` in `app.js` with your Supabase URL and anon key
4. Serve `index.html` (any static server works)

## Database

Three tables:

- `reports` — hazard/incident reports with location, severity, status
- `report_updates` — community updates and confirmations
- `report_upvotes` — unique upvotes per user per report

See `DATABASE_SCHEMA.sql` for full schema with RLS policies.
