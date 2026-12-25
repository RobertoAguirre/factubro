const base = process.env.SMOKE_URL || 'http://127.0.0.1:3011';

async function req(path, options = {}) {
  const res = await fetch(base + path, options);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const health = await req('/health');
if (!health.data.ok) throw new Error('health failed');

const email = `smoke${Date.now()}@factubro.local`;
const auth = await req('/auth/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password: 'demo12345' })
});
if (auth.status !== 200) throw new Error(`register ${auth.status} ${auth.data.error}`);

const rfc = await req('/rfcs', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.data.token}` },
  body: JSON.stringify({
    rfc: 'XAXX010101000',
    legal_name: 'PUBLICO EN GENERAL',
    tax_regime: '616',
    postal_code: '31000',
    cfdi_use: 'S01'
  })
});
if (rfc.status !== 200) throw new Error(`rfc ${rfc.status} ${rfc.data.error}`);

const cred = await req('/credentials', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.data.token}` },
  body: JSON.stringify({ provider: 'digitalocean', username: 'demo', password: 'secreto12' })
});
if (cred.status !== 200) throw new Error(`cred ${cred.status} ${cred.data.error}`);

const me = await req('/me', { headers: { Authorization: `Bearer ${auth.data.token}` } });
console.log(JSON.stringify({
  health: health.data.fiscal.isoDate,
  email: auth.data.user.email,
  rfc: rfc.data.rfc,
  person: rfc.data.person_type,
  rfcs: me.data.rfcs.length,
  cred: cred.data.provider
}));
