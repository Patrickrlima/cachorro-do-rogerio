// Testa as migrations e as regras de negócio num Postgres real (PGlite, em memória).
// Uso: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'supabase', 'migrations');
const db = new PGlite();
let passed = 0;
let failed = 0;

function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓', msg); }
  else { failed++; console.log('  ✗', msg); }
}
async function expectError(fn, contains, msg) {
  try { await fn(); ok(false, msg + ' (deveria falhar)'); }
  catch (e) {
    const m = String(e.message);
    // "permission denied" e "row-level security" são as duas formas de bloqueio do Postgres
    const blocked = contains === 'permission denied' && (m.includes('row-level security') || m.includes('permission denied'));
    ok(m.includes(contains) || blocked, `${msg} → "${m}"`);
  }
}
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rpc = async (payload) => (await one('select public.create_order($1::jsonb) as r', [JSON.stringify(payload)])).r;
const key = () => 'k-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

// ---- simula o ambiente Supabase (auth, papéis) ----
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
`);

console.log('Aplicando migrations');
for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (f.includes('storage')) { console.log('  (pulando', f, '— depende do Storage do Supabase)'); continue; }
  await db.exec(readFileSync(join(dir, f), 'utf8'));
  console.log('  ✓', f);
}
// No Supabase os papéis já têm esses privilégios; o RLS é quem filtra.
await db.exec(`
  grant usage on schema public, auth to anon, authenticated;
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);

console.log('\nDados de teste');
const cat = await one(`select id from categories where slug = 'cachorros-quentes'`);
const prod = await one(`select id, price_cents from products where slug = 'cachorro-2-salsichas'`);
ok(prod.price_cents === 2200, 'produto real do Instagram carregado (R$ 22,00)');
const zone = await one(`insert into delivery_zones (city, neighborhood, fee_cents) values ('Imbé','Barra',500) returning id`);
const zone2 = await one(`insert into delivery_zones (city, neighborhood, fee_cents, min_order_cents) values ('Imbé','Centro',800,5000) returning id`);
const grp = await one(`insert into addon_groups (name, selection_type, min_select, max_select) values ('Adicionais','multiple',0,4) returning id`);
const bacon = await one(`insert into addons (group_id, name, price_cents, max_quantity) values ($1,'Bacon',500,2) returning id`, [grp.id]);
const cheddar = await one(`insert into addons (group_id, name, price_cents) values ($1,'Cheddar',400) returning id`, [grp.id]);
const molho = await one(`insert into addon_groups (name, selection_type, min_select, max_select, is_required) values ('Molho','single',1,1,true) returning id`);
const m1 = await one(`insert into addons (group_id, name, price_cents) values ($1,'Molho da casa',0) returning id`, [molho.id]);
const m2 = await one(`insert into addons (group_id, name, price_cents) values ($1,'Sem molho',0) returning id`, [molho.id]);
await db.query(`insert into product_addon_groups (product_id, group_id, sort_order) values ($1,$2,1),($1,$3,2)`, [prod.id, grp.id, molho.id]);
const cebola = await one(`insert into product_ingredients (product_id, name) values ($1,'Cebola') returning id`, [prod.id]);
const pao = await one(`insert into product_ingredients (product_id, name, is_removable) values ($1,'Pão',false) returning id`, [prod.id]);
const outroGrp = await one(`insert into addon_groups (name) values ('Outro') returning id`);
const intruso = await one(`insert into addons (group_id, name, price_cents) values ($1,'Intruso',1) returning id`, [outroGrp.id]);
await db.query(`insert into coupons (code, discount_type, discount_value) values ('ROGERIO10','percent',10)`);
ok(!!cat, 'categorias iniciais criadas');

const base = (over = {}) => ({
  idempotency_key: key(),
  customer: { name: 'Maria Silva', phone: '(51) 98888-7777' },
  fulfillment: 'delivery',
  address: { zone_id: zone.id, street: 'Rua das Flores', number: '100' },
  payment_method: 'dinheiro',
  change_for_cents: 10000,
  items: [{ product_id: prod.id, quantity: 2, price_cents: 1, // preço enviado pelo navegador é IGNORADO
            addons: [{ addon_id: bacon.id, quantity: 1 }, { addon_id: m1.id }],
            removed_ingredient_ids: [cebola.id, pao.id], notes: 'bem passado' }],
  ...over
});

