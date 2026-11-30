'use strict';

const express = require('express');
const { getHealth } = require('../controllers/health.controller');
const { healthLimiter } = require('../middleware/rateLimit.middleware');

const router = express.Router();

router.get('/health', healthLimiter, getHealth);

module.exports = router;
