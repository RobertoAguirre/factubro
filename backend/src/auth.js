import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { col, serialize } from './db.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, { expiresIn: '30d' });
}

export async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Inicia sesión' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = serialize(await col('users').findOne({ _id: payload.sub }));
    if (!user) return res.status(401).json({ error: 'Sesión inválida' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Sesión inválida' });
  }
}

export function publicUser(user) {
  return { id: user.id, email: user.email };
}
