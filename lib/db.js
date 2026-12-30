import pg from 'pg';

const url = (name, user, password) =>
  process.env[name] ?? `postgres://${user}:${password}@localhost:5432/els`;

const pools = (globalThis.elsPools ??= {
  ez: new pg.Pool({ connectionString: url('DATABASE_URL_EZ', 'els_ez', 'ez_dev') }),
  leitung: new pg.Pool({ connectionString: url('DATABASE_URL_LEITUNG', 'els_leitung', 'leitung_dev') }),
  nfz: new pg.Pool({ connectionString: url('DATABASE_URL_NFZ', 'els_nfz', 'nfz_dev') }),
  admin: new pg.Pool({ connectionString: url('DATABASE_URL_ADMIN', 'els_admin', 'stamm_dev') }),
});

/** Eine Transaktion mit den Rechten genau eines Bereichs: Handlung und Journaleintrag gehoeren zusammen. */
export async function tx(bereich, fn) {
  const client = await pools[bereich].connect();
  try {
    await client.query('BEGIN');
    const q = async (sql, params) => (await client.query(sql, params)).rows;
    const result = await fn(q);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