console.log('\nHorário de funcionamento');
ok((await one('select store_is_open() as o')).o === false, 'sem horários cadastrados a loja fica fechada');
await expectError(() => rpc(base()), 'fechada', 'pedido com a loja fechada é recusado');
await db.exec(`update store_settings set timezone = 'UTC'`);
await db.exec(`insert into business_hours (weekday, opens_at, closes_at) values (5,'18:00','02:00')`); // sexta 18h → sábado 2h
ok((await one(`select store_is_open('2026-12-04 20:00+00') as o`)).o === true, 'sexta 20h: aberto');
ok((await one(`select store_is_open('2026-12-05 01:30+00') as o`)).o === true, 'sábado 1h30 (virada da meia-noite): aberto');
ok((await one(`select store_is_open('2026-12-05 03:00+00') as o`)).o === false, 'sábado 3h: fechado');
await db.exec(`insert into special_hours (date, is_closed) values ('2026-12-04', true)`);
ok((await one(`select store_is_open('2026-12-04 20:00+00') as o`)).o === false, 'feriado cadastrado fecha o dia');
await db.exec(`update store_settings set manual_status = 'open'`);
ok((await one(`select store_is_open() as o`)).o === true, 'abertura manual pelo painel');

console.log('\nModo 2 — somente painel');
await db.exec(`update store_settings set order_mode = 'panel'`);
const r1 = await rpc(base());
ok(r1.status === 'new', 'pedido entra como "Novo pedido"');
// (2200 + 500 bacon + 0 molho) * 2 = 5400 ; + 500 taxa = 5900
ok(r1.subtotal_cents === 5400, `subtotal recalculado no servidor: ${r1.subtotal_cents}`);
ok(r1.delivery_fee_cents === 500 && r1.total_cents === 5900, `taxa do bairro e total: ${r1.total_cents}`);
ok(JSON.stringify(r1.items[0].removed_ingredients) === '["Cebola"]', 'só ingredientes removíveis entram ("Pão" ignorado)');
ok(r1.items[0].addons.length === 2, 'adicionais gravados como snapshot');
ok(typeof r1.token === 'string' && r1.token.length === 64, 'token de acompanhamento aleatório com 64 caracteres');
const hist = await one(`select count(*)::int c from order_status_history where order_id = $1`, [r1.order_id]);
const notif = await one(`select count(*)::int c from admin_notifications where order_id = $1`, [r1.order_id]);
ok(hist.c === 1 && notif.c === 1, 'histórico e notificação do painel criados');
const cust = await one(`select phone from customers where id = (select customer_id from orders where id = $1)`, [r1.order_id]);
ok(cust.phone === '51988887777', 'cliente cadastrado automaticamente pelo telefone');

console.log('\nIdempotência (clique duplo / recarregar / queda de conexão)');
const p = base({ customer: { name: 'João', phone: '51977776666' } });
const a1 = await rpc(p);
const a2 = await rpc(p);
ok(a2.duplicate === true && a2.number === a1.number, `mesmo identificador devolve o mesmo pedido #${a1.number}`);
const cnt = await one(`select count(*)::int c from orders where idempotency_key = $1`, [p.idempotency_key]);
ok(cnt.c === 1, 'nenhum pedido duplicado no banco');

console.log('\nValidação de preços e regras');
await expectError(() => rpc(base({ items: [{ product_id: prod.id, quantity: 1, addons: [{ addon_id: intruso.id }, { addon_id: m1.id }] }] })),
  'não está disponível', 'adicional de outro produto é recusado');
await expectError(() => rpc(base({ items: [{ product_id: prod.id, quantity: 1, addons: [] }] })),
  'Molho', 'grupo obrigatório sem escolha é recusado');
await expectError(() => rpc(base({ items: [{ product_id: prod.id, quantity: 1, addons: [{ addon_id: m1.id }, { addon_id: m2.id }] }] })),
  'Opções demais', 'escolha única com 2 opções é recusada');
await expectError(() => rpc(base({ items: [{ product_id: prod.id, quantity: 1, addons: [{ addon_id: bacon.id, quantity: 3 }, { addon_id: m1.id }] }] })),
  'Quantidade de adicional', 'quantidade acima do máximo do adicional é recusada');
await expectError(() => rpc(base({ address: { zone_id: zone2.id, street: 'Rua A', number: '1' }, items: [{ product_id: prod.id, quantity: 1, addons: [{ addon_id: m1.id }] }] })),
  'Pedido mínimo', 'pedido mínimo do bairro respeitado');
await expectError(() => rpc(base({ change_for_cents: 1000 })), 'troco', 'troco menor que o total é recusado');
await expectError(() => rpc(base({ customer: { name: 'A', phone: '123' } })), 'nome', 'dados do cliente validados');
await db.exec(`update products set is_available = false where id = '${prod.id}'`);
await expectError(() => rpc(base()), 'esgotado', 'produto esgotado não pode ser pedido');
await db.exec(`update products set is_available = true where id = '${prod.id}'`);

console.log('\nCupom');
const v = (await one(`select validate_coupon('rogerio10', 3000) as v`)).v;
ok(v.valid === true, 'cupom validado pela função pública');
const rc = await rpc(base({ customer: { name: 'Ana', phone: '51966665555' }, coupon_code: 'rogerio10', payment_method: 'pix' }));
ok(rc.discount_cents === 540 && rc.total_cents === 5400 - 540 + 500, `10% de desconto aplicado no servidor: ${rc.discount_cents}`);
ok(rc.change_for_cents === null, 'troco ignorado quando a forma de pagamento não usa troco');

