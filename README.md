# Word Smart Mastery — deployable starter

This is the source project for the Word Smart vocabulary website. It includes a responsive React interface, flashcard practice, Shuffle, pronunciation, progress analytics with a circular mastery ring, bookmarks, Study Again, custom sections, and an admin-only bulk uploader.

## Important status
This is a deployable application starter, not a live hosted website yet. Cloud accounts must be configured before sign-in, uploads, and cross-device sync work. The UI falls back to a few sample cards if no cards are uploaded.

## Setup
1. Create a Supabase project.
2. In Supabase SQL Editor, run `supabase/schema.sql`.
3. Create your first account from the app after configuring the environment.
4. In Supabase Authentication > Users, copy your account UUID. Run:
   `insert into public.profiles(id,role) values('YOUR_UUID','admin') on conflict(id) do update set role='admin';`
5. Copy `.env.example` to `.env` and fill in your Supabase Project URL and anon key.
6. Run `npm install`, then `npm run dev`.
7. Deploy the project to Vercel or another static frontend host; add the same environment variables there.

## Security
The Add Flashcards navigation is shown only to a profile with role `admin`, and the Supabase Row Level Security policies also reject card and image uploads from non-admin accounts. Do not put a Supabase service-role key in frontend environment variables.

## Upload batches
Admin pastes up to 25 words, selects exactly the same number of back-side images in matching order, chooses a book and section, then saves. Word front sides are generated from the text and pronunciation uses browser speech synthesis.

## Current limitations to finish before production
- Admin setup is a one-time manual role assignment in Supabase.
- The sample data shown without a Supabase project is for preview only.
- Full edit/delete controls for uploaded batches, removal/reassignment of custom-section cards, keyboard/swipe navigation, daily practice history, and robust duplicate-word review should be completed in the next iteration.
- Custom section card assignment is protected by a unique constraint, but production UX for choosing arbitrary subsets and returning removed cards to the available bookmark pool needs its own management screen.
