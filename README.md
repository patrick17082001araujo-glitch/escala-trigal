# Escala Trigal

Escala da Trigal Padaria, em Sapiranga/RS. Funciona no celular, sem login e sem servidor. Os dados ficam no próprio aparelho.

O aplicativo abre em quatro abas: **Como é hoje**, **Nova escala 5x2**, **Escala da semana / mês** e **Custos**. Toque em **Usar exemplo da Trigal** para carregar a equipe de exemplo. Toque num nome para marcar, dia a dia, se a pessoa trabalha e qual é a entrada, a saída e a pausa.

## Instalar no celular Android

1. Abra o endereço no Chrome.
2. Toque nos três pontinhos.
3. Toque em **Adicionar à tela inicial** ou **Instalar aplicativo**.
4. Toque em **Adicionar**.

Depois da primeira abertura, a escala abre mesmo sem internet.

O guia completo está em [GUIA.md](GUIA.md) e também na tela **Ajuda**.

## Desenvolvimento

```bash
npm install
npm test
npm run dev
npm run build
npm run build:single
```

`dist/` é o aplicativo instalável. `dist-single/index.html` é um único arquivo, com o JavaScript e o CSS dentro, para hospedar em qualquer lugar.

## O que a escala respeita

- A padaria abre de segunda a sábado e fecha no domingo.
- Cada pessoa em tempo integral folga o domingo e mais 1 dia na semana. O dia de folga muda toda semana.
- Descanso mínimo de 11 horas entre um dia e outro.
- No máximo 6 dias seguidos de trabalho.
- Aviso ao passar de 42 horas na semana, e também do limite antigo de 44 horas.
- Quem trabalha menos dias entra nos horários que ficaram descobertos.

Os horários de 8 horas da produção e o horário da faxineira estão marcados como **a confirmar**.
