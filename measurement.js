'use strict';

const counts = document.querySelector('#counts');
const fields = [...counts.querySelectorAll('input')];
const results = document.querySelector('#results');

// Integer fractions keep the change independent of rounding and floating point.
function display(numerator, denominator, signed = false) {
  const magnitude = numerator < 0n ? -numerator : numerator;
  const hundredths = (magnitude * 10000n + denominator / 2n) / denominator;
  const sign = hundredths === 0n ? '' : numerator < 0n ? '−' : signed ? '+' : '';
  return sign + (hundredths / 100n) + '.' + String(hundredths % 100n).padStart(2, '0');
}

function rateRow(label, baseA, baseB, a, b) {
  const row = document.createElement('div');
  row.className = 'change';
  const rates = document.createElement('b');
  rates.textContent = label + '  ' + display(a, baseA) + '% → ' + display(b, baseB) + '%';
  const change = document.createElement('span');
  change.textContent = display(b * baseA - a * baseB, baseA * baseB, true) + ' pp';
  row.append(rates, change);
  return row;
}

function render() {
  const values = fields.map(field => /^\d{1,12}$/.test(field.value.trim()) ? BigInt(field.value.trim()) : null);
  let error = '';
  fields.forEach((field, i) => {
    const value = values[i];
    const base = values[i % 2];
    let message = '';
    if (value === null) message = 'use a whole number with up to 12 digits.';
    else if (i < 2 && value === 0n) message = 'enter at least one session.';
    else if (base && value > base) message = 'the count exceeds all sessions in this period.';
    field.setAttribute('aria-invalid', String(Boolean(message)));
    if (!error && message) error = field.getAttribute('aria-label') + ' — ' + message;
  });
  results.classList.toggle('bad', !!error);
  if (error) {
    results.textContent = error;
    return;
  }
  const [baseA, baseB, cartsA, cartsB, purchasesA, purchasesB] = values;
  results.replaceChildren(
    rateRow('Added to cart', baseA, baseB, cartsA, cartsB),
    rateRow('Purchased', baseA, baseB, purchasesA, purchasesB)
  );
}

counts.addEventListener('input', render);
document.querySelector('#reset').addEventListener('click', () => {
  fields.forEach(field => { field.value = field.defaultValue; });
  render();
});
render();
