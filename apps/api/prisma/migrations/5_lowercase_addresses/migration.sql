-- Addresses of the mail domain are stored in lower case from now on. Which of two
-- aliases that differ only in case keeps the address is for the operator to see
-- first, so the update stops for them. The older one is named first and keeps it.
DO $$
DECLARE
  duplicates text;
BEGIN
  SELECT string_agg(name || ' (ids, oldest first: ' || ids || ')', '; ') INTO duplicates
  FROM (
    SELECT lower("address") AS name, string_agg("id", ', ' ORDER BY "createdAt") AS ids
    FROM "Alias" GROUP BY 1 HAVING count(*) > 1
  ) d;

  IF duplicates IS NOT NULL THEN
    RAISE EXCEPTION 'Aliases that differ only in upper and lower case: %. Rename all but the oldest of each, then update again (see CHANGELOG.md).', duplicates;
  END IF;
END $$;

UPDATE "Alias" SET "address" = lower("address") WHERE "address" <> lower("address");

-- Only the names that were ever taken: of several spellings the oldest one is enough.
DELETE FROM "UsedAddress" a USING "UsedAddress" b
WHERE lower(a."address") = lower(b."address") AND (a."createdAt", a."id") > (b."createdAt", b."id");

UPDATE "UsedAddress" SET "address" = lower("address") WHERE "address" <> lower("address");
