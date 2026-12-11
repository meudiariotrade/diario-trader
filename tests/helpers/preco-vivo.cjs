// v1478: a Mesa só executa/marca com preço VIVO (nunca com o preço do snapshot do screener).
// Nos testes, o "preço vivo" de cada ativo é o preço da própria linha que o teste montou.
module.exports.vivo = (rows) => new Map((rows || []).map((r) => [String(r.ticker).toUpperCase(), r.preco ?? r.price]));
