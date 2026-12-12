CREATE TABLE captcha_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,
  challenge_secret TEXT NOT NULL DEFAULT (lower(hex(randomblob(32)))),
  pass_secret TEXT NOT NULL DEFAULT (lower(hex(randomblob(32))))
);
--> statement-breakpoint
INSERT INTO captcha_state (id, state) VALUES (1, '{}');
