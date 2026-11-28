# Análise de creators com APIs oficiais

## YouTube (implementado)

`/analyze` recebe um handle público do YouTube e chama `POST /api/analyze/youtube`.
A rota usa a YouTube Data API v3 para consultar o canal, até 20 vídeos recentes e até
100 comentários de cada um dos 4 vídeos mais recentes. O relatório limita a análise
semântica a 80 comentários e reconhece objetos em até 3 miniaturas públicas.

Configure no servidor:

```env
YOUTUBE_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

Ative a YouTube Data API v3 no projeto Google Cloud associado à chave e habilite
restrições de API e de origem/servidor adequadas. As chaves nunca são enviadas ao
navegador.

### Métricas derivadas

- **Views medianas por vídeo:** mediana das contagens públicas dos vídeos coletados.
- **Views por dia:** contagem acumulada dividida pela idade do vídeo em dias, com
  idade mínima de um dia.
- **Engajamento público mediano:** mediana de `(likes + comentários) / views × 100`,
  somente em vídeos com views, likes e comentários disponíveis.
- **Views / inscritos:** views medianas divididas por inscritos públicos. Não é
  calculado quando inscritos estão ocultos.
- **Desempenho atípico:** compara views/dia entre a amostra. Só sinaliza quando há ao
  menos 10 vídeos e o valor é pelo menos 3× a mediana, com limiar robusto adicional.

As contagens são observações da API, não previsões de vendas. Um outlier pode ser
viralização legítima; a YouTube Data API pública não fornece o histórico de views por
hora/dia necessário para provar picos artificiais, compra de tráfego ou fraude.

### Análise semântica e visual

O Gemini recebe metadados e descrições dos vídeos, até 80 comentários públicos sem
identificador de autor e até 3 miniaturas. Retorna tom de voz, valores e nichos com
evidências, vocabulário, temas sensíveis explicitamente abordados, sentimento e temas
de comentários, interesses sugeridos em forma agregada e objetos visíveis nas
miniaturas. A aplicação calcula as contagens e percentuais de sentimento/temas a
partir dos índices retornados, não de valores numéricos inventados pelo modelo.

Interesses inferidos não devem ser interpretados como perfil demográfico nem como
representação de toda a audiência. A análise não infere idade, gênero, etnia, religião,
saúde, orientação sexual, política ou outros atributos sensíveis. Evidências geradas
por IA precisam de revisão humana.

Para transparência, a tela exige confirmação de autorização/base legal antes de
processar. Comentários e miniaturas são encaminhados ao projeto Gemini configurado,
não são armazenados pelo app e os identificadores dos comentaristas não são coletados.
O operador precisa cumprir os termos das plataformas, a legislação aplicável e as
condições do provedor de IA.

## Limites de Instagram e TikTok

O fluxo implementado não tenta contornar as permissões das plataformas:

- Instagram Graph API é voltada a contas profissionais autenticadas/autorizadas; os
  insights e comentários disponíveis dependem das permissões aprovadas e da conta
  conectada.
- TikTok Display API exige autorização do usuário e expõe perfil básico e vídeos
  autorizados; ela não fornece o corpus de comentários necessário para esta análise.

Para incluir essas redes, é necessário implementar OAuth, consentimento por creator,
revisão/aprovação de aplicativo e escopos adequados. Não se deve apresentar
indisponibilidade de métricas como zero nem preencher dados ausentes por estimativa.

## Execução e operação

Em `web/`, copie `.env.example` para `.env.local`, configure as chaves e rode `npm run dev`.
A rota limita a 4 análises por IP em 15 minutos, em memória por processo. Deploys com
múltiplas instâncias devem usar limitação compartilhada. Não há persistência de histórico;
cada solicitação coleta e analisa uma amostra nova.
