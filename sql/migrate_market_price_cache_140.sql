-- 140-tw-stock-price-sync: Cross-user market price day-cache

CREATE TABLE IF NOT EXISTS market_price_cache (
    provider TEXT NOT NULL,
    code TEXT NOT NULL,
    price REAL NOT NULL,
    as_of_date TEXT NOT NULL,
    currency TEXT NOT NULL,
    name TEXT,
    fetched_on TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (provider, code)
);
