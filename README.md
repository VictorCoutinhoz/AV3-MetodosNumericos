# AV3 — Métodos Numéricos

Calculadora em Python para resolver as questões da disciplina e acompanhar os resultados em tabelas.

## Interface no navegador

No Windows, dê dois cliques em **abrir_interface.bat**. Ou execute:

```bash
python interface.py
```

A calculadora abre em **http://127.0.0.1:8765**. Mantenha o processo Python
aberto enquanto usa a interface; `Ctrl+C` encerra o servidor. Não há dependências extras.
Se a porta estiver ocupada, use `python interface.py --porta 8766`.

Selecione um dos oito métodos, cole a expressão e preencha os campos.
As questões das *Notas de Aula – Métodos Numéricos Aplicados* estão no seletor
**Abrir exercício** do método correspondente. Ao escolher um item, os campos são
preenchidos. Nos métodos de raiz, você pode calcular
uma iteração específica (como **p3**) ou usar uma tolerância (como **10^-2**).
Uma raiz exata pode encerrar antes da iteração pedida. A tabela mostra o caminho do cálculo.

- Cole só a expressão: `sqrt(x)-cos(x)`, não o enunciado ou `f(x)=...=0`.
- Também aceita `√x`, `x³`, `−` e produtos como `3(x+1)(x-1/2)(x-1)`.
- Nos campos numéricos, `1,5` e `1.5` são aceitos. Nas funções, use ponto decimal.
- Para sistemas, escreva uma função por linha com `t`, `y1`, `y2`, etc.
  Separe os valores iniciais por ponto e vírgula: `0; 1`.
- Nos métodos de EDO, `h` deve dividir o intervalo; a interface aceita até 5.000 passos.
- Na aba **Resolução**, **Próxima linha** revela uma conta por vez. Quando a etapa
  termina, o mesmo botão passa para a **Próxima iteração** (ou o **Próximo passo**)
  e, na última, mostra o resultado. **Reproduzir** escreve as contas da etapa
  automaticamente. Para consultar outra etapa já completa, escolha o número no
  topo do quadro ou clique no número da linha na aba **Tabela**.
- **Copiar tabela** copia os valores completos para colar em uma planilha.

### Salvar exercícios e exemplos

Escolha o método e clique em **Novo exercício** ou parta de uma questão das notas.
Preencha a função e os dados do cálculo. Em **Salvar exercício**, dê um nome e
confira os valores antes de confirmar. Na bisseção, por exemplo, ficam guardados
o intervalo e o critério escolhido (iteração ou tolerância com limite de iterações).
Você também pode classificar o item como exemplo de aula e incluir uma referência ou observação.

Os itens pessoais aparecem em **Abrir exercício** em qualquer método. Ao escolher
um deles, a calculadora abre o método correspondente com os valores salvos.
Use **Salvar alterações** para atualizar o original ou **Salvar uma cópia** para
comparar outra configuração depois. **Excluir** aparece ao abrir um item pessoal.

Os itens ficam em `meus_exercicios.json`, na pasta do projeto. Para guardar uma
cópia ou levar os exercícios para outro computador, copie esse arquivo. Ele não
vai para o Git.

### Valores iniciais do Adams-Bashforth

O seletor **Valores iniciais · w₁, w₂, w₃** define de onde vêm os três valores
que o método precisa além de `w0`:

- **Runge-Kutta 4:** três passos de RK4, como é feito quando não há outra fonte.
- **Solução exata:** `w1 = y(a+h)`, `w2 = y(a+2h)` e `w3 = y(a+3h)`, usando o
  campo **Solução exata · y(t)**. É o que os exercícios 1a, 1b e 1c pedem.
- **Informar:** valores digitados, separados por ponto e vírgula.

Com a solução exata preenchida, a tabela mostra `y(t)` e o erro de cada passo
em qualquer um dos três modos. Assim dá para comparar os inícios.

## Executar no terminal

Com **Python 3.9+**, na pasta do projeto:

```bash
python main.py
```

Escolha um método e informe os dados. Não é necessário instalar bibliotecas.

## Métodos

| Opção | Método |
| :---: | --- |
| 1 | [Bisseção](metodos/bissecao.py) |
| 2 | [Newton](metodos/newton.py) |
| 3 | [Euler](metodos/euler.py) |
| 4 | [Ponto médio](metodos/ponto_medio.py) |
| 5 | [Euler modificado](metodos/euler_modificado.py) |
| 6 | [Runge-Kutta de quarta ordem](metodos/runge_kutta_4ordem.py) |
| 7 | [Runge-Kutta de quarta ordem para sistemas](metodos/runge_kutta_sistemas.py) |
| 8 | [Adams-Bashforth de quarta ordem](metodos/adams_bashforth_4ordem.py) |

