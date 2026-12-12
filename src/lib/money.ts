/** All prices are stored in paise. */
export function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

export const discountPct = (price: number, mrp: number) =>
  mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;

export const FREE_SHIPPING_ABOVE = 999_00;
export const SHIPPING_FEE = 79_00;
export const shippingFor = (subtotal: number) => (subtotal >= FREE_SHIPPING_ABOVE || subtotal === 0 ? 0 : SHIPPING_FEE);

/** Always two decimals (₹1,234.50): invoices and tax figures, where paise matter. */
export function formatINRExact(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(paise / 100);
}
