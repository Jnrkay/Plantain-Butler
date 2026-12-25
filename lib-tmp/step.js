// TEMPORARY. Backs up every table, adds the v7 functions, and cancels everything if any existing row changed.
export const BACKUP = 'backup_20261225_accounts'
const id = (s) => `"${s.replace(/"/g, '""')}"`
export async function look(c) {
  const q = async (s) => (await c.query(s)).rows
  const tables = (await q(`select tablename t from pg_tables where schemaname='public' order by 1`)).map((r) => r.t), counts = {}
  for (const t of tables) counts[t] = Number((await q(`select count(*) n from public.${id(t)}`))[0].n)
  const has = (await q(`select 1 from pg_namespace where nspname='${BACKUP}'`)).length > 0
  return { counts, backup: has, upgraded: (await q(`select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='delete_account'`)).length > 0, people: Number((await q('select count(*) n from auth.users'))[0].n), mayDelete: (await q(`select has_table_privilege('auth.users','delete') x`))[0].x }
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
    const people = async () => (await q(`select count(*)::int n, md5(coalesce(string_agg(md5(u.id::text || coalesce(u.email,'') || coalesce(u.raw_user_meta_data::text,'')), '|' order by u.id), '')) h from auth.users u`))[0], were = await people()
    const was = {}
    for (const t of tables) was[t] = await print('public', t)
    await c.query(`create schema ${BACKUP}`)
    for (const t of tables) await c.query(`create table ${BACKUP}.${id(t)} as select * from public.${id(t)}`)
    await c.query(`create table ${BACKUP}._functions as select p.proname, pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f'`)
    await c.query(`revoke all on schema ${BACKUP} from public, anon, authenticated`)
    await c.query(sql)
    // Two made-up people share a made-up household and one deletes their account. Then all of it is undone.
    await c.query('savepoint trial')
    const [a, b, h] = (await q('select gen_random_uuid() a, gen_random_uuid() b, gen_random_uuid() h')).flatMap((x) => [x.a, x.b, x.h])
    await c.query(`insert into auth.users (id, email) values ('${a}', '${a}@example.invalid'), ('${b}', '${b}@example.invalid')`)
    await c.query(`insert into public.households (id, name, created_by) values ('${h}', 'Trial', '${a}')`)
    await c.query(`insert into public.household_members (household_id, user_id, role) values ('${h}', '${a}', 'owner'), ('${h}', '${b}', 'member')`)
    await c.query(`select set_config('request.jwt.claims', '{"sub":"${a}"}', true), set_config('request.jwt.claim.sub', '${a}', true)`)
    await c.query('select public.delete_account()')
    const trial = (await q(`select not exists (select 1 from auth.users where id='${a}') gone, (select created_by='${b}' from public.households where id='${h}') handed, (select role from public.household_members where household_id='${h}') role`))[0]
    await c.query('rollback to savepoint trial')
    if (!trial.gone || !trial.handed || trial.role !== 'owner') throw new Error('trial deletion did not behave, cancelled')
    const result = {}
    for (const t of tables) {
      const live = await print('public', t), copy = await print(BACKUP, t), ok = live.h === was[t].h && copy.h === was[t].h && live.n === was[t].n && copy.n === was[t].n
      result[t] = { rows: was[t].n, same: ok }
      if (!ok) throw new Error(`${t} changed, cancelled`)
    }
    const now = await people(); if (now.n !== were.n || now.h !== were.h) throw new Error('people changed, cancelled')
    await c.query('commit')
    await c.query(`notify pgrst, 'reload schema'`)
    const rls = await q(`select tablename t, rowsecurity r, (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=x.tablename) p from pg_tables x where schemaname='public' order by 1`)
    const can = async (role, fn) => (await q(`select has_function_privilege('${role}', 'public.${fn}', 'execute') x`))[0].x
    return { done: true, trial, people: now.n, existing: result, tables: Object.fromEntries(rls.map((r) => [r.t, `${r.r ? 'locked' : 'OPEN'}, ${r.p} rules`])), signedOutCanDelete: await can('anon', 'delete_account()'), signedInCanDelete: await can('authenticated', 'delete_account()'), linkStillOpens: await can('anon', 'open_text_link(text,text,boolean)') }
  } catch (e) { await c.query('rollback').catch(() => {}); return { done: false, error: String(e.message).slice(0, 200) } }
}
