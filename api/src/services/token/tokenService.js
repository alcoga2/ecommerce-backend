const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const Tokens = require('../../models/Tokens');

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL = '7d';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const getSecret = (specificSecretName) => {
  const secret = process.env[specificSecretName] || process.env.JWT_SECRET;
  if (!secret) {
    const error = new Error(`Falta configurar ${specificSecretName} o JWT_SECRET`);
    error.statusCode = 500;
    error.code = 'INTERNAL_SERVER_ERROR';
    throw error;
  }
  return secret;
};

const createTokenPair = ({ userId, role, familyId = crypto.randomUUID() }) => {
  if (!userId) {
    const error = new Error('El identificador del usuario es obligatorio para crear los tokens');
    error.statusCode = 400;
    error.code = 'BAD_REQUEST';
    throw error;
  }

  const refreshTokenId = crypto.randomUUID();
  const accessToken = jwt.sign(
    { role, tokenType: 'access' },
    getSecret('JWT_ACCESS_SECRET'),
    { subject: String(userId), expiresIn: ACCESS_TOKEN_TTL }
  );
  const refreshToken = jwt.sign(
    { tokenType: 'refresh', familyId },
    getSecret('JWT_REFRESH_SECRET'),
    {
      subject: String(userId),
      jwtid: refreshTokenId,
      expiresIn: REFRESH_TOKEN_TTL,
    }
  );

  return {
    accessToken,
    refreshToken,
    refreshTokenId,
    familyId,
    refreshExpiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  };
};

const verifyAccessToken = (token) => {
  const payload = jwt.verify(token, getSecret('JWT_ACCESS_SECRET'));
  if (payload.tokenType !== 'access') {
    const error = new Error('El token no es un access token');
    error.statusCode = 401;
    error.code = 'INVALID_TOKEN_TYPE';
    throw error;
  }
  return payload;
};

const verifyRefreshToken = (token) => {
  const payload = jwt.verify(token, getSecret('JWT_REFRESH_SECRET'));
  if (payload.tokenType !== 'refresh' || !payload.jti || !payload.familyId) {
    const error = new Error('El token de refresco no es válido');
    error.statusCode = 401;
    error.code = 'INVALID_TOKEN_TYPE';
    throw error;
  }
  return payload;
};

const hashRefreshToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

const createAuthError = (message = 'La sesión no es válida') => {
  const error = new Error(message);
  error.statusCode = 401;
  error.code = 'UNAUTHORIZED';
  return error;
};

const login = async (credentials = {}) => {
  const { email, password } = credentials && typeof credentials === 'object' ? credentials : {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    const error = new Error('Email y contraseña son obligatorios');
    error.statusCode = 400;
    error.code = 'BAD_REQUEST';
    throw error;
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
  const passwordMatches = user && await bcrypt.compare(password, user.passwordHash);
  if (!user || !passwordMatches || !user.active) {
    const error = new Error('Email o contraseña incorrectos');
    error.statusCode = 401;
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  const pair = createTokenPair({ userId: user.id, role: user.role });
  await Tokens.create({
    user: user._id,
    tokenHash: hashRefreshToken(pair.refreshToken),
    familyId: pair.familyId,
    expiresAt: pair.refreshExpiresAt,
  });

  return {
    user,
    accessToken: pair.accessToken,
    refreshToken: pair.refreshToken,
  };
};

const refresh = async (refreshToken) => {
  if (typeof refreshToken !== 'string' || !refreshToken) {
    const error = new Error('El refresh token es obligatorio');
    error.statusCode = 400;
    error.code = 'BAD_REQUEST';
    throw error;
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error.statusCode === 500) throw error;
    throw createAuthError('El refresh token no es válido o ha caducado');
  }

  const tokenHash = hashRefreshToken(refreshToken);
  const storedToken = await Tokens.findOne({ tokenHash }).select('+tokenHash');
  if (!storedToken || String(storedToken.user) !== payload.sub || storedToken.familyId !== payload.familyId) {
    throw createAuthError('El refresh token no está registrado');
  }

  const now = new Date();
  if (storedToken.usedAt || storedToken.revokedAt) {
    await Tokens.updateMany(
      { familyId: storedToken.familyId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    throw createAuthError('Se ha detectado la reutilización de un refresh token');
  }
  if (storedToken.expiresAt <= now) {
    throw createAuthError('El refresh token ha caducado');
  }

  const user = await User.findById(storedToken.user);
  if (!user || !user.active) {
    await Tokens.updateMany(
      { familyId: storedToken.familyId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    throw createAuthError('La cuenta no está activa');
  }

  // La actualización condicional evita que dos solicitudes roten el mismo token.
  const consumedToken = await Tokens.findOneAndUpdate(
    {
      _id: storedToken._id,
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    { $set: { usedAt: now } },
    { new: true }
  );

  if (!consumedToken) {
    await Tokens.updateMany(
      { familyId: storedToken.familyId, revokedAt: null },
      { $set: { revokedAt: now } }
    );
    throw createAuthError('Se ha detectado la reutilización de un refresh token');
  }

  const pair = createTokenPair({
    userId: user.id,
    role: user.role,
    familyId: storedToken.familyId,
  });
  const replacement = await Tokens.create({
    user: user._id,
    tokenHash: hashRefreshToken(pair.refreshToken),
    familyId: pair.familyId,
    expiresAt: pair.refreshExpiresAt,
  });
  // If a parallel request replayed the previous token, also revoke a replacement
  // created concurrently with the replay response.
  const familyAlreadyRevoked = await Tokens.exists({
    familyId: storedToken.familyId,
    revokedAt: { $ne: null },
  });
  if (familyAlreadyRevoked) {
    await Tokens.updateMany(
      { familyId: storedToken.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw createAuthError('Se ha detectado la reutilización de un refresh token');
  }
  await Tokens.updateOne(
    { _id: consumedToken._id },
    { $set: { replacedBy: replacement._id } }
  );

  return {
    accessToken: pair.accessToken,
    refreshToken: pair.refreshToken,
  };
};

const logout = async (refreshToken) => {
  if (typeof refreshToken !== 'string' || !refreshToken) {
    const error = new Error('El refresh token es obligatorio');
    error.statusCode = 400;
    error.code = 'BAD_REQUEST';
    throw error;
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error.statusCode === 500) throw error;
    throw createAuthError('El refresh token no es válido o ha caducado');
  }

  const storedToken = await Tokens.findOne({
    tokenHash: hashRefreshToken(refreshToken),
    user: payload.sub,
    familyId: payload.familyId,
  });
  if (!storedToken) throw createAuthError('El refresh token no está registrado');

  await Tokens.updateMany(
    { familyId: storedToken.familyId, user: storedToken.user, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};

module.exports = {
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL,
  createTokenPair,
  verifyAccessToken,
  verifyRefreshToken,
  hashRefreshToken,
  login,
  refresh,
  logout,
};
