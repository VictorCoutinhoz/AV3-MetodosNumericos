from math import isfinite


def runge_kutta_sistemas(funcoes, a, b, alfa, n, historico=None, *, quadro=None):
    # yj' = fj(t, y1, ..., ym); alfa contém os m valores iniciais.
    m = len(funcoes)
    if m == 0 or len(alfa) != m:
        raise ValueError("Informe uma função e um valor inicial para cada equação.")
    if not all(isfinite(v) for v in (a, b, *alfa)) or a >= b:
        raise ValueError("Use valores finitos e um intervalo com a < b.")
    if type(n) is not int or n <= 0:
        raise ValueError("N deve ser um inteiro positivo.")

    # Passo 1: calcula h e começa nas condições iniciais.
    h = (b - a) / n
    if not isfinite(h) or h <= 0:
        raise ValueError("Não foi possível calcular um passo finito e positivo.")
    t, w = a, list(alfa)
    if historico is not None:
        historico.append((0, t, *w))

    def incrementos(tempo, valores):
        if not all(isfinite(v) for v in (tempo, *valores)):
            raise ValueError("Runge-Kutta produziu um estágio não finito.")
        k = []
        for j in range(m):
            valor = h * funcoes[j](tempo, *valores)
            if not isfinite(valor):
                raise ValueError("As funções devem produzir incrementos finitos.")
            k.append(valor)
        return k

    # Passo 2: laço dos N passos no tempo.
    for i in range(1, n + 1):
        proximo_t = b if i == n else a + i*h
        if proximo_t <= t:
            raise ValueError("O passo é pequeno demais para a precisão disponível.")

        # Passos 3 a 6: calcula cada estágio para TODAS as equações.
        # Cada lista abaixo percorre as m componentes com um laço for.
        k1 = incrementos(t, w)
        k2 = incrementos(t + h/2, [w[j] + k1[j]/2 for j in range(m)])
        k3 = incrementos(t + h/2, [w[j] + k2[j]/2 for j in range(m)])
        k4 = incrementos(t + h, [w[j] + k3[j] for j in range(m)])

        # Passo 7: só atualiza w depois de concluir os quatro estágios.
        for j in range(m):
            w[j] = w[j] + (k1[j] + 2*k2[j] + 2*k3[j] + k4[j])/6
        t = proximo_t
        if not all(isfinite(v) for v in w):
            raise ValueError("Runge-Kutta produziu uma aproximação não finita.")
        if historico is not None:
            historico.append((i, t, *w))
        if quadro is not None:
            quadro.append((k1, k2, k3, k4))

    return w
