# Página de apresentação do MemoryMed

Página única em `deploy/site/index.html`, publicada em https://memorymed.cloud pela ação `publicar-site`
(ver `docs/vps.md`). Público: representantes de turma, centros acadêmicos e coordenações de Medicina.
Chamada principal: pedido de acesso em `https://plataforma.memorymed.cloud/criar-turma`.

## Regras de conteúdo
- Nunca citar o nome nem a marca da instituição da turma t1; a origem aparece só como "uma turma real".
- Não inventar depoimentos nem números. Depoimento só com autorização escrita do aluno (nome e período).
- Planos (16/12, pedido do Willen): Teste completo 30 dias · Semestre livre R$ 0 com limites (2 disciplinas, sem
  subturmas, sem mural/arquivos/marca) · Turma R$ 99/mês ou R$ 499/semestre · Business sob medida (tudo que envolve
  instituição). Detalhes ficam nos accordions dos cards, não no FAQ. Valores e limites são referência; a cobrança não está ativa.
- Tom: sem frases de comercial ("chega de..."), sem citar outros produtos (WhatsApp, Google, Drive, iPhone) e sem
  prometer entrada por e-mail institucional (o acesso é por cadastro ou convite da liderança).
- O t1 é a turma de referência e não aparece como produto à venda.
- Tudo o que a página promete precisa existir na plataforma (conferir na Central de ajuda).

## Posicionamento (pesquisa de 15/12/2026)
- Concorrente real: o grupo de WhatsApp + Google Agenda/Drive + planilhas. Não há, no Brasil, um produto focado na
  organização da turma de Medicina.
- Apps de estudo para Medicina (Medway, Medcel, WeMeds, Estudaqui) vendem conteúdo e cronograma individual, não a
  organização coletiva da turma.
- Apps de agenda escolar (Agenda1, eSchool, ClassApp) são feitos para escola e pais, vendidos à instituição.
- Apps de formatura (iFormei, Smart Formaturas) cuidam de dinheiro e evento, não do semestre.
- Mensagem: "da turma, pela turma": a liderança decide e administra, sem depender da faculdade.

## Próximos passos de marketing (sem custo)
1. Depoimentos: 3 frases curtas de alunos da turma de teste, com autorização, e um vídeo de 30 s do app no celular.
2. Prints reais (com dados fictícios do ambiente de testes) no lugar do celular ilustrativo.
3. Google Search Console e Bing Webmaster com o `sitemap.xml`; perfil no Instagram `@memorymed` com o mesmo visual.
4. Divulgação direta: representantes de turma de Medicina em SC/RS (DM no Instagram, grupos de centros acadêmicos,
   ligas acadêmicas e atléticas). Oferta: "piloto gratuito, 5 vagas".
5. Indicação: turma que indicar outra ganha mais um semestre grátis quando a cobrança começar.
6. Conteúdo para busca: posts curtos ("como organizar a agenda da turma de Medicina", "modelo de agenda de tutoria/PBL").
7. Medir: Plausible ou Umami próprio na VPS (sem cookies, dispensa banner) e o funil do Painel da plataforma.
8. Remetente e contato próprios (`contato@memorymed.cloud`) antes de divulgar em escala.

## Modo claro e escuro

- Sem escolha salva, a página segue o modo do sistema (`prefers-color-scheme`). O botão de lua/sol no topo grava a escolha em `localStorage` (`tema`) e aplica `data-theme="light|dark"` no `<html>`.
- `tema.js` fica no `<head>` (a CSP só aceita script externo) para aplicar o tema antes de desenhar e não piscar.
- Cores por variáveis semânticas no `:root` (`--bg`, `--surface`, `--title`, `--link`, `--chip-*`...), mesma paleta escura do app. Bloco escuro duplicado em `[data-theme="dark"]` e no `@media (prefers-color-scheme: dark)`; ao mudar uma cor, mudar nos dois.
- Selo E1 (claro) / E2 (escuro): logo do topo e favicon trocam junto com o tema.

## Fotos
Em `deploy/site/fotos/`, todas com a Unsplash License (uso comercial livre, sem custo; crédito opcional, mantido no
rodapé). Nenhuma mostra marca de instituição; da foto da simulação foi cortada uma placa em inglês.
- turma-conversando: Vitaly Gariev (unsplash.com/photos/wAgfqXpYqug)
- aula-expositiva: Vitaly Gariev (6jmCztFHGQM) · simulacao-clinica: Navy Medicine (tz6R39IjUQE)
- anatomia: Lucia Navarrete (y3tR4_mn6es) · estudo-no-app: Ilyuza Mingazova (HaTIYO87qWQ)
Quando houver fotos reais de turmas do piloto (com autorização de imagem por escrito), trocar por elas.
