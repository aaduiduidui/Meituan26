/**
 * 统一城市名比较与过滤，解决「杭州市」与「杭州」不一致问题。
 */

export function normalizeCityKey(city = "") {
  return String(city)
    .replace(/省|市|自治区|特别行政区|壮族|回族|维吾尔/g, "")
    .trim();
}

export function normalizeCityName(city = "") {
  if (!city) return "";
  const key = normalizeCityKey(city);
  if (!key) return "";
  return `${key}市`;
}

export function citiesMatch(a, b) {
  if (!a || !b) return false;
  return normalizeCityKey(a) === normalizeCityKey(b);
}

export function filterByCity(items = [], city, cityField = "city") {
  if (!city) return items;
  return items.filter((item) => citiesMatch(item[cityField], city));
}

export function textMentionsCity(text = "", city = "") {
  const key = normalizeCityKey(city);
  if (!key || !text) return false;
  return text.includes(key) || text.includes(normalizeCityName(city));
}
