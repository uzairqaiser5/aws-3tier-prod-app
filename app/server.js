const express = require('express');
const mysql = require('mysql2/promise');
const Redis = require('ioredis');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const redis = new Redis({
  host: process.env.REDIS_HOST,
  port: 6379,
  tls: {}
});

const dbConfig = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  ssl: { rejectUnauthorized: false },
  allowPublicKeyRetrieval: true
};

app.get('/api/health', (req, res) => {
  res.json({ status: 'App Tier Online', tier: 'Application (EKS App Subnets)' });
});

app.get('/api/test-all', async (req, res) => {
  const results = { s3Bucket: process.env.S3_BUCKET };

  // 1. Test EFS Shared Storage
  try {
    const efsFile = path.join('/data/efs', 'health.txt');
    fs.writeFileSync(efsFile, `Verified from Pod ${process.env.HOSTNAME} at ${new Date().toISOString()}`);
    results.efs = { ok: true, content: fs.readFileSync(efsFile, 'utf8') };
  } catch (e) {
    results.efs = { ok: false, error: e.message };
  }

  // 2. Test ElastiCache Valkey
  try {
    const cached = await redis.get('last_check');
    if (cached) {
      results.valkey = { ok: true, status: 'CACHE HIT', value: cached };
    } else {
      const now = new Date().toISOString();
      await redis.set('last_check', now, 'EX', 30);
      results.valkey = { ok: true, status: 'CACHE MISS (Stored for 30s)', value: now };
    }
  } catch (e) {
    results.valkey = { ok: false, error: e.message };
  }

  // 3. Test RDS MySQL
  try {
    const dbName = process.env.DB_NAME || 'prod_mysql_db';
    const conn = await mysql.createConnection(dbConfig);
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    await conn.query(`USE \`${dbName}\``);
    await conn.execute('CREATE TABLE IF NOT EXISTS visits (id INT AUTO_INCREMENT PRIMARY KEY, ts VARCHAR(64))');
    await conn.execute('INSERT INTO visits (ts) VALUES (?)', [new Date().toISOString()]);
    const [rows] = await conn.execute('SELECT COUNT(*) AS total FROM visits');
    await conn.end();
    results.rds = { ok: true, database: dbName, totalRows: rows[0].total };
  } catch (e) {
    results.rds = { ok: false, error: e.message };
  }

  res.json(results);
});

app.listen(3000, () => console.log('App Tier listening on port 3000'));