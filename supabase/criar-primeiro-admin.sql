-- Depois de criar o usuário em Authentication › Users › Add user,
-- troque o e-mail abaixo e rode no SQL Editor:
update public.profiles
set role = 'admin'
where email = 'SEU-EMAIL@exemplo.com';

-- Conferir:
select email, role from public.profiles;
