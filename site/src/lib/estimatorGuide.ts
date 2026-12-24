/* Numbers and text for the section under the build cost calculator, computed with the calculator's own model. */
import data from '../content/build-budget.json';
import en from '../content/estimator/en.json';
import pt from '../content/estimator/pt.json';
import { fill, routeFor, type Lang } from '../i18n/utils';
import { abs } from './schema';
import { calc, DEF, formats } from './estimator.js';

const SQM = 10.7639;
const year = data.index.latestMonth.slice(0, 4);

export function guide(lang: Lang) {
  const isPt = lang === 'pt', L = isPt ? pt : en, G = L.guide;
  const { num, rg } = formats(isPt);
  const of = (o: object) => calc({ ...DEF, ...o });
  const per = (v: number[], k = 1, step = 5) => {
    const [a, b] = v.map((n) => num(Math.round((n * k) / step) * step));
    return isPt ? `US$ ${a} a ${b}` : `$${a} to $${b}`;
  };
  const area = (n: number) => (isPt ? `${num(n)} pés² (${num(n / SQM)} m²)` : `${num(n)} sq ft`);
  const h = (fin: number, sf = 2000) => of({ fin, sf });
  const all = Object.entries(data.states).map(([st, v]) => ({ name: v[0] as string, c: of({ st, sf: 2000 }) }));
  const ranked = [...all].sort((a, b) => a.c.rate[0] - b.c.rate[0]);
  const list = (s: typeof all) => new Intl.ListFormat(isPt ? 'pt-BR' : 'en-US').format(s.map((x) => x.name));
  const low = ranked[0], high = ranked[ranked.length - 1];
  const vars: Record<string, string> = {
    year,
    fl2000: rg(h(1).house), fl2000All: rg(h(1).total),
    flStdRate: per(h(0).rate), flRate: per(h(1).rate), flCusRate: per(h(2).rate),
    flStdM2: per(h(0).rate, SQM, 50), flM2: per(h(1).rate, SQM, 50), flCusM2: per(h(2).rate, SQM, 50),
    fl3000Std: rg(h(0, 3000).house), fl3000: rg(h(1, 3000).house), fl3000All: rg(h(1, 3000).total),
    lowState: low.name, lowCost: rg(low.c.house), highState: high.name, highCost: rg(high.c.house),
    lowStates: list(ranked.slice(0, 4)), highStates: list(ranked.slice(-4).reverse()),
  };
  return {
    L, G, vars,
    sizes: [1500, 2000, 2500, 3000, 4000].map((sf) => [area(sf), ...[0, 1, 2].map((f) => rg(h(f, sf).house))]),
    states: all.map((s) => [s.name, per(s.c.rate), rg(s.c.house)]),
    faq: G.faq.map((f) => ({ q: f.q, a: fill(f.a, vars) })),
  };
}

export function estimatorMeta(lang: Lang) {
  const { meta } = lang === 'pt' ? pt : en;
  return { title: fill(meta.title, { year }), description: fill(meta.description, { year }) };
}

/** The calculator as a free web application, for search engines. */
export function calculatorSchema(lang: Lang) {
  const { title, description } = estimatorMeta(lang);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: title,
    description,
    url: abs(routeFor(lang, 'estimator')),
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Any',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    inLanguage: lang === 'pt' ? 'pt-BR' : 'en',
    publisher: { '@type': 'Organization', '@id': abs('/#studio'), name: 'Maneda Design Studios', url: abs('/') },
  };
}
