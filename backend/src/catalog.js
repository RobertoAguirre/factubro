export const ticketPortals = [
  { id: 'oxxo_gas', name: 'OXXO Gas', keywords: ['oxxo gas', 'oxxogas'], url: 'https://facturacion.oxxogas.com', hours: 48 },
  { id: 'hidrosina', name: 'Hidrosina', keywords: ['hidrosina'], url: 'https://facturacionelectronica.hidrosina.com.mx', hours: null },
  { id: 'bp', name: 'BP', keywords: ['bp ', 'gasolineria bp'], url: 'https://gasolineriabp.com.mx', hours: null },
  { id: 'shell', name: 'Shell', keywords: ['shell'], url: 'https://www.shell.com.mx', hours: null },
  { id: 'petro7', name: 'Petro-7', keywords: ['petro-7', 'petro 7', 'petromax'], url: 'https://petro-7.com.mx', hours: null },
  { id: 'g500', name: 'G500', keywords: ['g500'], url: 'https://g500network.com', hours: 72 },
  { id: 'oktan', name: 'Oktan', keywords: ['oktan'], url: 'https://oktan.mx', hours: 12 },
  { id: 'costco', name: 'Costco', keywords: ['costco'], url: 'https://www.costco.com.mx', hours: null },
  { id: 'rendichicas', name: 'Rendichicas', keywords: ['rendichicas', 'rendilitros'], url: 'https://facturacion.rendilitros.com', hours: 24 },
  { id: 'arco', name: 'ARCO', keywords: ['arco'], url: 'https://www.facturacion-arco.com.mx', hours: null },
  { id: 'walmart', name: 'Walmart', keywords: ['walmart', 'bodega aurrera', 'sams'], url: 'https://www.walmart.com.mx/facturacion', hours: null },
  { id: 'soriana', name: 'Soriana', keywords: ['soriana'], url: 'https://www.soriana.com', hours: null },
  { id: 'homedepot', name: 'Home Depot', keywords: ['home depot'], url: 'https://www.homedepot.com.mx', hours: null },
  { id: 'office_depot', name: 'Office Depot', keywords: ['office depot'], url: 'https://www.officedepot.com.mx', hours: null }
];

export const infraProviders = [
  { id: 'digitalocean', name: 'DigitalOcean', loginUrl: 'https://cloud.digitalocean.com/login', billingUrl: 'https://cloud.digitalocean.com/account/billing' },
  { id: 'cloudflare', name: 'Cloudflare', loginUrl: 'https://dash.cloudflare.com/login', billingUrl: 'https://dash.cloudflare.com/?to=/:account/billing' },
  { id: 'vercel', name: 'Vercel', loginUrl: 'https://vercel.com/login', billingUrl: 'https://vercel.com/account/billing' },
  { id: 'github', name: 'GitHub', loginUrl: 'https://github.com/login', billingUrl: 'https://github.com/settings/billing' },
  { id: 'aws', name: 'AWS', loginUrl: 'https://console.aws.amazon.com/', billingUrl: 'https://console.aws.amazon.com/billing/home' },
  { id: 'gcp', name: 'Google Cloud', loginUrl: 'https://console.cloud.google.com/', billingUrl: 'https://console.cloud.google.com/billing' },
  { id: 'azure', name: 'Azure', loginUrl: 'https://portal.azure.com/', billingUrl: 'https://portal.azure.com/#view/Microsoft_Azure_GTM/Billing.MenuView' },
  { id: 'linode', name: 'Akamai / Linode', loginUrl: 'https://login.linode.com/login', billingUrl: 'https://cloud.linode.com/account/billing' },
  { id: 'hetzner', name: 'Hetzner', loginUrl: 'https://accounts.hetzner.com/login', billingUrl: 'https://accounts.hetzner.com/invoice' },
  { id: 'namecheap', name: 'Namecheap', loginUrl: 'https://www.namecheap.com/myaccount/login/', billingUrl: 'https://ap.www.namecheap.com/profile/billing' }
];

export function matchPortal(text) {
  const hay = String(text || '').toLowerCase();
  return ticketPortals.find((p) => p.keywords.some((k) => hay.includes(k))) || null;
}

export function providerById(id) {
  return infraProviders.find((p) => p.id === id) || null;
}
