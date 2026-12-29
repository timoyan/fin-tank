-- Drop shared portfolio instruments / positions / trade events.
-- Keeps portfolio_books, members, participants, invites, capital_events.
DROP TABLE IF EXISTS portfolio_events;
DROP TABLE IF EXISTS portfolio_positions;
DROP TABLE IF EXISTS portfolio_instruments;
