const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', trailingZeroDisplay: 'stripIfInteger',
})

export function subServicePrice({ priceType, pricePaise, priceUnit }) {
  if (priceType === 'REQUEST' || pricePaise == null) return 'Price on request'
  return `${priceType === 'FROM' ? 'From ' : ''}${currency.format(pricePaise / 100)}${priceUnit ? ' / ' + priceUnit : ''}`
}
