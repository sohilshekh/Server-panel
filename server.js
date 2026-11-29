const express = require('express');
const crypto = require('crypto');
const admin = require('firebase-admin');

// Render Environment Variables me ye 2 daalo:
//   LICENSE_SECRET  = tumhara naya random secret
//   SERVICE_ACCOUNT = Firebase service account JSON ka poora content
admin.initializeApp({
  credential: admin.credential.cert(JSON.parse(process.env.SERVICE_ACCOUNT)),
  databaseURL: 'https://sohilshekh77-e7d12-default-rtdb.firebaseio.com' // yahan apna URL daalo
});
const db = admin.database();

const SECRET = process.env.LICENSE_SECRET;
if (!SECRET) throw new Error('LICENSE_SECRET missing');

const md5 = s => crypto.createHash('md5').update(s).digest('hex');
const fail = (res, reason) => res.json({ status: false, reason });
const safe = s => String(s).replace(/[.#$\[\]\/]/g, '_');

const app = express();
app.use(express.urlencoded({ extended: false }));

// UptimeRobot ping ke liye
app.get('/', (req, res) => res.send('ok'));

app.post('/server', async (req, res) => {
  try {
    const { game, user_key, serial } = req.body;
    if (!game || !user_key || !serial) return fail(res, 'Invalid request');

    const ref = db.ref('keys/' + safe(user_key));
    const k = (await ref.once('value')).val();
    const now = Math.floor(Date.now() / 1000);

    if (!k || typeof k !== 'object' || k.enabled !== true)
  return fail(res, 'DBG k=' + typeof k + ' en=' + (k && k.enabled) + ' key=' + safe(user_key));
    if (k.game && k.game !== game) return fail(res, 'Invalid key');

    let exp = Number(k.expires);
    if (exp > 1e11) exp = Math.floor(exp / 1000); // ms ko seconds me badlo
    if (!(exp > now)) return fail(res, 'Expired');
    
    const serials = k.serials || {};
    const s = safe(serial);
    if (!serials[s]) {
      if (Object.keys(serials).length >= (k.maxDevices || 1)) return fail(res, 'Max Devices');
      await ref.child('serials/' + s).set(true);
    }

    res.json({
      status: true,
      data: { token: md5(`${game}-${user_key}-${serial}-${SECRET}`), rng: now }
    });
  } catch (e) {
    console.error(e);
    fail(res, 'Server error');
  }
});

app.listen(process.env.PORT || 3000, () => console.log('Server running'));