**0** encerra o programa.

Expanda um método para ver a ideia, o algoritmo resumido e um exemplo de uso.
Nas EDOs, `w` aproxima `y(t)`, `alfa = y(a)` e `N = (b-a)/h`.

<details>
<summary><strong>1 — Bisseção</strong></summary>

Encontra uma raiz de `f(x) = 0` dividindo o intervalo ao meio. A função deve ser
contínua no intervalo e ter sinais opostos nos extremos, ou uma raiz em um deles.

**Algoritmo resumido**

```text
Se um extremo for raiz, retorne esse extremo.
Repita até o limite de iterações:
    p = a/2 + b/2
    Se f(p) = 0 ou (b-a)/2 < TOL: retorne p
    Se f(a) e f(p) têm sinais opostos: b = p
    Senão: a = p
```

**Como usar:** escolha **1** e informe:

```text
Função: x^3 + 4*x^2 - 10
Intervalo: [1, 2]
Tolerância: 0.002
Máximo de iterações: Enter para usar 1000
```

Resultado: **raiz ≈ 1.365234375**.

</details>

<details>
<summary><strong>2 — Newton</strong></summary>

Encontra uma raiz a partir de um chute, usando a derivada para corrigir cada
aproximação. A derivada é calculada por regras programadas no projeto.
Na interface, clique em **Calcular derivada** para ver `f′(x)` e depois em
**Calcular aproximação** para executar as iterações.

**Algoritmo resumido**

```text
Repita até o limite de iterações:
    Se f(p0) = 0: retorne p0
    Se f'(p0) = 0: informe erro
    p = p0 - f(p0)/f'(p0)
    Se f(p) = 0 ou |p-p0| < TOL: retorne p
    p0 = p
```

**Como usar:** escolha **2** e informe:

```text
Função: x^2 - 2
p0 ou intervalo: 1
Tolerância: 10^-6
Máximo de iterações: Enter para usar 1000
```

Resultado: **raiz ≈ 1.4142135624**. Se informar um intervalo, o programa usa
seu ponto médio como chute; isso não garante que a raiz fique dentro dele.

</details>

<details>
<summary><strong>3 — Euler</strong></summary>

Aproxima a solução de `y' = f(t, y)` usando a inclinação no início de cada passo.

**Algoritmo resumido**

```text
t = a; w = alfa
Para i de 1 até N:
    w = w + h*f(t, w)
    t = a + i*h
```

**Como usar:** escolha **3** e informe:

```text
Função: y - t^2 + 1
Intervalo: [0, 2]
Condição inicial: 0.5
Passo h: 0.2
```

Resultado: **y(2) ≈ 4.8657845**, após 10 passos.

</details>

<details>
<summary><strong>4 — Ponto médio</strong></summary>

É um Runge-Kutta de segunda ordem: estima um valor na metade do passo e usa
a inclinação nesse ponto para avançar.

**Algoritmo resumido**

```text
t = a; w = alfa
Para i de 1 até N:
    k1 = f(t, w)
    k2 = f(t + h/2, w + h*k1/2)
    w = w + h*k2
    t = a + i*h
```

**Como usar:** escolha **4** e informe:

```text
Função: y - t^2 + 1
Intervalo: [0, 2]
Condição inicial: 0.5
Passo h: 0.2
```

Resultado: **y(2) ≈ 5.2903695**, após 10 passos.

</details>

<details>
<summary><strong>5 — Euler modificado</strong></summary>

É um Runge-Kutta de segunda ordem: faz uma previsão com Euler e avança usando
a média das inclinações inicial e prevista no fim do passo.

**Algoritmo resumido**

```text
t = a; w = alfa
Para i de 1 até N:
    k1 = f(t, w)
    k2 = f(t + h, w + h*k1)
    w = w + h*(k1 + k2)/2
    t = a + i*h
```

**Como usar:** escolha **5** e informe:

```text
Função: y - t^2 + 1
Intervalo: [0, 2]
Condição inicial: 0.5
Passo h: 0.2
```

Resultado: **y(2) ≈ 5.2330546**, após 10 passos.

</details>

<details>
<summary><strong>6 — Runge-Kutta de quarta ordem</strong></summary>

Combina quatro inclinações: uma no início, duas no meio e uma no fim do passo.
Os incrementos `k1` a `k4` já incluem o fator `h`.

**Algoritmo resumido**

