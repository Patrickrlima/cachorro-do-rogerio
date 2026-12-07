# Cachorro do Rogério — Cardápio digital e pedidos

Cardápio digital com carrinho, checkout sem cadastro, pedidos pelo WhatsApp e/ou painel administrativo em tempo real.

**Tecnologias:** React 18, TypeScript, Vite, Tailwind CSS, Lucide, Supabase (Database, Auth, Storage, Realtime), Cloudflare Pages e PWA.

---

## Sumário

1. [O que o sistema faz](#1-o-que-o-sistema-faz)
2. [Instalação no computador](#2-instalação-no-computador)
3. [Configuração do Supabase](#3-configuração-do-supabase)
4. [Variáveis de ambiente](#4-variáveis-de-ambiente)
5. [Execução das migrations](#5-execução-das-migrations)
6. [Criação do primeiro administrador](#6-criação-do-primeiro-administrador)
7. [Configuração do WhatsApp e dos 3 modos de pedido](#7-configuração-do-whatsapp-e-dos-3-modos-de-pedido)
8. [Deploy na Cloudflare](#8-deploy-na-cloudflare-workers)
9. [Primeiros ajustes no painel](#9-primeiros-ajustes-no-painel)
10. [Manutenção](#10-manutenção)
11. [Segurança](#11-segurança)
12. [Estrutura do projeto](#12-estrutura-do-projeto)
13. [Testes](#13-testes)

---

## 1. O que o sistema faz

**Cardápio público**
- `/` mostra o cardápio, com banner, status aberto/fechado automático, categorias, busca e destaques.
- `/produto/:slug` mostra o produto, com tamanhos, adicionais (pagos ou grátis, com mínimo, máximo e obrigatório), ingredientes para retirar e observações.
- `/carrinho` mostra o carrinho, que fica salvo no aparelho. Nele o cliente edita, remove, aplica cupom e escolhe o bairro, e a taxa é calculada automaticamente.
- `/checkout` finaliza o pedido sem criar conta. O cliente escolhe delivery ou retirada, a forma de pagamento e se precisa de troco.
- `/pedido/:token` é o acompanhamento do pedido, por um link secreto.

**Painel (`/admin`)**
- Dashboard.
- Pedidos em lista e Kanban, que chegam na hora com alerta sonoro. Cada pedido tem histórico e impressão de comanda em 58 ou 80 mm.
- Produtos, categorias, adicionais e clientes.
- Financeiro com exportação CSV.
- Entregas e horários, relatórios e aparência (cores, logo, banners).
- Configurações: recebimento de pedidos, pagamentos, cupons e equipe.

---

## 2. Instalação no computador

Você precisa do **Node.js 20 ou mais novo** (https://nodejs.org) instalado.

1. Extraia o zip numa pasta, por exemplo `Documentos/cachorro-do-rogerio`.
2. Abra o terminal nessa pasta (no Windows: clique com o botão direito dentro da pasta e escolha **Abrir no Terminal**).
3. Instale as dependências:
   ```bash
   npm install
   ```
4. Crie o arquivo de configuração (o passo 4 explica o que colocar nele):
   ```bash
   copy .env.example .env.local      # Windows
   cp .env.example .env.local        # Mac/Linux
   ```
5. Rode o projeto:
   ```bash
   npm run dev
   ```
   Abra o endereço que aparecer (geralmente http://localhost:5173).

---

## 3. Configuração do Supabase

1. Entre em https://supabase.com e clique em **New project**.
2. Escolha um nome (ex.: `cachorro-do-rogerio`), crie uma senha forte para o banco e escolha a região **South America (São Paulo)**.
3. Espere o projeto ficar pronto (1 a 2 minutos).

---

## 4. Variáveis de ambiente

No Supabase, abra **Project Settings › API** (ou **Data API / API Keys**) e copie:

| No Supabase | No `.env.local` |
|---|---|
| Project URL | `VITE_SUPABASE_URL` |
| `anon` / `publishable` key | `VITE_SUPABASE_ANON_KEY` |

E preencha também o endereço do site:

```env
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_SITE_URL=https://cachorrodorogerio.pages.dev
```

> ⚠️ **Nunca** use a chave `service_role` neste arquivo nem na Cloudflare. Ela dá acesso total ao banco. O sistema não precisa dela.

---

## 5. Execução das migrations

**Jeito mais fácil (SQL Editor):**
1. No Supabase, abra **SQL Editor › New query**.
2. Abra o arquivo `supabase/instalar-tudo.sql`, copie **todo** o conteúdo, cole e clique em **Run**.
3. Deve aparecer *Success. No rows returned*.

Esse arquivo cria todas as tabelas, as permissões da API (projetos novos do Supabase não liberam as tabelas sozinhos), as regras de segurança (RLS), as funções, o bucket de imagens `media`, o tempo real dos pedidos e os dados iniciais. Os dados iniciais são reais, tirados do Instagram:
- nome, slogan, WhatsApp e endereço;
- as 7 categorias;
- as formas de pagamento;
- o Cachorro 2 Salsichas, a Promo 3 Dogs e o Combo Família.

**Jeito com Supabase CLI (opcional):**
```bash
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```
(roda os arquivos de `supabase/migrations/` em ordem)

> Rode a instalação **uma vez só**, em projeto novo. Para mudanças futuras, crie novos arquivos em `supabase/migrations/`.

---

## 6. Criação do primeiro administrador

1. No Supabase, abra **Authentication › Users › Add user › Create new user**.
2. Informe o e-mail e a senha do Rogério e marque **Auto Confirm User**.
3. Abra **SQL Editor**, cole o conteúdo de `supabase/criar-primeiro-admin.sql`, **troque o e-mail** e clique em **Run**.
4. Acesse `/admin/login` e entre.

Para dar acesso a outras pessoas da equipe:
1. Crie o usuário em **Authentication**.
2. No painel, abra **Configurações › Equipe** e escolha *Administrador* ou *Atendente*.

Usuário novo nasce **sem acesso** e não consegue se promover sozinho.

---

## 7. Configuração do WhatsApp e dos 3 modos de pedido

Abra **Painel › Configurações › Recebimento de pedidos**.

| Modo | O que acontece |
|---|---|
| **Somente WhatsApp** | O cliente é levado ao WhatsApp com a mensagem pronta. **Nada** é gravado no painel. Cupons ficam desativados neste modo. |
| **Somente painel** | O pedido é gravado e aparece na hora no painel como **Novo pedido**. O cliente vai para a página de acompanhamento. |
| **WhatsApp + painel** | O pedido é gravado primeiro como **Aguardando confirmação**. Depois o WhatsApp abre com a mensagem, que já traz o número do pedido e o link de acompanhamento. |

No modo **WhatsApp + painel**, abrir o WhatsApp **não** significa que a mensagem foi enviada, porque o cliente ainda precisa tocar em *Enviar*. Por isso:
- o pedido entra como *Aguardando confirmação*;
- você confirma pelo painel, sem depender do WhatsApp;
- a página de acompanhamento tem o botão **"Não enviou? Abrir WhatsApp de novo"**.

**O número do WhatsApp** é digitado com DDD (ex.: 51 99961-0658). O sistema completa o 55 sozinho.

**A mensagem** sai no formato abaixo. Você pode personalizar o texto do início e do fim, e o painel mostra uma pré-visualização:

```
*CACHORRO DO ROGÉRIO*

*NOVO PEDIDO #0042*

*CLIENTE:*
Nome: Maria Silva
Telefone: (51) 98888-7777

*PRODUTOS:*
1x Cachorro 2 Salsichas
   + Bacon (R$ 5,00)
   - Sem Cebola
   Valor: R$ 27,00

*RESUMO:*
Subtotal: R$ 27,00
Taxa de entrega: R$ 5,00
*Total: R$ 32,00*
...
```

**O alerta sonoro** precisa de um clique em **"Ativar som"** no topo do painel, porque os navegadores bloqueiam som automático. Faça isso uma vez cada vez que abrir o painel. O som toca até alguém confirmar o pedido. Se o navegador permitir notificações, elas também aparecem quando a aba está em segundo plano.

**Proteções contra pedido duplicado:**
- o botão trava no primeiro clique;
- cada tentativa de pedido tem um identificador único, e se a conexão cair o reenvio usa o **mesmo** identificador;
- o banco recusa o mesmo identificador duas vezes e devolve o pedido já criado.

---

## 8. Deploy na Cloudflare (Workers)

O projeto já traz o `wrangler.jsonc`, a configuração da Cloudflare. Ela publica a pasta `dist` com:
- as rotas do app funcionando (`/admin`, `/produto/...`);
- o `sitemap.xml` e o `robots.txt` gerados por `worker/index.ts`.

**a) Suba para o GitHub (GitHub Desktop)**
1. **File › Add local repository** e escolha a pasta.
2. Confira que `node_modules`, `dist` e `.env` **não** aparecem na lista.
3. Clique em **Commit to main** e depois em **Push origin** (ou **Publish repository** na primeira vez).

**b) Crie o projeto na Cloudflare**
1. Entre em **Workers & Pages › Create › Import a repository** e escolha o repositório.
2. Configure:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
3. Em **Settings › Build › Variables and secrets**, adicione as variáveis de **build**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_SITE_URL`

   Sem elas o site abre com o aviso "Supabase não configurado".
4. Faça o deploy. O endereço fica `https://cachorro-do-rogerio.SEU-USUARIO.workers.dev`. Para usar domínio próprio, use a aba **Domains**.

A cada **Push origin** no GitHub Desktop, a Cloudflare publica a nova versão sozinha.

**c) Ajuste no Supabase**

Em **Authentication › URL Configuration**, coloque o endereço do site em **Site URL**.

> Não use o GitHub Pages: ele mostra o código-fonte sem o build (tela branca).

---

## 9. Primeiros ajustes no painel

O que **não** veio preenchido de propósito, para não inventar informação:
1. **Entregas e horários:** horários de funcionamento, bairros com taxas, tempo de entrega e pedido mínimo. Sem horário cadastrado, a loja aparece **fechada**. Para testar antes de cadastrar, use **"Forçar aberto"**.
2. **Produtos:** fotos, ingredientes e o restante do cardápio.
3. **Adicionais:** crie os grupos (ex.: "Adicionais", seleção múltipla, até 4) e vincule aos produtos.
4. **Aparência:** confira logo, cores, endereço e link do Google Maps.
5. **Configurações:** escolha o modo de recebimento e confira o WhatsApp.

As fotos enviadas pelo painel são convertidas para **WebP** e comprimidas no próprio navegador antes do upload.

---

## 10. Manutenção

| Tarefa | Como |
|---|---|
| Mudar preço, foto ou disponibilidade | Painel › Produtos (o botão *Disponível/Esgotado* muda na hora) |
| Fechar a loja num imprevisto | Painel › Entregas e horários › **Fechar agora** |
| Feriado | Painel › Entregas e horários › Feriados e datas especiais |
| Trocar cores, logo ou banners | Painel › Aparência |
| Ícone do app instalado (PWA) | Troque `public/icons-192.png`, `icons-512.png`, `icons-maskable-512.png`, `apple-touch-icon.png` e `favicon.png`, e publique |
| Backup do banco | Supabase › Database › Backups (planos pagos) ou exporte os CSV do painel |
| Atualizar o código | Edite, rode `npm run build` para conferir, depois Commit e Push no GitHub Desktop |
| Erros | Supabase › Logs; Cloudflare › Pages › Deployments › log do build |

**Produtos com pedidos não podem ser excluídos.** Use **Arquivar**. Os pedidos antigos guardam cópia do nome, do preço e dos adicionais, então o histórico não muda quando você altera o cardápio.

**Faturamento** considera somente pedidos **concluídos** e não é lucro: os custos não estão no sistema.

---

## 11. Segurança

- **RLS em todas as tabelas.** O visitante só lê o cardápio ativo. Pedidos, clientes, cupons, histórico e notificações são acessíveis somente por administradores.
- **Os pedidos entram somente pela função `create_order`** (security definer). Ela:
  - recalcula **todos os preços no servidor** (o navegador não envia preço);
  - valida adicionais, grupos, bairro, pedido mínimo, cupom, troco e horário;
  - limpa os textos;
  - aplica limite de 3 pedidos por telefone a cada 10 minutos e 30 pedidos por minuto no total;
  - garante a idempotência.
- **O acompanhamento usa um token aleatório de 64 caracteres** e mostra só o necessário: o primeiro nome e o bairro, nunca o telefone nem o endereço completo.
- **O painel é protegido por login (Supabase Auth) e pelo papel no banco.** A tela de login sozinha não libera nada: o banco confere em toda consulta.
- **A chave `service_role` nunca vai para o navegador.**
- **O service worker** não guarda o código do painel nem respostas da API, e não existe pedido offline: o envio exige confirmação do servidor.

---

## 12. Estrutura do projeto

```
├── worker/index.ts          # Cloudflare Worker (sitemap.xml, robots.txt, entrega do site)
├── wrangler.jsonc           # configuração da Cloudflare
├── public/                  # ícones, logo, banner, página offline, _headers
├── scripts/test-db.mjs      # testes do banco num Postgres real (PGlite)
├── supabase/
│   ├── migrations/          # estrutura, funções, segurança, storage, dados iniciais
│   ├── instalar-tudo.sql    # tudo junto, para colar no SQL Editor
│   └── criar-primeiro-admin.sql
└── src/
    ├── components/          # ui (botões, campos, modal), menu (cardápio), admin
    ├── hooks/               # totais, períodos, configurações do painel
    ├── lib/                 # regras de negócio puras: preço, horário, WhatsApp, SEO, tema…
    ├── pages/public/        # cardápio, produto, carrinho, checkout, acompanhamento
    ├── pages/admin/         # painel (carregado só quando acessado)
    ├── services/            # acesso ao Supabase
    ├── store/               # estado da loja, carrinho e rascunho do checkout
    └── types/db.ts          # tipos das tabelas
```

---

## 13. Testes

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # testes da interface e das regras (inclui os 3 modos de recebimento)
npm run test:db     # 53 testes das migrations e regras de segurança num Postgres real
npm run build       # build de produção
```
