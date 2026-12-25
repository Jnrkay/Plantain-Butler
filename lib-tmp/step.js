// TEMPORARY. Backs up every table, adds the v6 tables, and cancels everything if any existing row changed.
export const BACKUP = 'backup_20261225_texts'
const id = (s) => `"${s.replace(/"/g, '""')}"`
export async function look(c) {
  const q = async (s) => (await c.query(s)).rows
  const tables = (await q(`select tablename t from pg_tables where schemaname='public' order by 1`)).map((r) => r.t), counts = {}
  for (const t of tables) counts[t] = Number((await q(`select count(*) n from public.${id(t)}`))[0].n)
  const has = (await q(`select 1 from pg_namespace where nspname='${BACKUP}'`)).length > 0
  return { counts, backup: has, upgraded: tables.includes('inbox') }
}
export async function step(c, sql) {
  const q = async (s) => (await c.query(s)).rows
  await c.query('begin'); await c.query(`set local lock_timeout='8s'`); await c.query(`set local statement_timeout='45s'`)
  try {
    const before = await look(c)
    if (before.backup || before.upgraded) throw new Error('already run')
    const tables = Object.keys(before.counts), cols = {}
    for (const t of tables) cols[t] = (await q(`select column_name n from information_schema.columns where table_schema='public' and table_name='${t}' order by ordinal_position`)).map((r) => id(r.n)).join(',')
    // Nobody can write between the copy and the check
    await c.query(`lock table ${tables.map((t) => `public.${id(t)}`).join(',')} in share row exclusive mode`)
    const print = async (schema, t) => (await q(`select count(*)::int n, md5(coalesce(string_agg(x, '|' order by x), '')) h from (select md5(r::text) x from (select ${cols[t]} from ${schema}.${id(t)}) r) s`))[0]
    const was = {}
    for (const t of tables) was[t] = await print('public', t)
    await c.query(`create schema ${BACKUP}`)
    for (const t of tables) await c.query(`create table ${BACKUP}.${id(t)} as select * from public.${id(t)}`)
    await c.query(`create table ${BACKUP}._functions as select p.proname, pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'`)
    await c.query(`revoke all on schema ${BACKUP} from public, anon, authenticated`)
    await c.query(sql)
    const result = {}
    for (const t of tables) {
      const live = await print('public', t), copy = await print(BACKUP, t), ok = live.h === was[t].h && copy.h === was[t].h && live.n === was[t].n && copy.n === was[t].n
      result[t] = { rows: was[t].n, same: ok }
      if (!ok) throw new Error(`${t} changed, cancelled`)
    }
    await c.query('commit')
    await c.query(`notify pgrst, 'reload schema'`)
    const rls = await q(`select tablename t, rowsecurity r, (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=x.tablename) p from pg_tables x where schemaname='public' order by 1`)
    const open = await q(`select count(*)::int n from information_schema.role_table_grants where grantee='anon' and table_name in ('text_links','text_sources','inbox','text_rules')`)
    return { done: true, existing: result, tables: Object.fromEntries(rls.map((r) => [r.t, `${r.r ? 'locked' : 'OPEN'}, ${r.p} rules`])), signedOutGrants: open[0].n, internalOpen: (await q(`select has_function_privilege('anon','public.keep_text(uuid,text,jsonb)','execute') or has_function_privilege('authenticated','public.keep_text(uuid,text,jsonb)','execute') x`))[0].x }
  } catch (e) { await c.query('rollback').catch(() => {}); return { done: false, error: String(e.message).slice(0, 200) } }
}
