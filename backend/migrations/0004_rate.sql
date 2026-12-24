-- Fixed-window counters for POST /v1/reports. window_start is epoch milliseconds.
CREATE TABLE rate (
  key          TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
);
CREATE INDEX rate_window ON rate(window_start);
