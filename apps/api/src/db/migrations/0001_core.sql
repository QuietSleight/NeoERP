-- NeoERP core ledger schema.
-- Money is NUMERIC(18,2) rupees; application code works in integer paise.

CREATE TABLE company (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  books_from    date NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE account_group (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id           uuid NOT NULL REFERENCES company(id),
  name                 text NOT NULL,
  parent_id            uuid REFERENCES account_group(id),
  nature               text NOT NULL CHECK (nature IN ('asset','liability','income','expense')),
  affects_gross_profit boolean NOT NULL DEFAULT false,
  UNIQUE (company_id, name)
);

CREATE TABLE ledger (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id       uuid NOT NULL REFERENCES company(id),
  name             text NOT NULL,
  group_id         uuid NOT NULL REFERENCES account_group(id),
  opening_balance  numeric(18,2) NOT NULL DEFAULT 0,  -- positive = Dr
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

CREATE TABLE voucher (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id    uuid NOT NULL REFERENCES company(id),
  voucher_type  text NOT NULL,
  voucher_date  date NOT NULL,
  number        text NOT NULL,
  narration     text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, voucher_type, number)
);

CREATE TABLE voucher_line (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id  uuid NOT NULL REFERENCES voucher(id) ON DELETE CASCADE,
  line_no     int  NOT NULL,
  ledger_id   uuid NOT NULL REFERENCES ledger(id),
  amount      numeric(18,2) NOT NULL CHECK (amount <> 0),  -- positive = Dr
  UNIQUE (voucher_id, line_no)
);
CREATE INDEX voucher_line_ledger_idx ON voucher_line (ledger_id);

-- Second line of defence: every voucher's lines must sum to zero at commit.
CREATE FUNCTION check_voucher_balanced() RETURNS trigger AS $$
DECLARE
  vid uuid := COALESCE(NEW.voucher_id, OLD.voucher_id);
  total numeric;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM voucher WHERE id = vid) THEN
    RETURN NULL;  -- voucher deleted as a whole
  END IF;
  SELECT COALESCE(SUM(amount), 0) INTO total FROM voucher_line WHERE voucher_id = vid;
  IF total <> 0 THEN
    RAISE EXCEPTION 'Voucher % is unbalanced by %', vid, total USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER voucher_balanced
  AFTER INSERT OR UPDATE OR DELETE ON voucher_line
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_voucher_balanced();

-- Audit trail (Companies (Accounts) Rules): append-only, written by triggers so
-- application code cannot skip it. The app role gets no UPDATE/DELETE on it.
CREATE TABLE audit_event (
  id          bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  actor       text NOT NULL DEFAULT COALESCE(current_setting('neoerp.user', true), 'system'),
  table_name  text NOT NULL,
  row_id      uuid NOT NULL,
  action      text NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  old_row     jsonb,
  new_row     jsonb
);

CREATE FUNCTION write_audit_event() RETURNS trigger AS $$
BEGIN
  INSERT INTO audit_event (table_name, row_id, action, old_row, new_row)
  VALUES (
    TG_TABLE_NAME,
    COALESCE(NEW.id, OLD.id),
    TG_OP,
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW) END
  );
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE FUNCTION forbid_audit_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_event is append-only';
END $$ LANGUAGE plpgsql;

CREATE TRIGGER audit_event_immutable BEFORE UPDATE OR DELETE ON audit_event
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_change();

CREATE TRIGGER audit_ledger AFTER INSERT OR UPDATE OR DELETE ON ledger
  FOR EACH ROW EXECUTE FUNCTION write_audit_event();
CREATE TRIGGER audit_voucher AFTER INSERT OR UPDATE OR DELETE ON voucher
  FOR EACH ROW EXECUTE FUNCTION write_audit_event();
CREATE TRIGGER audit_voucher_line AFTER INSERT OR UPDATE OR DELETE ON voucher_line
  FOR EACH ROW EXECUTE FUNCTION write_audit_event();
CREATE TRIGGER audit_account_group AFTER INSERT OR UPDATE OR DELETE ON account_group
  FOR EACH ROW EXECUTE FUNCTION write_audit_event();

-- Domain events (outbox). The Tally exporter, notifications and future AI
-- features read from here instead of scanning business tables.
CREATE TABLE domain_event (
  id           bigserial PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT now(),
  company_id   uuid NOT NULL REFERENCES company(id),
  type         text NOT NULL,          -- e.g. 'voucher.posted', 'ledger.created'
  entity_id    uuid NOT NULL,
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX domain_event_type_idx ON domain_event (company_id, type, id);

CREATE TABLE schema_migration (
  name        text PRIMARY KEY,
  applied_at  timestamptz NOT NULL DEFAULT now()
);
