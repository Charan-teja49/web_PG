CREATE TABLE properties (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  data TEXT NOT NULL CHECK(json_valid(data))
);
