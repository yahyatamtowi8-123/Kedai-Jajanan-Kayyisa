/**
 * Boilerplate Netlify Function untuk endpoint PostgreSQL (/.netlify/functions/sync-boilerplate)
 * Disimpan di /netlify/examples/ agar Netlify tidak gagal mem-bundle dependency `pg` yang belum terpasang.
 *
 * Prasyarat deploy ke Netlify (hanya jika ingin mengaktifkan backend PostgreSQL):
 * 1. Pindahkan file ini ke /netlify/functions/sync-boilerplate.mjs.
 * 2. Jalankan /netlify/schema.sql pada instance PostgreSQL Anda.
 * 3. Tambahkan dependency `pg` di proyek Netlify dan atur environment variables di Netlify UI:
 *    DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, serta SYNC_ADMIN_SECRET (atau verifikasi token Firebase Auth).
 * 4. Jangan pernah memanggil koneksi PostgreSQL langsung dari browser; gunakan path relatif /.netlify/functions/...
 */

import pg from 'pg';

const { Pool } = pg;

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 5432),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: false },
    });
  }
  return pool;
}

const ENTITY_QUERIES = {
  products: {
    selectAll: 'SELECT * FROM products ORDER BY created_at ASC',
    selectSince: 'SELECT * FROM products WHERE updated_at >= $1 ORDER BY updated_at ASC',
    upsert: `
      INSERT INTO products (
        id, name, category, description, price, cost_price,
        price_options, variations, available, image_url, artwork_id, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, COALESCE($12::timestamptz, NOW()), NOW())
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        category = EXCLUDED.category,
        description = EXCLUDED.description,
        price = EXCLUDED.price,
        cost_price = EXCLUDED.cost_price,
        price_options = EXCLUDED.price_options,
        variations = EXCLUDED.variations,
        available = EXCLUDED.available,
        image_url = EXCLUDED.image_url,
        artwork_id = EXCLUDED.artwork_id,
        updated_at = NOW()
      RETURNING *
    `,
    remove: 'DELETE FROM products WHERE id = $1 RETURNING id',
  },
  orders: {
    selectAll: 'SELECT * FROM orders ORDER BY created_at DESC',
    selectSince: 'SELECT * FROM orders WHERE updated_at >= $1 ORDER BY updated_at ASC',
    upsert: `
      INSERT INTO orders (
        id, order_number, customer_id, customer_uid, customer_name, customer_whatsapp,
        order_type, delivery_address, payment_method, notes, items,
        total_amount, total_cost, status, source, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb,
        $12, $13, $14, $15, COALESCE($16::timestamptz, NOW()), NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        items = EXCLUDED.items,
        total_amount = EXCLUDED.total_amount,
        total_cost = EXCLUDED.total_cost,
        notes = EXCLUDED.notes,
        delivery_address = EXCLUDED.delivery_address,
        payment_method = EXCLUDED.payment_method,
        updated_at = NOW()
      RETURNING *
    `,
    remove: 'DELETE FROM orders WHERE id = $1 RETURNING id',
  },
  customers: {
    selectAll: 'SELECT id, uid, username, name, address, phone, avatar_url, created_at, updated_at FROM customers ORDER BY created_at ASC',
    selectSince: 'SELECT id, uid, username, name, address, phone, avatar_url, created_at, updated_at FROM customers WHERE updated_at >= $1 ORDER BY updated_at ASC',
    upsert: `
      INSERT INTO customers (
        id, uid, username, name, address, phone, password_hash, avatar_url, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()), NOW())
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        name = EXCLUDED.name,
        address = EXCLUDED.address,
        phone = EXCLUDED.phone,
        password_hash = CASE WHEN EXCLUDED.password_hash <> '' THEN EXCLUDED.password_hash ELSE customers.password_hash END,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = NOW()
      RETURNING id, uid, username, name, address, phone, avatar_url, created_at, updated_at
    `,
    remove: 'DELETE FROM customers WHERE id = $1 RETURNING id',
  },
  expenses: {
    selectAll: 'SELECT * FROM expenses ORDER BY expense_date DESC',
    selectSince: 'SELECT * FROM expenses WHERE updated_at >= $1 ORDER BY updated_at ASC',
    upsert: `
      INSERT INTO expenses (id, title, category, amount, expense_date, notes, updated_at)
      VALUES ($1, $2, $3, $4, $5::date, $6, NOW())
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        category = EXCLUDED.category,
        amount = EXCLUDED.amount,
        expense_date = EXCLUDED.expense_date,
        notes = EXCLUDED.notes,
        updated_at = NOW()
      RETURNING *
    `,
    remove: 'DELETE FROM expenses WHERE id = $1 RETURNING id',
  },
  rewardClaims: {
    selectAll: 'SELECT * FROM reward_claims ORDER BY claimed_at DESC',
    selectSince: 'SELECT * FROM reward_claims WHERE updated_at >= $1 ORDER BY updated_at ASC',
    upsert: `
      INSERT INTO reward_claims (
        id, month_key, rank, customer_id, customer_uid,
        customer_name, customer_phone, prize_title, voucher_code, claimed_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()), NOW())
      ON CONFLICT (id) DO UPDATE SET
        prize_title = EXCLUDED.prize_title,
        updated_at = NOW()
      RETURNING *
    `,
    remove: 'DELETE FROM reward_claims WHERE id = $1 RETURNING id',
  },
  settings: {
    selectAll: 'SELECT * FROM settings ORDER BY id ASC',
    selectSince: 'SELECT * FROM settings WHERE updated_at >= $1 ORDER BY updated_at ASC',
    upsert: `
      INSERT INTO settings (
        id, store_name, tagline, address, whatsapp_number, custom_logo_url,
        wa_opening_template, wa_closing_template, reward_settings, spreadsheet_config, announcements, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET
        store_name = EXCLUDED.store_name,
        tagline = EXCLUDED.tagline,
        address = EXCLUDED.address,
        whatsapp_number = EXCLUDED.whatsapp_number,
        custom_logo_url = EXCLUDED.custom_logo_url,
        wa_opening_template = EXCLUDED.wa_opening_template,
        wa_closing_template = EXCLUDED.wa_closing_template,
        reward_settings = EXCLUDED.reward_settings,
        spreadsheet_config = EXCLUDED.spreadsheet_config,
        announcements = EXCLUDED.announcements,
        updated_at = NOW()
      RETURNING *
    `,
    remove: 'DELETE FROM settings WHERE id = $1 RETURNING id',
  },
};

