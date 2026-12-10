const jwt = require('jsonwebtoken');
const { AppError } = require('./errorHandler');

// Middleware untuk memverifikasi token JWT (Authentication -> 401)
exports.authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return next(new AppError('Akses ditolak. Token tidak ditemukan.', 401, 'UNAUTHORIZED'));
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) {
            return next(err); // Otomatis ditangkap errorHandler sebagai 401
        }
        req.user = user; 
        next();
    });
};

// Middleware untuk membatasi akses berdasarkan role (Authorization -> 403)
exports.authorizeRole = (roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return next(new AppError('Anda tidak memiliki izin (role) untuk mengakses ini.', 403, 'FORBIDDEN_ROLE'));
        }
        next();
    };
};