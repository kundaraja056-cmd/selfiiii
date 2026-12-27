# Supabase Setup for My Digital Wardrobe (Phase 1, Phase 2 & Phase 3)

1. Create a new Supabase project at https://supabase.com/dashboard.
2. Open **SQL Editor** and execute migrations in order:
   - `supabase/migrations/0001_phase1_foundation.sql` (Foundation tables, private bucket `wardrobe-private`, RLS).
   - `supabase/migrations/0002_phase2_ai_stylist.sql` (Structured style profile fields, `appearance_analyses`, `style_recommendations`, `stylist_messages`, RLS).
   - `supabase/migrations/0003_phase3_virtual_tryon.sql` (Virtual Try-On monthly budget & resolution settings, `tryon_jobs` table, RLS).
   - `supabase/migrations/0004_phase4_shopping_agent.sql` (Product evaluations, comparisons, fashion inspirations, weekly digests, priority fields, RLS).
   - `supabase/migrations/0005_beginner_style_discovery.sql` (Beginner onboarding answers, preference provenance `confirmed` vs `ai_suggested`, `style_discovery_directions`, RLS).
3. Configure **Authentication**:
   - Under **Authentication → Providers → Email**, enable **Email** (Magic Link / OTP).
   - Under **Authentication → Sign In / Providers** (or **Settings**), disable **Allow new users to sign up** after creating your single owner user.
   - Add `<NEXT_PUBLIC_SITE_URL>/auth/callback` to **Authentication → URL Configuration → Redirect URLs**.
4. Set environment variables in `.env.local` (and Vercel Project Settings):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - `SUPABASE_SERVICE_ROLE_KEY` (optional, server-only)
   - `OWNER_EMAIL` (server-only single-owner email)
   - `NEXT_PUBLIC_SITE_URL`
   - `GEMINI_API_KEY` (server-only Google Gemini API key for Phase 2 features)
   - `GEMINI_MODEL` (optional, defaults to `gemini-helium`; supported: `gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`)
   - `TRYON_PROVIDER` (optional Phase 3 provider selector: `fal_vton`, `fal_fashn`, `fal_kling`, `fashn_direct`, `replicate_idm_vton`)
   - `FAL_KEY` / `FASHN_API_KEY` / `REPLICATE_API_TOKEN` (server-only credential for the approved Phase 3 try-on provider)
