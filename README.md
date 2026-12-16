# Dieta

Site estático (GitHub Pages, sem build) com o consumo por dia e por mês, uma página por pessoa:

- `gabriel/`: página do Gabriel
- `kakau/`: página da Kakau

Cada pasta tem os próprios dados em `dados/`:

- `refeicoes.csv`: uma linha por alimento: `data,refeicao,alimento,qtd_g,kcal,prot,carb,gord`
- `dias.csv`: observações do dia, opcional: `data,obs`
- `perfil.csv`: peso, altura, idade, gasto diário estimado e metas. Valor `pendente` aparece na página como "a preencher"

`app.js` e `estilo.css`, na raiz, são compartilhados pelas duas páginas. Ao mudar um deles, aumente o `?v=` nos `index.html`.

Cores do dia: verde até a meta de kcal, amarelo entre a meta e o gasto, vermelho acima do gasto. Ficam sem cor o dia de hoje (enquanto não passar da meta) e dias com menos da metade da meta.

Para atualizar, edite os CSVs e envie. Os dados aparecem assim que o Pages publicar (cerca de 1 minuto).
