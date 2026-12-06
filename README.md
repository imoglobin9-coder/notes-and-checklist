# Memo — Full-stack Notes & Checklist

This package contains the frontend, Supabase authentication integration, PostgreSQL schema, Row Level Security policies, and Netlify deployment configuration.

## Stack
- Vite + vanilla JavaScript
- Supabase Auth
- Supabase PostgreSQL
- PostgreSQL Row Level Security (RLS)
- Netlify static hosting
- PWA manifest and service worker

## 1. Create the Supabase backend
1. Create a project at https://supabase.com/dashboard.
2. Open **SQL Editor** in your project.
3. Run the complete file `supabase/migrations/001_init.sql`.
4. Open **Project Settings → API** (or API Keys).
5. Copy the Project URL and the publishable/anon client key.

The SQL creates profiles, notes, and tasks tables, enables RLS, and restricts each account to its own records. It also adds a `due_date` field to checklist tasks and enables Supabase Realtime for notes and tasks. A profile row is created automatically after sign-up. If you already ran an earlier version of this migration, run this updated SQL file again; it safely adds the missing due-date column and enables live updates.

## 2. Configure the app locally
1. Install Node.js LTS from https://nodejs.org/.
2. Copy `.env.example` to `.env.local`.
3. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. In a terminal in this folder run:

```bash
npm install
npm run dev
```

5. Open the local URL printed by Vite.

Do not use a Supabase service-role key in the frontend. Only use the publishable/anon client key. RLS is the authorization boundary.

## 3. Configure Supabase Auth
In Supabase **Authentication → URL Configuration**:
- Set Site URL to your final Netlify URL.
- Add your local development URL (for example `http://localhost:5173`) to Redirect URLs.
- Add your deployed URL to Redirect URLs.
- For public production use, enable email confirmation and configure SMTP/custom email delivery.

If email confirmation is enabled, a new user must confirm their email before signing in. Configure a real SMTP provider for reliable production delivery.

## 4. Deploy to Netlify
1. Push this project to a private GitHub repository, or upload it to your preferred Git provider.
2. In Netlify choose **Add new site → Import an existing project**.
3. Select the repository.
4. Build command: `npm run build`
5. Publish directory: `dist`
6. In Netlify **Site configuration → Environment variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Deploy the site.
8. Add your final Netlify URL to Supabase Auth URL Configuration and redeploy if needed.

Never commit `.env.local` or publish private credentials.

## 5. Verify before launch
- Register a test user and confirm the email.
- Sign in and create a note and task.
- Sign out and sign in as a second test user; verify the first user's data is not visible.
- Open the app on a second device and sign in with the same account; verify cloud data appears.
- Test profile changes, note edits/deletes, task completion, task due-date creation/editing, live updates between PC and phone, and mobile layout.
- Confirm RLS is enabled for all three tables in Supabase.

## Security notes and limitations
- The browser receives only the Supabase publishable/anon key. The service-role key must remain secret and is not needed by this frontend.
- RLS policies enforce user ownership in the database, not just in the UI.
- Use a unique password and enable email confirmation. For higher assurance, configure MFA in Supabase Auth.
- HTTPS is provided by Netlify.
- Notes and checklist tasks are stored in Supabase, so the same account can access them on a PC and a phone. Supabase Realtime refreshes notes and tasks when they change on another signed-in device. Checklist items support an optional due date that can be set when creating a task or edited later. Offline write queue/conflict resolution is not implemented.
- Do not store highly sensitive information unless you have assessed your legal, privacy, backup, and operational requirements.
- The PWA caches the app shell, not private note contents. Offline viewing/editing of cloud notes is not implemented.

## Project layout
- `src/main.js` — app and Supabase integration
- `src/style.css` — responsive interface
- `supabase/migrations/001_init.sql` — database schema, trigger, grants, RLS policies
- `public/` — PWA assets
- `netlify.toml` — build and security headers
- `.env.example` — required frontend environment variables


## Checklist editing
Each checklist item includes an edit control for changing its task name, plus an editable due-date field. Changes are saved to the signed-in user's Supabase account and are synchronized through the app's realtime subscription when other devices are online.
