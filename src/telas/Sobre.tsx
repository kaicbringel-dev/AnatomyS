declare const __APP_VERSAO__: string
export function Sobre() {
  return (
    <main className="pagina">
      <h1>Sobre o AnatomyS</h1><p className="ajuda">Versão {__APP_VERSAO__.replace(/^(\d+)\.(\d+)\.\d+-beta\.(\d+)$/, '$1.$2 beta $3')}</p>
      <p>Um atlas em 3D para treinar anatomia: ver, lembrar o nome e rever no dia certo.</p>
      <section><h2>Colocar na tela inicial</h2>
        <p><b>iPhone e iPad:</b> abra no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p>
        <p><b>Android:</b> abra no Chrome, toque no menu e depois em “Instalar app” ou “Adicionar à tela inicial”.</p>
        <p>No iPhone, instale antes de começar a estudar: o app da tela inicial guarda o progresso separado do Safari. Depois de abrir uma vez com internet e esperar uns segundos, funciona sem conexão.</p></section>
      <section><h2>Como a revisão decide o dia</h2>
        <p>Cada resposta ajusta quando a estrutura volta. Se você erra, ela reaparece na mesma rodada e no dia seguinte. Se acerta, o intervalo cresce, mais devagar quando você marca que foi difícil. O cálculo é o FSRS, o mesmo tipo usado em aplicativos de flashcards.</p></section>
      <section><h2>Limites</h2>
        <p>O corpo do modelo é masculino. Útero, ovários, tubas e vagina não aparecem. Também faltam peças separadas para o íleo, o ceco e o reto, que estão unidos às vizinhas, e não há modelo do nervo frênico, dos fascículos medial e lateral do plexo braquial nem do lobo da ínsula.</p>
        <p>As dicas e os textos foram escritos para estudo e podem ter falhas. Em caso de dúvida, vale o atlas adotado no seu curso. Não use para diagnóstico ou tratamento.</p></section>
      <section><h2>Créditos e licenças</h2>
        <ul className="creditos">
          <li>Modelos e nomes: <a href="https://www.z-anatomy.com/" target="_blank" rel="noreferrer">Z-Anatomy</a>, atlas livre de anatomia, CC BY-SA 4.0. Autores: Gauthier Kervyn, Marcin Zielinski e Lluis Vinent.</li>
          <li>Base dos modelos: BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japão. Autor: Kousaku Okubo.</li>
          <li>Encéfalo: Brainder e “White matter”, University of Washington.</li>
          <li>Nervos cranianos e forames: University of Dundee, CAHID, CC BY 4.0.</li>
          <li>Orelha interna: University of Dundee School of Medicine, CC BY-NC-SA 4.0.</li>
          <li>Rim: lissiecowley, CC BY-NC 4.0.</li>
          <li>Nomes em português: Ana Teresa Bigio.</li>
          <li>Letra: Atkinson Hyperlegible Next, Braille Institute, OFL.</li>
        </ul>
        <p>As malhas foram simplificadas e comprimidas, e os dados de anatomia deste site seguem a licença CC BY-SA 4.0. Algumas peças não permitem uso comercial, por isso o site não pode ser vendido nem ter anúncios.</p></section>
    </main>
  )
}
