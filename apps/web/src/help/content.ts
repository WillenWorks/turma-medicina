/**
 * Central de ajuda (spec 0019): o site do ponto de vista do aluno — o que cada parte faz, o que é automático
 * e o que acontece com os dados. Ao mudar uma regra no código, atualize a resposta aqui.
 */
export interface HelpItem {
  id: string
  q: string
  /** Um parágrafo por item. */
  a: string[]
  keywords?: string
}

export interface HelpTopic {
  id: string
  title: string
  items: HelpItem[]
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'conta',
    title: 'Entrar e conta',
    items: [
      {
        id: 'primeiro-acesso',
        q: 'Como faço o primeiro acesso?',
        a: [
          'Na tela de entrada, abra "Primeiro acesso" e digite seu e-mail institucional (@unifacvest.edu.br). Chega um código de 6 números nesse e-mail; digite o código no site.',
          'Depois você cria uma senha e confirma sua matrícula (o site encontra seu nome no relatório de alunos da turma). Só alunos da turma conseguem entrar.',
        ],
        keywords: 'cadastro registro codigo email institucional matricula',
      },
      {
        id: 'entrar-senha',
        q: 'Como entro no dia a dia?',
        a: ['Com o e-mail institucional e a sua senha, na aba "Entrar". O código por e-mail só é usado no primeiro acesso e quando você esquece a senha.'],
        keywords: 'login senha entrar',
      },
      {
        id: 'senha-regras',
        q: 'Que senha posso usar?',
        a: [
          'No mínimo 10 caracteres. O site recusa senhas muito comuns e senhas fáceis de adivinhar (seu nome, seu e-mail, "medicina", "unifacvest", sequências do teclado).',
          'Dica: uma frase curta que só você conhece funciona bem. O gerenciador de senhas do celular também pode criar e guardar uma.',
          'A senha é guardada embaralhada (hash scrypt): nem a liderança nem o administrador conseguem vê-la.',
        ],
        keywords: 'senha forte fraca regras',
      },
      {
        id: 'esqueci-senha',
        q: 'Esqueci a senha. E agora?',
        a: ['Na tela de entrada, toque em "Esqueci a senha". Chega um código no seu e-mail institucional; com ele você cria uma senha nova. Ao trocar, os outros aparelhos conectados são desconectados.'],
        keywords: 'recuperar redefinir trocar senha codigo',
      },
      {
        id: 'bloqueio',
        q: 'Errei a senha várias vezes e o site bloqueou. Por quê?',
        a: ['Depois de 5 tentativas erradas em 15 minutos, o login com senha daquela conta fica bloqueado por um tempo. É proteção contra quem tenta adivinhar senhas. Espere 15 minutos ou use "Esqueci a senha".'],
        keywords: 'bloqueado tentativas erradas',
      },
      {
        id: 'sessao',
        q: 'Preciso entrar toda vez?',
        a: [
          'Não. O aparelho fica conectado por 60 dias, e esse prazo se renova sozinho enquanto você usa o site. Sem uso por 60 dias, pede para entrar de novo.',
          'Em Mais → Configurações → Segurança você troca a senha e pode "Desconectar outros aparelhos" (ex.: entrou no computador da faculdade e esqueceu de sair).',
        ],
        keywords: 'sessao conectado sair desconectar aparelhos 60 dias',
      },
      {
        id: 'sair',
        q: 'O que acontece quando toco em "Sair"?',
        a: ['A sessão desse aparelho é encerrada e a cópia dos dados guardada nele (para uso sem internet) é apagada.'],
        keywords: 'logout sair',
      },
      {
        id: 'papeis',
        q: 'O que significam os selos de líder, vice e admin?',
        a: [
          'A liderança da turma (líder e vice) e o administrador do site publicam e organizam: provas, tarefas, diário de aula, materiais, grade e avisos. Eles recebem os avisos da turma inteira.',
          'Alunos acompanham tudo, marcam tarefas, comentam, montam grupos e usam o mural. A liderança não tem acesso à sua senha nem aos murais de que não participa.',
        ],
        keywords: 'lider vice admin lideranca papel selo',
      },
    ],
  },
  {
    id: 'agenda',
    title: 'Agenda e aulas',
    items: [
      {
        id: 'agenda-o-que',
        q: 'O que aparece na Agenda?',
        a: [
          'As aulas da sua turma e subturma (e das divisões em que você está, como os níveis de inglês), as provas e eventos publicados pela liderança e os seus compromissos pessoais.',
          'Dá para ver em Lista, Dia, Semana ou Mês e filtrar por disciplina. A visão padrão se escolhe em Configurações.',
        ],
        keywords: 'agenda calendario aulas provas visao semana mes',
      },
      {
        id: 'compromisso-pessoal',
        q: 'Posso pôr meus próprios compromissos?',
        a: ['Sim: estudo, revisão e lembretes pessoais. Só você vê os seus compromissos pessoais.'],
        keywords: 'pessoal compromisso estudo lembrete privado',
      },
      {
        id: 'aula-mudou',
        q: 'Como fico sabendo se uma aula mudou?',
        a: ['Quando a liderança cancela, muda horário ou sala, ou junta as turmas, a aula aparece marcada na agenda e você recebe um aviso (categoria "Mudanças de aula").'],
        keywords: 'cancelada mudanca sala horario',
      },
      {
        id: 'roupa-touca-mascara',
        q: 'Como sei se preciso ir de roupa branca ou levar touca e máscara?',
        a: [
          'Quando a liderança informa, aparece uma etiqueta na aula, em Hoje e na Agenda (por exemplo, "Roupa branca, touca e máscara"). Vale para aquele dia: a mesma disciplina pode pedir no laboratório e não pedir na aula teórica.',
          'Sem etiqueta, abra a aula: se estiver escrito que não precisa, é isso mesmo; se não houver nada escrito, ainda não foi informado e vale perguntar à liderança.',
          'Para a liderança: em Mais → Grade semanal, a camiseta de cada aula marca o que vale toda semana; abrindo a aula na Agenda, "Roupa e touca" ajusta só aquele dia ou todas as semanas, inclusive de aulas que já passaram. A turma não recebe aviso dessas mudanças.',
        ],
        keywords: 'roupa branca touca mascara jaleco laboratorio anatomia levar vestir',
      },
      {
        id: 'grupos-aula',
        q: 'Como funcionam os grupos de trabalho da aula?',
        a: [
          'Na tela da aula, qualquer aluno cria um grupo e adiciona colegas (até 8 por grupo; cada pessoa fica em um grupo por aula). Membros do grupo podem mudar o grupo até a aula passar. A tela atualiza sozinha quando alguém mexe.',
          'Do seu grupo dá para "Abrir mural deste grupo", que cria um grupo de estudo com as mesmas pessoas.',
        ],
        keywords: 'grupo trabalho aula pbl membros',
      },
      {
        id: 'exportar-agenda',
        q: 'Dá para ver a agenda no Google Agenda ou no calendário do celular?',
        a: [
          'Sim, em Agenda → Exportar: baixe um arquivo .ics ou copie um link de assinatura (o calendário do celular atualiza sozinho).',
          'O link de assinatura é pessoal e dá acesso à sua agenda sem senha: não compartilhe. Se ele vazar, gere um novo ali mesmo (o antigo deixa de funcionar).',
        ],
        keywords: 'ics google agenda calendario exportar assinatura link',
      },
      {
        id: 'buscar',
        q: 'Como acho uma prova, tarefa ou material?',
        a: ['Use a lupa (Buscar). Ela procura em provas, tarefas, materiais, disciplinas e professores, sem ligar para acentos.'],
        keywords: 'busca procurar lupa',
      },
      {
        id: 'contato-professor',
        q: 'Como falo com um professor?',
        a: [
          'Em Professores (no menu Mais, ou o botão "Contatos dos professores" em Disciplinas) estão o e-mail e o WhatsApp de cada professor, quando cadastrados. Os mesmos botões aparecem em cada disciplina e na tela da aula.',
          'O botão do WhatsApp ou do e-mail abre o aplicativo com uma mensagem pronta ("Olá, professor… Sou [você] e queria conversar sobre a disciplina…"), usando a disciplina de onde você clicou. Nada é enviado sozinho: você revisa e envia.',
          'Quem cadastra e corrige os contatos e as disciplinas de cada professor é a liderança (líder, vice) e o administrador. Achou um contato errado? Avise a liderança.',
        ],
        keywords: 'professor professora contato email e-mail whatsapp telefone mensagem',
      },
    ],
  },
  {
    id: 'tarefas',
    title: 'Tarefas, diário e materiais',
    items: [
      {
        id: 'tarefa-concluir',
        q: 'Marcar uma tarefa como feita aparece para os outros?',
        a: ['Não com o seu nome. Cada tarefa mostra só o total, para todos (ex.: "12/25 concluíram"); ninguém vê quem marcou.'],
        keywords: 'tarefa concluida feita progresso anonimo',
      },
      {
        id: 'diario',
        q: 'O que é o diário de aula?',
        a: ['Um resumo do que foi dado em cada aula, escrito pela liderança. Aparece na tela da aula, na página da disciplina e no cartão "Revisar hoje".'],
        keywords: 'diario resumo aula conteudo',
      },
      {
        id: 'materiais',
        q: 'Onde ficam os materiais?',
        a: [
          'Na página de cada disciplina, em categorias (pastas do Drive primeiro). A liderança adiciona links (Google Drive e outros) ou envia arquivos de até 10 MB.',
          'Arquivos enviados ficam num armazenamento privado: só abrem para quem está logado, por um link que expira em 5 minutos.',
        ],
        keywords: 'material arquivo drive pdf livro',
      },
      {
        id: 'comentarios',
        q: 'Quem vê meus comentários?',
        a: ['Comentários em aulas, tarefas e provas aparecem para quem tem acesso àquele item (a turma ou subturma dele). Você edita e apaga os seus; a liderança pode apagar comentários impróprios.'],
        keywords: 'comentario comentar apagar',
      },
      {
        id: 'historico',
        q: 'Se algo for apagado ou mudar, fica registrado?',
        a: ['Mudanças em provas, tarefas e materiais ficam no histórico de alterações (quem mudou e quando). Itens apagados pela liderança podem ser desfeitos por alguns minutos.'],
        keywords: 'historico alteracao desfazer apagado',
      },
    ],
  },
  {
    id: 'revisar',
    title: 'Revisar hoje',
    items: [
      {
        id: 'revisao-espacada',
        q: 'O que é o cartão "Revisar hoje"?',
        a: [
          'Em Hoje, o site sugere revisar as aulas de 1 dia, 1 semana e 1 mês atrás (revisão espaçada), mostrando o resumo do diário. Você marca cada uma como revisada; pendentes atrasadas aparecem com aviso.',
          'Em Configurações → Estudo você liga/desliga o cartão e escolhe os intervalos. As marcações são só suas.',
        ],
        keywords: 'revisao espacada estudo revisar',
      },
    ],
  },
  {
    id: 'avisos',
    title: 'Avisos e notificações',
    items: [
      {
        id: 'avisos-onde',
        q: 'Onde vejo os avisos?',
        a: ['No sino (Avisos). Com o site aberto, aparece também uma notificação rápida na tela. O ícone do app mostra quantos avisos não lidos você tem.'],
        keywords: 'avisos sino notificacao lidos',
      },
      {
        id: 'avisos-celular',
        q: 'Como recebo notificações no celular?',
        a: [
          'Em Configurações → Notificações, ative "Notificações neste aparelho" e permita quando o celular perguntar. Dá para testar ali. No iPhone, primeiro instale o app na tela de início.',
          'As notificações passam pelo serviço de push do próprio navegador/celular (Google, Apple ou Mozilla) e levam o título do aviso e uma linha de detalhe. Avisos do mural nunca levam o texto da postagem.',
        ],
        keywords: 'push celular notificacao permitir ativar iphone',
      },
      {
        id: 'avisos-email',
        q: 'Que e-mails o site manda?',
        a: [
          'Os códigos de acesso e, conforme suas escolhas, avisos por e-mail: "na hora", "no resumo" ou "não", por tipo (provas, tarefas, aulas, avisos gerais, grupos, mural, lembretes). Ao trocar a senha, chega um e-mail avisando.',
          'Os e-mails vão para o seu endereço institucional, pelo serviço Brevo.',
        ],
        keywords: 'email e-mail resumo brevo',
      },
      {
        id: 'lembretes',
        q: 'Como funcionam os lembretes de prova e tarefa?',
        a: ['Provas: 3 dias antes, 1 dia antes e/ou na manhã do dia (07:00). Tarefas: 1 dia antes e/ou na manhã do prazo. Você escolhe em Configurações → Notificações. Se a data mudar, os lembretes acompanham a data nova.'],
        keywords: 'lembrete prova tarefa antes manha',
      },
      {
        id: 'resumo-diario',
        q: 'O que é o resumo diário?',
        a: ['Às 20:00 saem, num e-mail só, os avisos que você escolheu receber "no resumo". Se quiser, o resumo também traz o que vem amanhã (aulas, provas, tarefas), por e-mail e/ou no celular — isso se liga em Configurações → Notificações.'],
        keywords: 'resumo diario 20h amanha',
      },
      {
        id: 'silencio',
        q: 'O celular vai tocar de madrugada?',
        a: ['Não, se o silêncio noturno estiver ligado (padrão: 22:00 às 07:00). Notificações desse horário saem quando ele termina.'],
        keywords: 'silencio noite madrugada horario',
      },
      {
        id: 'mensagens-datas',
        q: 'Apareceu uma mensagem de Natal (ou Ano Novo). O que é?',
        a: [
          'Em datas especiais o administrador pode programar uma mensagem para a turma toda. No horário marcado ela entra em Avisos (e no sino), vai como notificação para quem ativou no celular e abre uma vez como janela.',
          'Depois de fechar a janela ela não abre de novo naquele aparelho (o site guarda só um cookie "já vi", sem dado pessoal). A mensagem continua em Avisos.',
        ],
        keywords: 'natal ano novo mensagem janela datas especiais',
      },
    ],
  },
  {
    id: 'mural',
    title: 'Mural dos grupos',
    items: [
      {
        id: 'mural-o-que',
        q: 'O que é o mural?',
        a: [
          'Um espaço de postagens (não é chat) para cada turma, subturma, divisão (ex.: níveis de inglês) e grupo de estudo. Fica em Grupos. Postagens de até 4.000 caracteres, com links, e respostas a cada postagem. Postagens e respostas podem ter até 5 anexos (imagem JPG/PNG, PDF, Word, PowerPoint, Excel ou texto, até 10 MB cada). Material da disciplina continua em Materiais.',
          'Não há mural da turma inteira — para isso já existe o grupo do WhatsApp.',
        ],
        keywords: 'mural grupos postagem postar',
      },
      {
        id: 'mural-quem-ve',
        q: 'Quem lê o que eu posto?',
        a: [
          'Só os membros daquele mural. A liderança não lê murais de que não faz parte; ela só vê uma postagem se alguém a denunciar.',
          'As postagens não são criptografadas de ponta a ponta: ficam no banco de dados do site, protegido e com acesso restrito. Escreva pensando que o grupo inteiro vai ler.',
        ],
        keywords: 'privacidade quem ve ler lideranca',
      },
      {
        id: 'mural-paciente',
        q: 'Posso falar de pacientes no mural?',
        a: [
          'Nunca com dados que identifiquem alguém: nome, iniciais com leito, foto, prontuário, exames com identificação, endereço. Casos clínicos só anonimizados.',
          'Isso é regra do termo de uso (e da LGPD e da ética médica). Postagens assim podem ser denunciadas e removidas.',
        ],
        keywords: 'paciente lgpd sigilo caso clinico anonimo',
      },
      {
        id: 'mural-responsabilidade',
        q: 'Quem responde pelo que é postado?',
        a: ['Quem escreveu. O conteúdo de cada postagem, resposta ou comentário é de responsabilidade exclusiva de quem publicou. O site guarda os dados (veja Privacidade), mas não revisa as postagens antes.'],
        keywords: 'responsabilidade autor conteudo',
      },
      {
        id: 'mural-grupo-estudo',
        q: 'Como crio um grupo de estudo?',
        a: [
          'Em Grupos → "Novo grupo de estudo": dê um nome, escolha os colegas e, se quiser, uma data de fim. Qualquer aluno cria; não há dono nem líder dentro do grupo — todos os membros podem adicionar colegas, mudar nome e data, fixar postagens e encerrar o grupo. Cada um pode sair quando quiser.',
          'Sem data de fim, o grupo se encerra sozinho depois de 60 dias sem postagens (o grupo é avisado 7 dias antes). Encerrado, o mural fica só para leitura.',
        ],
        keywords: 'grupo estudo pbl criar novo membros encerrar sair',
      },
      {
        id: 'mural-editar',
        q: 'Posso editar ou apagar o que postei?',
        a: ['Sim, a qualquer momento (aparece "editado"). Apagar uma postagem apaga as respostas dela junto. O que é apagado some na hora e é excluído de vez do banco em 30 dias.'],
        keywords: 'editar apagar excluir',
      },
      {
        id: 'mural-anexos',
        q: 'Posso mandar fotos e arquivos no mural?',
        a: [
          'Sim. Na caixa de postagem ou de resposta, toque em "Anexar" e escolha até 5 arquivos (imagem JPG/PNG, PDF, Word, PowerPoint, Excel ou texto, até 10 MB cada). Dá para postar só o anexo, sem texto.',
          'Os anexos ficam num armazenamento privado e só abrem para os membros daquele mural, por um link que expira em 2 horas. Nem a liderança vê, a não ser que a postagem seja denunciada. Postagem denunciada esconde os anexos junto.',
          'Apagar a postagem apaga os anexos (de vez em 30 dias); grupo encerrado continua só para leitura e tudo é apagado 6 meses depois. Arquivo enviado e não publicado é apagado em 1 dia.',
          'Nunca envie foto, exame ou documento de paciente com qualquer identificação.',
        ],
        keywords: 'anexo arquivo foto imagem pdf enviar mural grupo pbl',
      },
      {
        id: 'mural-denunciar',
        q: 'Vi algo errado no mural. O que faço?',
        a: [
          'No menu ⋯ da postagem, toque em "Denunciar" e escolha o motivo (dado de paciente, ofensa, outro). A postagem fica oculta na hora para todo o grupo, e quem postou é avisado.',
          'A liderança vê só o item denunciado e decide: restaurar ou remover. Quem denunciou não é identificado para o grupo.',
        ],
        keywords: 'denuncia denunciar ofensa remover moderacao',
      },
      {
        id: 'mural-silenciar',
        q: 'Um grupo posta demais. Dá para silenciar?',
        a: ['Sim: no mural, toque em "Silenciar". Você continua vendo tudo, só não recebe aviso de postagem nova daquele grupo (respostas às suas postagens continuam avisando). A categoria "Mural" também tem ajuste em Configurações → Notificações.'],
        keywords: 'silenciar mudo notificacao mural',
      },
      {
        id: 'mural-quanto-tempo',
        q: 'Por quanto tempo as postagens ficam guardadas?',
        a: ['Enquanto o grupo existir. Grupos de estudo encerrados e murais de períodos que terminaram são excluídos de vez 6 meses depois do fim. Postagens apagadas, em 30 dias.'],
        keywords: 'tempo guardado exclusao 6 meses',
      },
    ],
  },
  {
    id: 'app',
    title: 'App no celular e sem internet',
    items: [
      {
        id: 'instalar',
        q: 'Dá para instalar como app?',
        a: ['Sim. No Android, use o cartão "Instalar" (em Hoje ou Mais) ou o menu do navegador. No iPhone: Safari → Compartilhar → "Adicionar à Tela de Início". O app atualiza sozinho; quando há versão nova aparece "Atualizar".'],
        keywords: 'instalar app pwa tela inicio iphone android',
      },
      {
        id: 'offline',
        q: 'Funciona sem internet?',
        a: [
          'Em parte. O aparelho guarda uma cópia da agenda, tarefas, disciplinas, turma, avisos e revisões por até 7 dias, e o site mostra uma faixa "Sem conexão". Para mudar qualquer coisa, precisa de internet.',
          'O mural não fica guardado no aparelho: só abre com internet.',
        ],
        keywords: 'offline sem internet conexao copia',
      },
      {
        id: 'lento',
        q: 'Por que às vezes o site demora para abrir?',
        a: ['O site fica num servidor próprio que não "dorme", então costuma abrir rápido. Se demorar, confira a internet; se continuar lento, avise a liderança.'],
        keywords: 'lento demora carregando servidor',
      },
      {
        id: 'aparencia',
        q: 'Posso mudar o tema e o tamanho do texto?',
        a: [
          'Sim, em Configurações: modo claro, escuro ou automático (segue o celular) e tamanho do texto.',
          'Em datas especiais o site pode ganhar um enfeite (por exemplo, neve no Natal), ligado pelo administrador. Ele não atrapalha os toques e some se o celular estiver com "reduzir movimento" ligado.',
        ],
        keywords: 'tema escuro claro fonte texto tamanho',
      },
      {
        id: 'apoio',
        q: 'O site está em construção? Como posso apoiar?',
        a: [
          'Sim: o site ainda está sendo construído e algumas partes podem mudar ou falhar. Se algo não funcionar, avise a liderança.',
          'Ele é mantido de forma independente (servidor, domínio e e-mails). Qualquer apoio é bem-vindo e é opcional: em "Apoiar o site" (barra lateral no computador ou em Mais no celular) há um QR Code Pix e o Pix copia e cola. O aviso aparece sozinho só na primeira vez em cada aparelho.',
        ],
        keywords: 'apoio apoiar doacao doar pix construcao beta',
      },
    ],
  },
  {
    id: 'privacidade',
    title: 'Privacidade e seus dados',
    items: [
      {
        id: 'dados-quais',
        q: 'Que dados meus o site guarda?',
        a: [
          'Do relatório de alunos: nome, código de matrícula, situação e turma/subturma. Da sua conta: e-mail institucional, senha (embaralhada), aparelhos conectados e suas preferências.',
          'Do uso: tarefas marcadas, revisões, compromissos pessoais, comentários, grupos, postagens do mural, avisos recebidos e aparelhos com notificação ativada.',
          'O site não usa anúncios, não vende dados e não usa rastreadores de terceiros.',
        ],
        keywords: 'dados pessoais lgpd guardados coletados',
      },
      {
        id: 'dados-onde',
        q: 'Onde os dados ficam?',
        a: ['Site, aplicação, banco de dados e arquivos ficam num servidor próprio da turma (VPS da Hostinger), no Brasil. E-mails saem pelo Brevo. Há cópia de segurança do servidor, guardada por no máximo 90 dias.'],
        keywords: 'onde servidor hostinger vps brasil backup',
      },
      {
        id: 'dados-responsavel',
        q: 'Quem é responsável pelos dados?',
        a: ['O administrador do site, Willen Leolatto. O texto completo está em Privacidade e termo de uso (link no fim desta página).'],
        keywords: 'responsavel controlador lgpd contato',
      },
      {
        id: 'dados-direitos',
        q: 'Posso ver, corrigir ou apagar meus dados?',
        a: ['Sim, é seu direito pela LGPD. Peça ao administrador do site (contato na página de Privacidade). A exclusão da conta pelo próprio site ainda vai ser feita; por enquanto o pedido é atendido pelo administrador.'],
        keywords: 'apagar conta excluir corrigir direitos lgpd',
      },
    ],
  },
]
