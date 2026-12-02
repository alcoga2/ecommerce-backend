const tokenService = require('../services/token/tokenService');

const login = async (req, res, next) => {
  try {
    const session = await tokenService.login(req.body);
    res.status(200).json({ status: 'success', data: session });
  } catch (error) {
    next(error);
  }
};

const refresh = async (req, res, next) => {
  try {
    const result = await tokenService.refresh(req.body?.refreshToken);
    res.status(200).json({ status: 'success', data: result });
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    await tokenService.logout(req.body?.refreshToken);
    res.status(200).json({ status: 'success', message: 'Sesión cerrada correctamente' });
  } catch (error) {
    next(error);
  }
};

const getProtectedResource = (req, res) => {
  res.status(200).json({
    status: 'success',
    data: { userId: req.auth.sub, role: req.auth.role },
  });
};

module.exports = { login, refresh, logout, getProtectedResource };
