#!/usr/bin/env bash
# Seed local demo banks/funding_locations (+ txs) + loans + portfolio + schedules
# for test@example.com and bump updated_at to Date.now() so incremental sync pulls them.
# Prefer cross-platform: `node scripts/seed-local-demo.mjs` or `yarn db:local:seed:demo`
set -euo pipefail
cd "$(dirname "$0")/.."
USER_ID="user_6bf9ea2175684f2e"
NOW=$(node -e "console.log(Date.now())")
WRANGLER=(npx wrangler d1 execute fin-tank-db --local --persist-to=.wrangler/state -c apps/web/wrangler.toml)

"${WRANGLER[@]}" --file=./sql/seed_local_demo_tanks.sql
"${WRANGLER[@]}" --file=./sql/seed_local_demo_loans_portfolio.sql
"${WRANGLER[@]}" --file=./sql/seed_local_demo_schedules.sql
"${WRANGLER[@]}" --command \
  "UPDATE banks SET updated_at=$NOW WHERE user_id='$USER_ID';
   UPDATE funding_locations SET updated_at=$NOW WHERE user_id='$USER_ID';
   UPDATE tank_types SET updated_at=$NOW WHERE user_id='$USER_ID' AND id='stored_value';
   UPDATE category_groups SET updated_at=$NOW WHERE user_id='$USER_ID' AND (id LIKE 'group_seed_%');
   UPDATE categories SET updated_at=$NOW WHERE user_id='$USER_ID' AND (id LIKE 'cat_seed_%');
   UPDATE transactions SET updated_at=$NOW WHERE user_id='$USER_ID' AND id LIKE 'seed_demo_%';
   UPDATE loans SET updated_at=$NOW WHERE user_id='$USER_ID' AND id LIKE 'loan_seed_%';
   UPDATE loan_rate_periods SET updated_at=$NOW WHERE user_id='$USER_ID' AND id LIKE 'loanrate_seed_%';
   UPDATE instruments SET updated_at=$NOW, last_price_at=$NOW WHERE user_id='$USER_ID' AND id LIKE 'inst_seed_%';
   UPDATE positions SET updated_at=$NOW WHERE user_id='$USER_ID' AND id LIKE 'pos_inst_seed_%';
   UPDATE schedules SET updated_at=$NOW WHERE user_id='$USER_ID' AND id LIKE 'sched_seed_%';"

echo "Seeded funding demo + loans/portfolio/schedules for $USER_ID (updated_at=$NOW) — login as test@example.com and sync again."
