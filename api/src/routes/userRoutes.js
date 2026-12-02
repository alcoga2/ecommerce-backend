const express = require('express');
const userController = require('../controllers/userController');
const tokenController = require('../controllers/tokenController');
const localOnly = require('../middleware/localOnly');
const requireAccessToken = require('../middleware/requireAccessToken');

const router = express.Router();
router.post('/registro', userController.registerUser);
router.post('/register', userController.registerUser);
router.post('/login', tokenController.login);
router.post('/refresh', tokenController.refresh);
router.post('/logout', tokenController.logout);
router.get('/me', requireAccessToken, tokenController.getProtectedResource);
router.use(localOnly);
router.post('/', userController.createUser);
router.get('/', userController.getAllUsers);
router.get('/:id', userController.getUserById);
router.put('/:id', userController.updateUser);
router.delete('/:id', userController.deactivateUser);

module.exports = router;
