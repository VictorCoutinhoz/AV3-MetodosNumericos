"""Guarda os exercícios e exemplos salvos pela calculadora em meus_exercicios.json."""
import json
import os
import tempfile
import threading
import uuid
from pathlib import Path

from calculadora import (METODOS, _conferir_condicao_inicial, _expressoes_do_sistema,
                         _iniciais_adams, _inicio_adams, _solucao_exata, inteiro,
                         lista_valores, normalizar, particao_edo, valor)
from expressoes.funcoes import ler_funcao


# Fica fora da pasta web para que uma versão nova do app não apague o que foi salvo.
ARQUIVO = Path(__file__).resolve().parent / "meus_exercicios.json"
TIPOS = ("exercicio", "exemplo")
# Mesmos campos do formulário e de web/exercicios.json, para reaproveitar o preenchimento.
CAMPOS = ("funcao", "a", "b", "p0", "alfa", "h", "exata", "inicio", "iniciais",
          "criterio", "iteracoes", "tolerancia", "limite")
LIMITES = {"nome": 120, "referencia": 120, "nota": 500, "campo": 2000}
MAX_EXERCICIOS = 500
_trava = threading.Lock()


def _ler():
    try:
        exercicios = json.loads(ARQUIVO.read_text(encoding="utf-8"))["exercicios"]
    except FileNotFoundError:
        return []
    except OSError as erro:
        raise OSError(f"Não foi possível abrir {ARQUIVO.name} para leitura.") from erro
    except (ValueError, KeyError, TypeError):
        exercicios = None
    if not isinstance(exercicios, list) or not all(isinstance(item, dict) for item in exercicios):
        raise OSError(f"Não foi possível ler os exercícios de {ARQUIVO.name}. "
                      "Confira o arquivo ou restaure uma cópia.") from None
    return exercicios


def _gravar(exercicios):
    conteudo = json.dumps({"exercicios": exercicios}, ensure_ascii=False, indent=2) + "\n"
    # Grava primeiro num arquivo temporário e troca no fim: se algo falhar, o original fica inteiro.
    caminho_temporario = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=ARQUIVO.parent,
                                         suffix=".tmp", delete=False) as temporario:
            caminho_temporario = Path(temporario.name)
            temporario.write(conteudo)
        os.replace(caminho_temporario, ARQUIVO)
    except OSError as erro:
        if caminho_temporario:
            caminho_temporario.unlink(missing_ok=True)
        raise OSError(f"Não foi possível gravar {ARQUIVO.name}. Confira a permissão da pasta.") from erro


def _texto(dados, chave, rotulo, obrigatorio=False):
    valor = dados.get(chave, "")
    if not isinstance(valor, str):
        raise ValueError(f"{rotulo} deve ser um texto.")
    valor = valor.strip()
    if obrigatorio and not valor:
        raise ValueError(f"Informe {rotulo.lower()}.")
    limite = LIMITES.get(chave, LIMITES["campo"])
    if len(valor) > limite:
        raise ValueError(f"{rotulo} deve ter até {limite} caracteres.")
    return valor


def _validar(dados):
    if not isinstance(dados, dict):
        raise ValueError("Envie os dados do exercício.")
    if not isinstance(dados.get("metodo"), str) or dados["metodo"] not in METODOS:
        raise ValueError("Selecione um método válido.")
    if dados.get("tipo") not in TIPOS:
        raise ValueError("Escolha se é um exercício ou um exemplo.")

    exercicio = {"metodo": dados["metodo"], "tipo": dados["tipo"],
                 "nome": _texto(dados, "nome", "O nome", obrigatorio=True)}
    for chave, rotulo in (("referencia", "A referência"), ("nota", "A observação")):
        texto = _texto(dados, chave, rotulo)
        if texto:
            exercicio[chave] = texto

    campos = dados.get("campos")
    if not isinstance(campos, dict):
        raise ValueError("Envie os campos do formulário.")
    desconhecidos = set(campos) - set(CAMPOS)
    if desconhecidos:
        raise ValueError(f"Campo desconhecido: {sorted(desconhecidos)[0]}.")
    for chave in CAMPOS:
        if chave in campos:
            exercicio[chave] = _texto(campos, chave, f"O campo {chave}", obrigatorio=chave == "funcao")
    if "funcao" not in exercicio:
        raise ValueError("Informe a função.")
    _conferir_entradas(exercicio)
    return exercicio