console.log('\nModo 3 — WhatsApp + painel');
await db.exec(`update store_settings set order_mode = 'both'`);
const r3 = await rpc(base({ customer: { name: 'Pedro', phone: '51955554444' }, fulfillment: 'pickup', address: null }));
ok(r3.status === 'awaiting_confirmation', 'pedido entra como "Aguardando confirmação"');
ok(r3.delivery_fee_cents === 0, 'retirada sem taxa de entrega');
await db.query(`update orders set status = 'confirmed' where id = $1`, [r3.order_id]);
const conf = await one(`select confirmed_at is not null as c, (select count(*)::int from order_status_history where order_id = $1) h from orders where id = $1`, [r3.order_id]);
ok(conf.c && conf.h === 2, 'admin confirma independente do WhatsApp; histórico registrado');

console.log('\nModo 1 — somente WhatsApp');
await db.exec(`update store_settings set order_mode = 'whatsapp'`);
await expectError(() => rpc(base({ customer: { name: 'Lu', phone: '51944443333' } })), 'somente pelo WhatsApp',
  'nenhum pedido é gravado no painel');
await db.exec(`update store_settings set order_mode = 'both'`);

console.log('\nLimite de pedidos');
const ph = { name: 'Spam', phone: '51933332222' };
const one1 = { items: [{ product_id: prod.id, quantity: 1, addons: [{ addon_id: m1.id }] }], customer: ph, change_for_cents: null };
await rpc(base(one1)); await rpc(base(one1)); await rpc(base(one1));
await expectError(() => rpc(base(one1)), 'Muitos pedidos', '4º pedido do mesmo telefone em 10 min é bloqueado');

console.log('\nAcompanhamento público');
const t = (await one(`select get_order_by_token($1) as o`, [r1.token])).o;
ok(t.number === r1.number && t.first_name === 'Maria', 'token válido mostra o pedido');
ok(!('customer_phone' in t) && !('address' in t), 'telefone e endereço completo NÃO são expostos');
const bad = (await one(`select get_order_by_token($1) as o`, ['x'.repeat(64)])).o;
ok(bad === null, 'token inválido não retorna nada');

console.log('\nRow Level Security (visitante anônimo)');
await db.exec(`set role anon`);
const anonProd = await one(`select count(*)::int c from products`);
ok(anonProd.c >= 1, 'visitante lê o cardápio');
for (const tbl of ['orders', 'customers', 'order_items', 'coupons', 'admin_notifications', 'customer_addresses']) {
  const r = await one(`select count(*)::int c from ${tbl}`);
  ok(r.c === 0, `visitante NÃO lê ${tbl}`);
}
await expectError(() => db.query(`insert into orders (public_token, idempotency_key, customer_name, customer_phone, fulfillment,
  payment_method_code, payment_method_label, subtotal_cents, total_cents, source_mode)
  values ('x','xxxxxxxxxxxxxxxxxx','a','51999999999','pickup','pix','Pix',0,0,'panel')`), 'permission denied', 'visitante não grava pedido direto na tabela');
await expectError(() => db.query(`update products set price_cents = 1`).then((r) => { if (r.affectedRows === 0) throw new Error('row-level security: 0 linhas'); }),
  'row-level security', 'visitante não altera preços');
const rAnon = (await one('select public.create_order($1::jsonb) as r', [JSON.stringify(base({ customer: { name: 'Anon', phone: '51922221111' } }))])).r;
ok(rAnon.number > 0, 'visitante cria pedido pela função segura');
await db.exec(`reset role`);

console.log('\nAdministrador');
const uid = '11111111-1111-1111-1111-111111111111';
await db.query(`insert into auth.users (id, email) values ($1, 'rogerio@exemplo.com')`, [uid]);
ok((await one(`select role from profiles where id = $1`, [uid])).role === 'none', 'novo usuário nasce sem acesso');
await db.exec(`set role authenticated; set request.jwt.claim.sub = '${uid}'`);
ok((await one(`select count(*)::int c from orders`)).c === 0, 'usuário sem papel não vê pedidos');
await expectError(() => db.query(`update profiles set role = 'admin' where id = $1`, [uid]).then((r) => { if (r.affectedRows === 0) throw new Error('row-level security: 0 linhas'); }),
  'row-level security', 'usuário não se promove a admin sozinho');
await db.exec(`reset role; reset request.jwt.claim.sub`);
await db.query(`update profiles set role = 'admin' where id = $1`, [uid]);
await db.exec(`set role authenticated; set request.jwt.claim.sub = '${uid}'`);
ok((await one(`select count(*)::int c from orders`)).c > 0, 'admin vê os pedidos');
ok((await one(`select count(*)::int c from customer_stats`)).c > 0, 'admin vê clientes com totais');
await db.exec(`reset role`);

console.log(`\n${passed} testes passaram, ${failed} falharam`);
process.exit(failed ? 1 : 0);
