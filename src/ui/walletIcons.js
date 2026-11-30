const ICON_MAP = Object.freeze({
  mercado_pago: './assets/icons/mercado-pago.svg',
  lemon_cash: './assets/icons/lemon-cash.svg',
  cocos: './assets/icons/cocos.svg',
  uala: './assets/icons/uala.svg',
  astropay: './assets/icons/astropay.svg',
  claro_pay: './assets/icons/claro-pay.svg',
  naranja_x: './assets/icons/naranja-x.svg',
});

export function getWalletIconPath(accountId) {
  return ICON_MAP[accountId] || './assets/icons/naranja-x.svg';
}