def _conferir_entradas(exercicio):
    # O professor pode querer demonstrar uma falha de convergência.
    # Conferimos os dados do problema sem executar as iterações.
    metodo = exercicio["metodo"]
    expressao = normalizar(exercicio["funcao"])
    obrigatorios = ("p0",) if metodo == "newton" else ("a", "b")
    if metodo not in ("bissecao", "newton"):
        obrigatorios += ("alfa", "h")
    rotulos = {"a": "o início do intervalo", "b": "o fim do intervalo",
               "p0": "a aproximação inicial p₀", "alfa": "a condição inicial", "h": "o passo h"}
    for campo in obrigatorios:
        if not exercicio.get(campo):
            raise ValueError(f"Informe {rotulos[campo]}.")

    if metodo in ("bissecao", "newton"):
        ler_funcao(expressao)
        if metodo == "newton":
            valor(exercicio["p0"])
        elif valor(exercicio["a"]) >= valor(exercicio["b"]):
            raise ValueError("O início do intervalo deve ser menor que o fim.")
        padrao = "tolerancia" if "tolerancia" in exercicio and "iteracoes" not in exercicio else "iteracoes"
        criterio = exercicio.setdefault("criterio", padrao)
        if criterio == "iteracoes":
            inteiro(exercicio.setdefault("iteracoes", "3"), "O número de iterações")
        elif criterio == "tolerancia":
            if not exercicio.get("tolerancia") or valor(exercicio["tolerancia"]) <= 0:
                raise ValueError("Informe uma tolerância positiva.")
            inteiro(exercicio.setdefault("limite", "1000"), "O máximo de iterações")
        else:
            raise ValueError("Selecione um critério de parada válido.")
        return

    a, b, n = particao_edo(exercicio)
    if metodo == "sistemas":
        equacoes, componentes = _expressoes_do_sistema(expressao)
        for equacao in equacoes:
            ler_funcao(equacao, ("t", *componentes))
        iniciais = [valor(exercicio["alfa"])] if len(equacoes) == 1 else lista_valores(exercicio["alfa"])
        if len(iniciais) != len(equacoes):
            raise ValueError("Informe um valor inicial para cada equação.")
        return

    ler_funcao(expressao, ("t", "y"))
    alfa = valor(exercicio["alfa"])
    if metodo == "adams":
        if n < 4:
            raise ValueError("O método de Adams-Bashforth precisa de pelo menos quatro passos.")
        inicio = _inicio_adams(exercicio)
        exercicio["inicio"] = inicio
        exata = _solucao_exata(exercicio.get("exata"))
        if exata is not None:
            _conferir_condicao_inicial(exata, a, alfa)
        iniciais = _iniciais_adams(inicio, exercicio, exata, a, (b-a)/n)
        if iniciais is not None and len(iniciais) != 3:
            raise ValueError("Informe os três valores iniciais w₁, w₂ e w₃.")


def _posicao(exercicios, identificador):
    for posicao, item in enumerate(exercicios):
        if item.get("id") == identificador:
            return posicao
    raise ValueError("Esse exercício não está mais salvo. Recarregue a página.")


def listar(_dados=None):
    with _trava:
        return {"exercicios": _ler()}


def salvar(dados):
    exercicio = _validar(dados)
    identificador = dados.get("id")
    with _trava:
        exercicios = _ler()
        if identificador is None:
            if len(exercicios) >= MAX_EXERCICIOS:
                raise ValueError(f"O limite é de {MAX_EXERCICIOS} exercícios salvos. Exclua algum antes.")
            exercicio = {"id": uuid.uuid4().hex, **exercicio}
            exercicios.append(exercicio)
        else:
            # Com id, substitui o exercício salvo, mantendo a posição dele na lista.
            posicao = _posicao(exercicios, identificador)
            exercicio = {"id": identificador, **exercicio}
            exercicios[posicao] = exercicio
        _gravar(exercicios)
    return {"exercicio": exercicio, "exercicios": exercicios}


def excluir(dados):
    if not isinstance(dados, dict) or not isinstance(dados.get("id"), str):
        raise ValueError("Informe qual exercício excluir.")
    with _trava:
        exercicios = _ler()
        del exercicios[_posicao(exercicios, dados["id"])]
        _gravar(exercicios)
    return {"exercicios": exercicios}
