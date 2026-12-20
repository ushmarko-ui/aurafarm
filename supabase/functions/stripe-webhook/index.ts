// Reçoit la confirmation de paiement de Stripe et débloque l'objet acheté.
// C'est le seul endroit qui donne un objet : l'appli ne peut rien débloquer elle-même.
// Secrets nécessaires : STRIPE_WEBHOOK_SECRET (whsec_…)
// Stripe n'envoie pas de session Supabase : la vérification JWT est coupée (supabase/config.toml)
// et c'est la signature Stripe qui prouve que le message est authentique.
import { productFor, adminClient } from '../_shared/shop.ts';

const enc = new TextEncoder();

async function hmacHex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// en-tête Stripe-Signature : « t=123,v1=abc,v1=… »
async function verify(header: string, body: string, secret: string) {
  const parts = header.split(',').map((p) => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // message trop vieux : rejeu
  const expected = await hmacHex(secret, `${t}.${body}`);
  return sigs.some((s) => safeEqual(s, expected));
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET') || Deno.env.get('STRIPE_WEBHOOK_KEY'); // (l'un ou l'autre nom)
  if (!secret) return new Response('not configured', { status: 500 });

  const body = await req.text();
  if (!(await verify(req.headers.get('stripe-signature') || '', body, secret))) {
    return new Response('bad signature', { status: 400 });
  }

  const event = JSON.parse(body);
  const okTypes = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'];
  if (!okTypes.includes(event.type)) return new Response('ignored', { status: 200 });

  const s = event.data.object;
  if (s.payment_status !== 'paid') return new Response('not paid yet', { status: 200 });

  const userId = s.client_reference_id || s.metadata?.user_id;
  const item = s.metadata?.item;
  if (!userId || !item || !productFor(item)) return new Response('missing data', { status: 200 });

  const admin = adminClient();

  // boost : une ligne d'achat par paiement (stripe_session unique : un renvoi de Stripe ne compte pas deux fois),
  // puis le post passe à la une pour 24 h
  if (item.startsWith('boost:')) {
    const { error: eb } = await admin.from('purchases').insert(
      { user_id: userId, item: 'boost:' + s.id, stripe_session: s.id, amount_cents: s.amount_total, currency: s.currency },
    );
    if (eb && /duplicate|unique/i.test(eb.message)) return new Response('already done', { status: 200 });
    if (eb) { console.error('boost', eb.message); return new Response('db error', { status: 500 }); }
    const until = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    const { error: ep } = await admin.from('posts').update({ boosted_until: until }).eq('id', item.slice(6)).eq('user_id', userId);
    if (ep) { console.error('boost post', ep.message); return new Response('db error', { status: 500 }); }
    return new Response('ok', { status: 200 });
  }

  // post en plus : une ligne d'achat par paiement = un crédit, utilisé par la base au prochain post au-delà de 3
  if (item === 'post') {
    const { error: ex } = await admin.from('purchases').insert(
      { user_id: userId, item: 'post:' + s.id, stripe_session: s.id, amount_cents: s.amount_total, currency: s.currency },
    );
    if (ex && /duplicate|unique/i.test(ex.message)) return new Response('already done', { status: 200 });
    if (ex) { console.error('post', ex.message); return new Response('db error', { status: 500 }); }
    return new Response('ok', { status: 200 });
  }

  const { error } = await admin.from('purchases').upsert(
    { user_id: userId, item, stripe_session: s.id, amount_cents: s.amount_total, currency: s.currency },
    { onConflict: 'user_id,item', ignoreDuplicates: true },
  );
  if (error) {
    console.error('purchase', error.message);
    return new Response('db error', { status: 500 }); // Stripe réessaiera
  }
  if (item === 'ultimate') {
    const { error: e2 } = await admin.from('profiles').update({ is_ultimate: true }).eq('id', userId);
    if (e2) { console.error('ultimate', e2.message); return new Response('db error', { status: 500 }); }
  }
  return new Response('ok', { status: 200 });
});
