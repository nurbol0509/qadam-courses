const { fail } = require('./errors');
const currencies = ['USD', 'EUR', 'GBP'];
const provider = 'Frankfurter';

function exchange(fetchRate = fetch, timeoutMs = 3500) {
  const cache = new Map();
  const pending = new Map();

  async function fetchQuote(currency) {
    try {
      const response = await fetchRate(`https://api.frankfurter.dev/v2/rate/KZT/${currency}`, {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error('Upstream response');
      const data = await response.json();
      if (data.base !== 'KZT' || data.quote !== currency || !Number.isFinite(data.rate) || data.rate <= 0 ||
        typeof data.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) throw new Error('Upstream format');
      const quote = { rate: data.rate, date: data.date };
      cache.set(currency, { quote, until: Date.now() + 300_000 });
      return quote;
    } catch {
      fail(503, 'FX_UNAVAILABLE', 'Валюта бағамы уақытша қолжетімсіз. Кейінірек қайталаңыз.');
    }
  }

  return async (course, currency) => {
    if (!currencies.includes(currency)) fail(400, 'INVALID_CURRENCY', 'USD, EUR немесе GBP таңдаңыз.');
    const stored = cache.get(currency);
    if ((!stored || stored.until <= Date.now()) && !pending.has(currency)) {
      pending.set(currency, fetchQuote(currency).finally(() => pending.delete(currency)));
    }
    const { rate, date } = pending.has(currency) ? await pending.get(currency) : stored.quote;
    return {
      courseId: course.id, base: 'KZT', currency, priceKzt: course.price,
      convertedPrice: Math.round(course.price * rate * 100) / 100, rate, date, provider,
    };
  };
}

module.exports = { exchange, currencies };
