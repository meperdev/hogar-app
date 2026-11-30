# Category catalog used an unknown column

**Symptom:** The household category catalog could not load from Supabase.

**Cause:** The query selected `activo`, the RPC response field, instead of the table column `activa`.

**Prevention:** The PostgREST query aliases `activa` to `activo`; the adapter checks the field through its read schema.

**PR:** Not opened.
