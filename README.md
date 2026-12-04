# Times Sprint

A multiplication practice game for tables 0 to 9, made for Susan.

Play it at https://tron-dev88.github.io/times-sprint/

Shared scores and accounts use Supabase. The table setup is in `scores-setup.sql`; the project URL and public anon key go in `SB_URL` and `SB_KEY` near the bottom of `index.html`.

Push alerts: `sw.js` shows them, `push-setup.sql` adds the subscriptions table and a trigger on new scores, and `supabase/functions/notify-beaten` sends them (secrets VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, JWT verification off).
