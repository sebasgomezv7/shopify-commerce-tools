// A tiny supervised intent classifier for Spanish storefront messages.
// Only the intent is learned. Discount eligibility and prices always come from rules.
'use strict';

const ShopAssistant = (() => {
  const examples = {
    offer: [
      '¿Hay descuento por mi primera compra?', 'Quiero el cupón de bienvenida',
      'Es mi primer pedido, ¿tengo promoción?', 'Precio especial para cliente nuevo',
      '¿Aplica la oferta de bienvenida?', 'Quiero saber el descuento para nuevos clientes',
      '¿Cuánto queda con la promoción?', '¿Mi primer pedido tiene descuento?'
    ],
    delivery: [
      '¿Cuánto cuesta el envío?', 'Quiero saber el costo de entrega',
      '¿Cuándo llega el paquete?', '¿La entrega es gratis?', '¿Hay envío gratis?',
      '¿Cuántos días tarda en llegar?', 'Información sobre el despacho', 'Envío a mi ciudad'
    ],
    support: [
      'Me cobraron dos veces', 'Necesito devolver mi pedido',
      'Quiero hacer un cambio', 'El pedido llegó roto', 'Mi pedido está incompleto',
      'El cobro es incorrecto', 'Necesito reclamar un reembolso', 'Me llegó otro producto',
      'El anuncio ofrecía envío gratis y me cobran', 'Están cobrando una oferta que decía gratis'
    ]
  };
  const stop = new Set('a al de del el es en la los las como lo me mi un una y hay para que quiero con por cuanto cuando saber tiene precio'.split(' '));
  function tokens(text) {
    return (String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
      .match(/[a-z]+/g) || []).filter(t => !stop.has(t));
  }

  // Multinomial naive Bayes with add-one smoothing. No messages leave the browser.
  function train(groups) {
    const vocab = new Set();
    const classes = Object.entries(groups).map(([label, docs]) => {
      const counts = new Map();
      const words = docs.flatMap(tokens);
      for (const word of words) {
        vocab.add(word);
        counts.set(word, (counts.get(word) || 0) + 1);
      }
      return {label, count: docs.length, counts, total: words.length};
    });
    return message => {
      const known = tokens(message).filter(w => vocab.has(w));
      // Negative context may outweigh an otherwise confident match for an offer.
      const words = tokens(message).join(' ');
      if (/\b(cobr\w+|cambio|devolver|reembolso|roto|incompleto|reclam\w*|incorrecto|anuncio|estaf\w+|fraude|queja|problemas?|demora\w*)\b/.test(words)
          || /\bno (?:ha |funciona |me )?(?:llega\w*|recibi\w*|sirve|funcion\w*|aplic\w*)\b/.test(words)) {
        return {intent:'support', evidence:[...new Set(known)]};
      }
      if (!known.length || /\b(?:no soy|ya compre|ya use|no quiero|no tengo|segunda compra)\b/.test(words)) {
        return {intent:'review', evidence:[...new Set(known)]};
      }
      const scores = classes.map(c => {
        const logScore = known.reduce((s,w) =>
          s + Math.log(((c.counts.get(w) || 0) + 1) / (c.total + vocab.size)), Math.log(c.count));
        return { label:c.label, logScore, hits:known.filter(w => c.counts.has(w)) };
      }).sort((a,b) => b.logScore - a.logScore);
      const best = scores[0];
      // Route conflicting or weak evidence to a person, especially billing disputes.
      const ambiguous = scores.some(s => s.label === 'offer' && s.hits.length)
        && scores.some(s => s.label === 'delivery' && s.hits.length);
      const intent = ambiguous ||
        best.logScore - scores[1].logScore < Math.log(1.7) ? 'review' : best.label;
      return { intent, evidence:[...new Set(known)] };
    };
  }
  const predict = train(examples);
  // Fixed development examples, not a generalization or production benchmark.
  const checks = [
    ['¿Manejan descuento de bienvenida?', 'offer'],
    ['¿Tienen algún cupón para mi primer pedido?', 'offer'],
    ['Quisiera la promoción de cliente nuevo', 'offer'],
    ['¿Me sale gratis el envío?', 'delivery'],
    ['¿En cuántos días llega?', 'delivery'],
    ['Precio de la entrega a Medellín', 'delivery'],
    ['¿Cómo puedo devolver esto?', 'support'],
    ['Me cobraron doble el envío', 'support'],
    ['Mi paquete llegó roto', 'support'],
    ['Recomiéndame una fragancia cítrica', 'review'],
    ['¿Descuento con envío gratis?', 'review'],
    ['Hola', 'review'],
    ['El anuncio decía envío gratis y un regalo, ¿por qué me cobran?', 'support'],
    ['¿Por qué el transportista no vino ayer?', 'delivery']
  ];
  function draft(text, {eligible, price, discount, freeAt, fee}) {
    const result = predict(text);
    const cop = amount => '$' + amount.toLocaleString('es-CO') + ' COP';
    const handoff = 'Voy a pasar tu consulta a una persona del equipo para que la revise.';
    const safe = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12;
    if (result.intent === 'offer' && eligible === true && safe(price) && price > 0 &&
        Number.isInteger(discount) && discount > 0 && discount < 100) {
      const sale = Math.round(price * (100 - discount) / 100);
      if (sale > 0) return {...result, sale, reply:
        'Con tu descuento de bienvenida del ' + discount + '%, el producto pasa de ' +
        cop(price) + ' a ' + cop(sale) + ' antes del envío.'};
    }
    if (result.intent === 'delivery' && safe(freeAt) && freeAt > 0 && safe(fee)) {
      return {...result, reply:'El envío es gratis desde ' + cop(freeAt) +
        '. Por debajo de ese monto cuesta ' + cop(fee) + '.'};
    }
    return {...result, handoff:true, reply:handoff};
  }
  return {predict, draft, checks, examples, train};
})();
if (typeof module !== 'undefined') module.exports = ShopAssistant;
