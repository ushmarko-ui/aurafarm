// Crée une page de paiement Stripe pour un objet de la boutique.
// Appelée par le site avec la session de l'utilisateur ; renvoie { url } vers Stripe.
// Secret nécessaire (Supabase → Edge Functions → Secrets) : STRIPE_SECRET_KEY
import { productFor, adminClient } from '../_shared/shop.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// le retour après paiement ne peut se faire que vers nos propres sites
const ALLOWED = ['https://aura-farm.club', 'https://www.aura-farm.club', 'https://aurafarm-c0ef.netlify.app', 'https://ushmarko-ui.github.io', 'http://localhost:8081'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
  if (!stripeKey) return json({ error: 'Paiement pas encore configuré.' }, 500);

  // qui achète ? (jeton de session envoyé par l'appli)
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const admin = adminClient();
  const { data: { user } = { user: null }, error: authErr } = await admin.auth.getUser(jwt);
  if (authErr || !user) return json({ error: 'Connecte-toi pour acheter.' }, 401);

  let body: { item?: string; returnUrl?: string } = {};
  try { body = await req.json(); } catch { /* corps vide */ }
  const item = String(body.item || '');
  const product = productFor(item);
  if (!product) return json({ error: 'Objet inconnu.' }, 400);

  // boost : seulement un de ses propres posts, et pas s'il est déjà à la une
  if (item.startsWith('boost:')) {
    const { data: post } = await admin.from('posts').select('user_id, boosted_until').eq('id', item.slice(6)).single();
    if (!post || post.user_id !== user.id) return json({ error: 'Tu ne peux booster que tes propres exploits.' }, 403);
    if (post.boosted_until && new Date(post.boosted_until) > new Date()) return json({ error: 'Cet exploit est déjà à la une.' }, 409);
  }

  // déjà possédé ? (le pack couvre les auras et les décors)
  const covers = item.startsWith('theme:') || item.startsWith('decor:') ? [item, 'pack'] : [item];
  const { data: owned } = item.startsWith('boost:') || item === 'post' ? { data: [] } : await admin.from('purchases').select('item').eq('user_id', user.id).in('item', covers);
  if (owned && owned.length) return json({ error: 'Tu possèdes déjà cet objet.' }, 409);
  if (item === 'ultimate') {
    const { data: pr } = await admin.from('profiles').select('is_ultimate').eq('id', user.id).single();
    if (pr?.is_ultimate) return json({ error: 'Tu possèdes déjà cet objet.' }, 409);
  }

  let back = 'https://aura-farm.club/';
  try {
    const u = new URL(String(body.returnUrl || ''));
    if (ALLOWED.includes(u.origin)) back = u.origin + u.pathname;
  } catch { /* adresse par défaut */ }

  const form = new URLSearchParams({
    mode: 'payment',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(product.cents),
    'line_items[0][price_data][product_data][name]': product.name,
    // catégorie fiscale exigée par Stripe Managed Payments : service numérique, usage personnel
    'line_items[0][price_data][product_data][tax_code]': 'txcd_10103000',
    client_reference_id: user.id,
    'metadata[user_id]': user.id,
    'metadata[item]': item,
    'payment_intent_data[metadata][user_id]': user.id,
    'payment_intent_data[metadata][item]': item,
    success_url: back + '?achat=ok',
    cancel_url: back + '?achat=annule',
  });
  if (user.email) form.set('customer_email', user.email);

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const session = await res.json();
  if (!res.ok) {
    console.error('Stripe', session?.error?.message);
    return json({ error: 'Le paiement n’a pas pu démarrer. Réessaie.' }, 502);
  }
  return json({ url: session.url });
});
