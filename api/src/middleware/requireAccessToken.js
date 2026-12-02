const tokenService = require('../services/token/tokenService');

const requireAccessToken = (req, res, next) => {
  const authorization = req.get('authorization');
  const match = typeof authorization === 'string'
    ? authorization.match(/^Bearer\s+(.+)$/i)
    : null;

  if (!match) {
    const error = new Error('Se requiere un access token en Authorization: Bearer <token>');
    error.statusCode = 401;
    error.code = 'UNAUTHORIZED';
    return next(error);
  }

  try {
    req.auth = tokenService.verifyAccessToken(match[1]);
    return next();
  } catch (cause) {
    const error = new Error('El access token no es válido o ha caducado');
    error.statusCode = cause.statusCode === 500 ? 500 : 401;
    error.code = cause.statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'UNAUTHORIZED';
    return next(error);
  }
};

module.exports = requireAccessToken;
