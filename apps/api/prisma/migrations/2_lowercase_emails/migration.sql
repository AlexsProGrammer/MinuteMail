-- Account addresses are stored in lower case from now on. Two accounts that differ
-- only in case cannot be merged automatically, so the update stops for them.
DO $$
DECLARE
  duplicates text;
BEGIN
  SELECT string_agg(address || ' (' || n || ' accounts)', ', ') INTO duplicates
  FROM (SELECT lower("email") AS address, count(*) AS n FROM "User" GROUP BY 1 HAVING count(*) > 1) d;

  IF duplicates IS NOT NULL THEN
    RAISE EXCEPTION 'Accounts that differ only in upper and lower case: %. Delete or rename all but one of each, then update again (see CHANGELOG.md).', duplicates;
  END IF;
END $$;

UPDATE "User" SET "email" = lower("email") WHERE "email" <> lower("email");
UPDATE "InviteToken" SET "email" = lower("email") WHERE "email" <> lower("email");