```text
t = a; w = alfa
Para i de 1 até N:
    k1 = h*f(t, w)
    k2 = h*f(t + h/2, w + k1/2)
    k3 = h*f(t + h/2, w + k2/2)
    k4 = h*f(t + h, w + k3)
    w = w + (k1 + 2*k2 + 2*k3 + k4)/6
    t = a + i*h
```

**Como usar:** escolha **6** e informe:

```text
Função: y - t^2 + 1
Intervalo: [0, 2]
Condição inicial: 0.5
Passo h: 0.2
```

Resultado: **y(2) ≈ 5.3053630**, após 10 passos.

</details>

<details>
<summary><strong>7 — Runge-Kutta de quarta ordem para sistemas</strong></summary>

Resolve simultaneamente `yj' = fj(t, y1, ..., ym)`. Usa um laço para os passos
no tempo e laços para as equações. Todos os componentes de um estágio são
calculados antes do próximo; os incrementos `k1` a `k4` já incluem `h`.

**Algoritmo resumido**

```text
t = a; w = alfa (lista dos valores iniciais)
Para i de 1 até N:
    Para cada equação j: k1[j] = h*fj(t, w)
    Para cada equação j: k2[j] = h*fj(t+h/2, w+k1/2)
    Para cada equação j: k3[j] = h*fj(t+h/2, w+k2/2)
    Para cada equação j: k4[j] = h*fj(t+h, w+k3)
    Para cada equação j:
        w[j] = w[j] + (k1[j]+2*k2[j]+2*k3[j]+k4[j])/6
    t = a+i*h
```

As somas `w+k/2` acima são feitas componente por componente.

**Como usar:** escolha **7** e informe:

```text
Quantidade de equações: 2
Função de y1': y2
Função de y2': -y1
Intervalo: [0, 1]
Condição inicial y1(a): 0
Condição inicial y2(a): 1
Passo h: 0.1
```

Resultado: **y1(1) ≈ 0.8414705**, **y2(1) ≈ 0.5403030**.
A solução exata desse exemplo é `y1(t) = sin(t)`, `y2(t) = cos(t)`.
Use `t`, `y1`, `y2`, etc. nas expressões. A tabela mostra cada variável por passo.

</details>

<details>
<summary><strong>8 — Adams-Bashforth de quarta ordem</strong></summary>

É um método explícito de quatro passos: combina a inclinação atual e as três
anteriores. Precisa de `w0`, `w1`, `w2` e `w3` para começar.

**Algoritmo resumido**

```text
w[0] = alfa
Obtenha w[1], w[2] e w[3]: informados ou calculados com RK4.
t[i] = a + i*h
Para i de 3 até N-1:
    w[i+1] = w[i] + h/24 * (55*f(t[i], w[i]) - 59*f(t[i-1], w[i-1])
                           + 37*f(t[i-2], w[i-2]) - 9*f(t[i-3], w[i-3]))
```

**Como usar:** escolha **8** e informe:

```text
Função: y - t^2 + 1
Intervalo: [0, 2]
Condição inicial: 0.5
Passo h: 0.2
w1,w2,w3: Enter para calcular com RK4
```

Ou informe os três valores separados por vírgulas, correspondentes aos tempos
`a+h`, `a+2h` e `a+3h`. O intervalo deve ter pelo menos quatro passos.

Com os iniciais calculados por RK4: **y(2) ≈ 5.3075082**. O primeiro avanço
por Adams-Bashforth ocorre em `t = 0.8`, com **y(0.8) ≈ 2.1272892**.

</details>

## Dicas de entrada

- Decimais com ponto: `0.25`. Intervalos: `0,2` ou `[0, 2]`.
- Potências: `x^2` ou `x**2`. Tolerância: `10^-4`.
- Funções: `sen(x)`, `cos(x)`, `tan(x)`, `sqrt(x)`, `exp(x)`, `ln(x)` e `abs(x)`. Ângulos em radianos.
- Newton aceita um chute ou intervalo; o intervalo usa o ponto médio como chute.
- Nas EDOs, `h` deve dividir o intervalo em partes iguais. Adams-Bashforth exige pelo menos quatro passos e aceita `w1,w2,w3` informados ou calculados com RK4.

## Organização

- **[main.py](main.py)** — menu, entradas e tabelas.
- **[metodos/](metodos/)** — um arquivo para cada algoritmo.
- **[expressoes/](expressoes/)** — leitura de funções e regras de derivação programadas no projeto.
- **[interface.py](interface.py)** — servidor local da interface.
- **[calculadora.py](calculadora.py)** — valida os campos e chama os métodos existentes.
- **[web/](web/)** — formulário, estilos e tabela no navegador.
