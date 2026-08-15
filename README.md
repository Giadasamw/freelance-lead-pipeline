# freelance-lead-pipeline

This is a [Next.js](https://nextjs.org) project bootstrapped with [v0](https://v0.app).

## Built with v0

This repository is linked to a [v0](https://v0.app) project. You can continue developing by visiting the link below -- start new chats to make changes, and v0 will push commits directly to this repo. Every merge to `main` will automatically deploy.

[Continue working on v0 →](https://v0.app/chat/projects/prj_X8M2vAhSd3ZnlcPn9LRohUUPENYO)

## Database setup

The dashboard reads every lead, hunt, and target from Postgres on each request,
so the database must exist **and** have its tables before the page can render.

1. Set `DATABASE_URL` (locally in `.env.local`, and in the Vercel project's
   environment variables for Production).
2. Create the tables:

   ```bash
   pnpm db:setup
   ```

   This applies `lib/db/migrations/*.sql`. It is safe to re-run.

If either step is missing, the dashboard renders a setup notice explaining what
to fix instead of failing with a server error.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.
- [v0 Documentation](https://v0.app/docs) - learn about v0 and how to use it.