function mapUpsertParams(entity, body) {
  switch (entity) {
    case 'products':
      return [
        body.id,
        body.name,
        body.category === 'Minuman' ? 'Minuman' : 'Makanan',
        body.description || '',
        Number(body.price) || 0,
        Number(body.costPrice) || 0,
        JSON.stringify(body.priceOptions || []),
        JSON.stringify(body.variations || []),
        Boolean(body.available ?? true),
        body.imageUrl || null,
        body.artworkId || null,
        body.createdAt || null,
      ];
    case 'orders':
      return [
        body.id,
        body.orderNumber,
        body.customerId || null,
        body.customerUid || null,
        body.customerName,
        body.customerWhatsapp || '',
        body.orderType,
        body.deliveryAddress || '',
        body.paymentMethod,
        body.notes || '',
        JSON.stringify(body.items || []),
        Number(body.totalAmount) || 0,
        Number(body.totalCost) || 0,
        body.status || 'Menunggu Konfirmasi',
        body.source || 'Online',
        body.createdAt || null,
      ];
    case 'customers':
      return [
        body.id,
        body.uid || null,
        body.username || null,
        body.name,
        body.address,
        body.phone,
        body.passwordHash || '',
        body.avatarUrl || null,
        body.createdAt || null,
      ];
    case 'expenses':
      return [
        body.id,
        body.title,
        body.category,
        Number(body.amount) || 0,
        body.date,
        body.notes || null,
      ];
    case 'rewardClaims':
      return [
        body.id,
        body.monthKey,
        Number(body.rank) || 1,
        body.customerId,
        body.customerUid || null,
        body.customerName,
        body.customerPhone,
        body.prizeTitle,
        body.voucherCode,
        body.claimedAt || null,
      ];
    case 'settings':
      return [
        body.id || 'store',
        body.storeName || 'Kedai Jajanan Kayyisa',
        body.tagline || '',
        body.address || '',
        body.whatsappNumber || '',
        body.customLogoUrl || '',
        body.waOpeningTemplate || '',
        body.waClosingTemplate || '',
        JSON.stringify(body.rewardSettings || {}),
        JSON.stringify(body.spreadsheetConfig || {}),
        JSON.stringify(body.announcements || []),
      ];
    default:
      throw new Error('Entitas tidak dikenali');
  }
}

