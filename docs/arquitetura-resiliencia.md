# Arquitetura de resiliência

## CQRS

- **Queries:** unidades, detalhes CNES, análises CNES, alertas e malhas do IBGE são operações somente de leitura.
- **Commands:** a triagem é tratada como comando, pois consome recursos externos e produz uma decisão.
- Os nomes das chaves (`query:*` e `command:*`) impedem colisões entre os dois fluxos.

## Idempotência e race conditions

- `POST /api/triage` aceita `Idempotency-Key`.
- A mesma chave e o mesmo payload compartilham a execução e devolvem o mesmo resultado.
- A mesma chave com outro payload recebe HTTP `409`.
- Falhas não ficam memorizadas, permitindo uma tentativa posterior.
- O cliente mantém uma única chave durante a execução e bloqueia envios concorrentes.

## Cache stampede e stale-while-revalidate

`cachedQuery` mantém cache fresco, janela stale e uma única Promise por chave. Se várias requisições pedirem o mesmo município ou CNES simultaneamente, apenas a primeira consulta a fonte externa; as demais reutilizam o resultado ou aguardam a mesma execução.

Aplicado a:

- unidades CNES por município;
- malha territorial do IBGE;
- ficha completa do CNES;
- resumo por IA da ficha;
- SISS-Geo e calendário do PNI.

## Dual write, outbox e DLQ

O comando não escreve diretamente em dois destinos. Depois da conclusão, registra um evento sanitizado `triage.completed` na outbox, sem texto clínico, imagem, áudio ou localização. Falhas de comandos e de atualização de cache são enviadas à dead-letter queue (DLQ) limitada.

## Limite da implantação atual

Cache, idempotência, outbox e DLQ são mantidos no processo da função. Isso elimina concorrência duplicada dentro da mesma instância, mas não oferece garantia global entre várias instâncias serverless. Garantias distribuídas e persistentes exigem conectar o mesmo contrato a Redis/KV e uma outbox transacional em banco. Não se deve anunciar garantia “exactly once”; o contrato implementado é idempotente e seguro para repetição.
