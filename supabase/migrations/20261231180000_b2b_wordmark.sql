-- The seller's own wordmark, for the ticket PDF: "Ghumakkars x their company".
-- A small PNG as text, made by our server from what they upload. Null until they give one:
-- the ticket then shows their company name in letters.
-- Only adds a column, so the code that is live now keeps working. Safe to run twice.
alter table public.b2b_accounts add column if not exists wordmark text
  check (wordmark is null or (wordmark like 'data:image/png;base64,%' and length(wordmark) < 1000000));
