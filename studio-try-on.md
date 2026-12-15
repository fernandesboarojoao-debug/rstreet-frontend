# R Street Studio | Provador privado

Esta versão não habilita inferência contratada. Somente a prévia da branch
codex/r-street-studio é alvo do teste. Não promover para produção.

## Dois resultados diferentes

- Encaixe no aparelho: o MediaPipe separa tecido de pele e fundo. O Studio remapeia
  texturas de camiseta e calça sobre a roupa existente. Não encurta mangas,
  não troca o formato da roupa e não mede o corpo. Tênis lateral é manual.
  A imagem e as máscaras ficam em memória durante a sessão. Excluir, fechar,
  sair da página ou deixar a sessão inativa por 10 minutos descarta a cópia local.
- Foto gerada: caminho opcional separado, com autorização específica antes de enviar.
  Gera uma imagem com três peças de uma vez, sem ajustes manuais nem carteira.
  Não há garantia de fidelidade de rosto, corte, cor, estampa ou logotipo.

## Piloto ainda desativado

Só habilitar depois de autorização expressa para contratação, custo e tratamento
externo. Usar apenas um deployment de teste restrito. Não compartilhar o link
com terceiros durante o piloto. Nada em variáveis públicas ou no repositório.

O endpoint de prévia requer os seguintes nomes de variáveis protegidas:
STUDIO_PAID_PROVIDER (fashn-max-2k), STUDIO_FASHN_KEY, STUDIO_QUOTA_URL e
STUDIO_QUOTA_TOKEN (Redis REST da Upstash) e STUDIO_MAX_RENDERS (1 a 20).
A cota total é reservada antes do envio. Não usar Redis com expulsão de chaves.
Não excluir o conjunto de reservas: ele impede repetições e não expira ao trocar
a versão. O banco de cota recebe só o hash de um identificador aleatório e o limite,
não recebe a foto. Falhas e timeouts podem consumir reserva; conferir no provedor.
O limite local por navegador não é uma autenticação. Não abrir esse piloto ao
público sem controle de acesso por usuário, cota individual no servidor e revisão de privacidade.

O servidor recusa produção, domínio diferente do deployment, conteúdo inválido,
ausência de consentimento e ausência de cota. Não existe botão de ativação no
cliente. O serviço não repete o POST. Fechar cancela a espera local, não uma
geração que já começou. A FASHN recebe as imagens em base64. Segundo sua política,
a entrada é descartada ao término com limpeza de segurança em um dia e a saída
fica disponível por 60 minutos. Parâmetros técnicos podem ser retidos.

Quality 2K: 2 créditos por foto. A US$ 0,075/crédito, as projeções para 100,
1.000 e 10.000 fotos são US$ 15, US$ 150 e US$ 1.500. Não incluem outros serviços,
tributos, câmbio ou compra mínima. Confirmar as condições antes de ativar.

- https://docs.fashn.ai/api-reference/tryon-max
- https://help.fashn.ai/plans-and-pricing/api-pricing
- https://docs.fashn.ai/api-overview/data-retention-privacy

Validação local do endpoint: node --test studio-try-on.test.cjs (serviços simulados).
Antes de usar fotos de clientes, validar com imagens autorizadas de teste,
incluindo peças estampadas, sobreposição de braços, diferenças de iluminação,
calçados e fidelidade da identidade. Comparar com a imagem original e o catálogo.
