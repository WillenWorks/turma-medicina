import type { ReactNode } from 'react'
import { useAuthOptions } from '../lib/cohort'

/** Termo de uso + aviso de privacidade (versão beta, spec 0018). Mudança de conteúdo = nova versão no servidor. */
export function PrivacyPage() {
  const { cohort } = useAuthOptions()
  // Turmas da plataforma (spec 0027): a turma é a controladora e o MemoryMed, o operador. A turma padrão mantém o texto original.
  const platform = cohort.isDefault === false
  return (
    <article className="space-y-6 leading-relaxed">
      <header>
        <p className="inline-block rounded-full bg-gold-100 px-3 py-1 text-xs font-bold tracking-wide text-gold-700 uppercase">Versão beta · dezembro de 2026</p>
        <h1 className="mt-3 text-3xl md:text-4xl">Termo de uso e aviso de privacidade</h1>
        <p className="mt-2 text-ink-muted">
          {platform ? (
            <>
              Do site da turma <strong>{cohort.name}</strong>, na plataforma MemoryMed. Sem vínculo oficial com a instituição de ensino.
            </>
          ) : (
            <>
              Do site da turma de Medicina Unifacvest 2026–2032. É um projeto da própria turma, sem fins lucrativos e sem vínculo oficial com a
              instituição.
            </>
          )}{' '}
          Este texto é uma primeira versão e pode ser revisado; quando mudar, o site pede um novo aceite.
        </p>
      </header>

      <Section title="1. Quem é o responsável">
        {platform ? (
          <p>
            O responsável pelo tratamento dos dados (controlador, na LGPD) é a turma <strong>{cohort.name}</strong>, representada pela
            administração da turma no site (quem pediu a criação da turma e quem ela indicar). O <strong>MemoryMed</strong> hospeda e mantém a
            plataforma e trata os dados só para fazê-la funcionar, seguindo as instruções da turma (operador, na LGPD). Para qualquer pedido sobre
            seus dados, fale com a administração ou a liderança da sua turma.
          </p>
        ) : (
          <p>
            O responsável pelo tratamento dos dados (controlador, na LGPD) é o administrador do site, <strong>Willen Leolatto</strong>, aluno da
            turma. Para qualquer pedido sobre seus dados, fale com ele pessoalmente, pelo grupo da turma ou pela liderança, que encaminha.
          </p>
        )}
      </Section>

      <Section title="2. Responsabilidade pelo conteúdo">
        <p>
          <strong>Tudo o que um usuário escreve ou envia no site — postagens, respostas e anexos (imagens e arquivos) no mural, comentários, nomes de grupos — é de responsabilidade
          exclusiva de quem escreveu.</strong> O site guarda e exibe esse conteúdo, mas não o revisa antes da publicação. Itens denunciados ficam
          ocultos e são revisados pela liderança da turma, que pode restaurá-los ou removê-los.
        </p>
      </Section>

      <Section title="3. Regras de uso">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Nada que identifique paciente</strong>: nome, iniciais com leito, foto, prontuário, exames ou documentos com identificação, no texto ou em anexos.
            Casos clínicos, só anonimizados. Isso vale para todo o site e segue a LGPD e o sigilo profissional.
          </li>
          <li>Respeito: nada de ofensa, assédio, discriminação ou exposição de colegas, professores ou terceiros.</li>
          <li>Não compartilhe sua senha nem o link pessoal da agenda.</li>
          <li>Material protegido por direito autoral: compartilhe pelos canais da disciplina, conforme a orientação dos professores.</li>
        </ul>
        <p>Descumprir as regras pode levar à remoção do conteúdo e, em casos graves, ao bloqueio da conta.</p>
      </Section>

      <Section title="4. Que dados guardamos e para quê">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Do relatório de alunos da turma</strong>: nome, código de matrícula, situação e turma/subturma — para confirmar que só alunos da
            turma entram e para mostrar a agenda certa.
          </li>
          <li>
            <strong>Da conta</strong>: e-mail institucional{platform ? ' (ou o e-mail usado num convite da turma)' : ''}, senha (guardada embaralhada, irreversível), aparelhos conectados e preferências — para
            entrar com segurança e lembrar suas escolhas.
          </li>
          <li>
            <strong>Do uso</strong>: tarefas marcadas, revisões, compromissos pessoais, comentários, grupos, postagens do mural e seus anexos (imagens e arquivos, visíveis só aos membros do mural), avisos e aparelhos
            com notificação — para o site funcionar. Também os dias em que você usou o site (só a data), para medir o uso da turma em
            números gerais.
          </li>
          <li>
            <strong>Dos professores</strong>: nome, disciplinas, e-mail e WhatsApp de contato — só os que a liderança cadastra a partir de
            canais divulgados à turma (de preferência o e-mail institucional), para facilitar o contato dos alunos. Ficam visíveis apenas para
            quem entrou no site; o professor pode pedir correção ou remoção a qualquer momento.
          </li>
          <li>
            <strong>Registros técnicos</strong>: tentativas de login com senha errada (por 15 minutos, contra ataques) e registros de erro do
            servidor.
          </li>
        </ul>
        <p>Sem anúncios, sem venda de dados e sem rastreadores de terceiros.</p>
      </Section>

      <Section title="5. Quem vê o quê">
        <ul className="list-disc space-y-1 pl-5">
          <li>Colegas veem seu nome nas listas da turma, nos grupos, nos comentários e nas postagens.</li>
          <li>Compromissos pessoais e marcações de tarefas e revisões são só seus (tarefas mostram apenas o total de quem concluiu).</li>
          <li>Cada mural é lido só pelos membros dele. A liderança vê apenas itens denunciados.</li>
          <li>
            {platform
              ? 'A administração da turma gerencia a lista de alunos e os acessos. A equipe do MemoryMed tem acesso técnico ao banco de dados para manter a plataforma funcionando e só o usa para isso ou a pedido da turma.'
              : 'O administrador tem acesso técnico ao banco de dados para manter o site funcionando e só o usa para isso ou para atender a um pedido seu ou a uma denúncia.'}
          </li>
          <li>
            As ações de administração (aprovar acessos, mudar papéis, importar a lista de alunos, criar convites, passar de período) e as
            exclusões de conta ficam registradas: quem fez, o quê e quando, sem o conteúdo enviado. Só o admin da turma vê esse registro.
          </li>
        </ul>
      </Section>

      <Section title="6. Onde os dados ficam e segurança">
        <p>
          Site, aplicação, banco de dados e arquivos num servidor {platform ? 'da plataforma MemoryMed' : 'próprio da turma'}{' '}
          (<strong>VPS da Hostinger</strong>, no{' '}
          <strong>Brasil</strong>); e-mails pelo <strong>Brevo</strong>; notificações no celular pelo serviço de push do seu navegador (Google,
          Apple ou Mozilla). Toda a comunicação é cifrada (HTTPS), o banco de dados não fica exposto na internet e há cópia de segurança do
          servidor.
        </p>
        <p>
          As mensagens do mural <strong>não</strong> são criptografadas de ponta a ponta: ficam no banco de dados do site, com acesso restrito.
        </p>
      </Section>

      <Section title="7. Por quanto tempo">
        <ul className="list-disc space-y-1 pl-5">
          <li>Postagens do mural apagadas ou removidas: excluídas de vez em até 30 dias.</li>
          <li>Murais de grupos encerrados e de períodos que terminaram: excluídos de vez 6 meses depois do fim.</li>
          <li>Cópias de segurança: no máximo 90 dias.</li>
          <li>Registro das ações de administração: enquanto a turma usar o site.</li>
          <li>Os demais dados: enquanto você fizer parte da turma ou até você excluir a conta.</li>
        </ul>
      </Section>

      <Section title="8. Seus direitos">
        <p>
          Pela LGPD você pode saber quais dados temos, pedir correção, pedir exclusão e retirar o consentimento. Em{' '}
          <strong>Mais → Configurações → Seus dados</strong> você baixa um arquivo com tudo o que o site guarda sobre você e exclui a sua
          conta. Para os outros pedidos, fale com {platform ? 'a administração da turma' : 'o administrador'} (item 1).
        </p>
      </Section>

      <p className="border-t border-line pt-4 text-sm text-ink-muted">
        Dúvidas sobre como o site funciona? Veja a <a href="/ajuda" className="font-semibold text-brand underline">Central de ajuda</a>.
      </p>
    </article>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl">{title}</h2>
      {children}
    </section>
  )
}
