# Dieta e Treino

Página simples (GitHub Pages, sem build) com o consumo por dia e por mês.

- `dados/refeicoes.csv`: uma linha por alimento: `data,refeicao,alimento,qtd_g,kcal,prot,carb,gord`
- `dados/dias.csv`: uma linha por dia (treino, cardio, observação): `data,treino,cardio_min,obs`
- `dados/perfil.csv`: peso, altura, idade, gasto diário estimado e metas diárias (kcal, proteína, carboidrato, gordura). A página mostra as metas no título das colunas e o saldo de cada dia
- `index.html`: a página, que lê os CSVs a cada abertura

Para atualizar, edite os CSVs e envie. A página busca os dados sem cache, então aparecem assim que o Pages publicar (cerca de 1 minuto).