function hasBearerToken(event) {
  const authHeader = event.headers?.authorization || event.headers?.Authorization || '';
  return typeof authHeader === 'string' && authHeader.startsWith('Bearer ') && authHeader.length > 10;
}

const PUBLIC_ENTITIES = new Set(['products', 'settings']);

export async function handler(event) {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };

  try {
    const method = event.httpMethod;
    const entity = event.queryStringParameters?.entity;

    if (method === 'GET') {
      const since = event.queryStringParameters?.since;
      const parsedSince = since ? new Date(since) : null;
      if (since && Number.isNaN(parsedSince.getTime())) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ ok: false, error: 'Format timestamp ?since tidak valid' }),
        };
      }

      // Wajibkan Bearer token (verifikasi Firebase ID Token / adminAuth.verifyIdToken di produksi)
      // saat membaca seluruh koleksi atau entitas berisi data pelanggan/pesanan/keuangan.
      if ((!entity || !PUBLIC_ENTITIES.has(entity)) && !hasBearerToken(event)) {
        return {
          statusCode: 401,
          headers,
          body: JSON.stringify({ ok: false, error: 'Unauthorized: Bearer token diperlukan' }),
        };
      }

      const client = await getPool().connect();
      try {
        if (entity && ENTITY_QUERIES[entity]) {
          const res = parsedSince
            ? await client.query(ENTITY_QUERIES[entity].selectSince, [parsedSince.toISOString()])
            : await client.query(ENTITY_QUERIES[entity].selectAll);
          return {
            statusCode: 200,
            headers,
            body: JSON.stringify({
              ok: true,
              serverTime: new Date().toISOString(),
              [entity]: res.rows,
            }),
          };
        }

        const payload = { ok: true, serverTime: new Date().toISOString() };
        for (const [key, queries] of Object.entries(ENTITY_QUERIES)) {
          const res = parsedSince
            ? await client.query(queries.selectSince, [parsedSince.toISOString()])
            : await client.query(queries.selectAll);
          payload[key] = res.rows;
        }
        const tombstoneRes = parsedSince
          ? await client.query('SELECT id, entity_type, deleted_at FROM tombstones WHERE updated_at >= $1', [
              parsedSince.toISOString(),
            ])
          : await client.query('SELECT id, entity_type, deleted_at FROM tombstones');
        payload.tombstones = tombstoneRes.rows;

        return { statusCode: 200, headers, body: JSON.stringify(payload) };
      } finally {
        client.release();
      }
    }

    if (!entity || !ENTITY_QUERIES[entity]) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, error: 'Parameter entity tidak valid' }),
      };
    }

    // Verifikasi Bearer token (Firebase ID Token via firebase-admin) sebelum operasi tulis atau hapus
    if (!hasBearerToken(event)) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({ ok: false, error: 'Unauthorized: Bearer token diperlukan' }),
      };
    }

    const body = event.body ? JSON.parse(event.body) : {};
    const client = await getPool().connect();
    try {
      if (method === 'POST' || method === 'PUT') {
        const params = mapUpsertParams(entity, body);
        const res = await client.query(ENTITY_QUERIES[entity].upsert, params);
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({
            ok: true,
            serverTime: new Date().toISOString(),
            row: res.rows[0],
          }),
        };
      }

      if (method === 'DELETE') {
        const id = event.queryStringParameters?.id || body.id;
        if (!id || typeof id !== 'string') {
          return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ ok: false, error: 'Parameter id wajib diisi' }),
          };
        }
        await client.query('BEGIN');
        await client.query(ENTITY_QUERIES[entity].remove, [id]);
        await client.query(
          `INSERT INTO tombstones (id, entity_type, deleted_at, updated_at)
           VALUES ($1, $2, NOW(), NOW())
           ON CONFLICT (id) DO UPDATE SET deleted_at = NOW(), updated_at = NOW()`,
          [id, entity]
        );
        await client.query('COMMIT');
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ ok: true, serverTime: new Date().toISOString(), deletedId: id }),
        };
      }

      return {
        statusCode: 405,
        headers,
        body: JSON.stringify({ ok: false, error: 'Method tidak didukung' }),
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Netlify SQL sync error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, error: 'Terjadi kesalahan server database' }),
    };
  }
}
