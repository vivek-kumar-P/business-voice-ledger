export function formatLocalDate(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayStr() {
  return formatLocalDate(new Date());
}

export function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalDate(d);
}

export function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatMoney(value) {
  const amount = Number(value || 0);
  const absoluteAmount = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";

  if (absoluteAmount >= 10_000_000) {
    return `${sign}₹${(absoluteAmount / 10_000_000).toFixed(1)}Cr`;
  }
  if (absoluteAmount >= 100_000) {
    return `${sign}₹${(absoluteAmount / 100_000).toFixed(1)}L`;
  }

  return `${sign}₹${Math.round(absoluteAmount).toLocaleString("en-IN")}`;
}
