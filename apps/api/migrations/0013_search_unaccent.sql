-- 0013 — busca sem diferenciar acentos (spec 0010).
-- Em produção a extensão e a função já foram criadas pelo admin do Supabase (o usuário da API não é superusuário);
-- aqui tudo é condicional para o deploy não falhar e para o banco local (Docker) ganhar o mesmo.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;

-- unaccent() é STABLE; o invólucro IMMUTABLE com dicionário explícito permite usar em índice no futuro
-- e não depende do search_path de quem chama.
DO $$
BEGIN
  IF to_regprocedure('public.f_unaccent(text)') IS NULL THEN
    CREATE FUNCTION public.f_unaccent(text) RETURNS text
      LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
      SET search_path = public
      AS 'SELECT public.unaccent(''public.unaccent''::regdictionary, $1)';
  END IF;
END
$$;
