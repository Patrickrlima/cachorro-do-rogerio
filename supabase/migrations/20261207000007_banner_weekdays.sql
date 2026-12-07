-- Banners por dia da semana (0 = domingo). null/vazio = aparece todos os dias.
alter table public.banners
  add column if not exists weekdays smallint[]
  check (weekdays is null or weekdays <@ array[0,1,2,3,4,5,6]::smallint[]);
